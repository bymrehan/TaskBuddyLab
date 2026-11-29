/* Chrome Sync — keeps tasks, notes, reminders, settings and layouts the same on
   every Chrome signed in to the same Google account, and keeps a copy in that
   account so a deleted profile / new laptop gets everything back.

   Runs in the service worker only. chrome.storage.local stays the source of truth
   for each device; this module reconciles it with chrome.storage.sync:

   • Cloud format: one compressed snapshot split into ≤8 KB chunks
       tbs.h      head  { v, n, z, cs, h, at, dev, ver }
       tbs.c0..N  base64 chunks of the deflated JSON payload
     A head whose checksum doesn't match its chunks (half-arrived sync) is ignored
     until the rest arrives.
   • Merge: tasks by id, newest updatedAt wins; deletions travel as tombstones.
     Settings and layouts: newest change wins — except on a device's very first
     contact with the cloud, where the cloud copy wins (a fresh laptop restores
     the user's setup instead of overwriting it with defaults).
   • Safety: a fresh install never pushes until it has seen the cloud or waited
     a few minutes; an empty device never pushes over nothing; a local snapshot
     is taken before the first merge on each device. */
import { rawGet, rawSet, KEYS, capTombs, snapshotNow } from "./store.js";
import { normalizeTasks, normalizeSettings, normalizeLayouts } from "./schema.js";
import { isObj, hash, uid } from "./util.js";

const HEAD = "tbs.h", CHUNK = "tbs.c";
const FORMAT = 1;
const CHUNK_CHARS = 7900;            // QUOTA_BYTES_PER_ITEM is 8192 (key + JSON value)
const BUDGET = 96 * 1024;            // QUOTA_BYTES is 102400 — leave headroom
const TOMB_TTL = 120 * 864e5;
const MIN_PUSH_GAP = 5000;           // stay far below 120 writes/min and 1800/hour
const FRESH_HOLD = 3 * 60e3;         // new install: wait for the cloud copy before pushing
export const SYNC_ALARM = "tb.sync";

const sync = () => (chrome.storage && chrome.storage.sync) || null;
function syncGet(keys) {
  return new Promise((res, rej) => sync().get(keys, (v) => (chrome.runtime.lastError ? rej(new Error(chrome.runtime.lastError.message)) : res(v || {}))));
}
function syncSet(obj) {
  return new Promise((res, rej) => sync().set(obj, () => (chrome.runtime.lastError ? rej(new Error(chrome.runtime.lastError.message)) : res())));
}
function syncRemove(keys) {
  return new Promise((res, rej) => sync().remove(keys, () => (chrome.runtime.lastError ? rej(new Error(chrome.runtime.lastError.message)) : res())));
}

/* ---------- device sync state (tb.sync in local storage) ---------- */
export async function getState() {
  const v = (await rawGet(KEYS.sync))[KEYS.sync];
  const s = Object.assign({ enabled: true, dev: "", seen: false, status: "idle", message: "", lastOkAt: 0, lastPushAt: 0, holdUntil: 0, synced: 0, total: 0 }, isObj(v) ? v : {});
  if (!s.dev) s.dev = uid();
  return s;
}
async function setState(patch) {
  const next = Object.assign(await getState(), patch);
  await rawSet({ [KEYS.sync]: next });
  return next;
}
export const setEnabled = (on) => setState({ enabled: !!on, status: on ? "idle" : "off", message: "" }).then(() => (on ? requestSync(0) : null));
export const holdFreshInstall = () => setState({ holdUntil: Date.now() + FRESH_HOLD });

/* ---------- encoding ---------- */
function toB64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(b64) {
  const s = atob(b64), out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
const canZip = () => typeof CompressionStream === "function" && typeof DecompressionStream === "function";
async function deflate(str) {
  const stream = new Blob([str]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return toB64(new Uint8Array(await new Response(stream).arrayBuffer()));
}
async function inflate(b64) {
  const stream = new Blob([fromB64(b64)]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Response(stream).text();
}
const sig = (str) => hash(str).toString(36) + "." + str.length.toString(36);

/* ---------- cloud read ---------- */
async function readCloud() {
  const all = await syncGet(null);
  const keys = Object.keys(all).filter((k) => k.startsWith("tbs."));
  const head = all[HEAD];
  if (!isObj(head)) return { empty: !keys.length, keys };
  if (head.v > FORMAT) return { newer: true, keys };
  let body = "";
  for (let i = 0; i < head.n; i++) {
    const c = all[CHUNK + i];
    if (typeof c !== "string") return { incomplete: true, keys };
    body += c;
  }
  if (sig(body) !== head.cs) return { incomplete: true, keys };
  try {
    const p = JSON.parse(head.z ? await inflate(body) : body);
    if (!isObj(p)) throw new Error("bad payload");
    return { head, keys, payload: { tasks: normalizeTasks(p.tasks), tombs: isObj(p.tombs) ? p.tombs : {}, settings: isObj(p.settings) ? p.settings : null, layouts: isObj(p.layouts) ? p.layouts : null } };
  } catch (e) {
    return { incomplete: true, keys };
  }
}

/* ---------- merge ---------- */
const newer = (a, b) => a.updatedAt > b.updatedAt || (a.updatedAt === b.updatedAt && JSON.stringify(a) > JSON.stringify(b));
function mergeTombs(a, b, now) {
  const out = {};
  [a, b].forEach((src) => Object.entries(src || {}).forEach(([id, at]) => {
    at = Number(at);
    if (Number.isFinite(at) && now - at < TOMB_TTL && !(out[id] >= at)) out[id] = at;
  }));
  return out;
}
function mergeTasks(local, remote, tombs) {
  const R = new Map(remote.map((t) => [t.id, t]));
  const out = [];
  let changed = false;
  local.forEach((t) => {
    const r = R.get(t.id);
    R.delete(t.id);
    let win = t;
    if (r && newer(r, t)) { win = r; changed = true; }
    if (tombs[win.id] >= win.updatedAt) { changed = true; return; }
    out.push(win);
  });
  R.forEach((r) => { if (!(tombs[r.id] >= r.updatedAt)) { out.push(r); changed = true; } });
  // a task edited after it was deleted elsewhere wins — drop that tombstone
  out.forEach((t) => { if (tombs[t.id] && tombs[t.id] < t.updatedAt) delete tombs[t.id]; });
  return { tasks: out, changed };
}
/* A wallpaper stored as a local image ("media:…") only exists on the device that
   added it — keep this device's own choice instead of pointing at a missing image. */
async function keepLocalMedia(remoteSettings, localSettings) {
  const s = normalizeSettings(remoteSettings);
  for (const m of Object.keys(s.looks || {})) {
    const wp = s.looks[m].wallpaper;
    if (/^media:/.test(wp || "")) {
      const k = "tb.media." + wp.slice(6);
      if (!(await rawGet(k))[k]) s.looks[m].wallpaper = localSettings.looks[m].wallpaper;
    }
  }
  return s;
}

/* ---------- payload sizing ---------- */
async function encode(payload) {
  const json = JSON.stringify(payload);
  const z = canZip() ? 1 : 0;
  const body = z ? await deflate(json) : json;
  return { json, body, z, bytes: body.length + Math.ceil(body.length / CHUNK_CHARS) * 16 + 300 };
}
/* Fits the payload into the sync quota. Settings, layouts and open tasks come
   first; old tombstones and long-finished tasks are left out if space runs out
   (they stay safe on the devices that have them). */
async function fitPayload(full) {
  let enc = await encode(full);
  if (enc.bytes <= BUDGET) return { payload: full, enc, kept: full.tasks.length };
  const rank = (t) => (t.done ? 1 : 0);
  const order = full.tasks.slice().sort((a, b) => rank(a) - rank(b) || (b.pinned - a.pinned) || b.updatedAt - a.updatedAt);
  const tombs = Object.fromEntries(Object.entries(full.tombs).sort((a, b) => b[1] - a[1]).slice(0, 300));
  let n = order.length;
  for (let i = 0; i < 12 && n > 0; i++) {
    n = Math.max(0, Math.floor(n * Math.min(0.95, BUDGET / enc.bytes)));
    const p = Object.assign({}, full, { tombs, tasks: order.slice(0, n).sort((a, b) => (a.id < b.id ? -1 : 1)) });
    enc = await encode(p);
    if (enc.bytes <= BUDGET) return { payload: p, enc, kept: n };
  }
  throw new Error("Your settings and layouts are too large for Chrome Sync.");
}

/* ---------- reconcile ---------- */
let chain = Promise.resolve(), timer = null;
export function requestSync(delay = 1500) {
  clearTimeout(timer);
  timer = setTimeout(() => { timer = null; syncNow(); }, delay);
}
export function syncNow() {
  const p = chain.then(reconcile, reconcile);
  chain = p.catch(() => {});
  return p;
}
const LOCAL_KEYS = [KEYS.tasks, KEYS.tombs, KEYS.settings, KEYS.layouts, KEYS.stamps];

async function reconcile() {
  if (!sync()) return setState({ status: "unavailable", message: "Chrome Sync isn't available in this browser." });
  let st = await getState();
  if (!st.enabled) return st.status === "off" ? st : setState({ status: "off", message: "" });
  let cloud;
  try { cloud = await readCloud(); }
  catch (e) { return fail(e); }
  if (cloud.newer) return setState({ status: "error", message: "Another device uses a newer TaskBuddyLab — update this one to keep syncing." });
  if (cloud.incomplete) { requestSync(20000); return setState({ status: "waiting", message: "Receiving data from your other devices…" }); }
  const remote = cloud.payload || null;
  const now = Date.now();

  let merged = null;
  for (let attempt = 0; attempt < 3 && !merged; attempt++) {
    const L = await rawGet(LOCAL_KEYS);
    const before = JSON.stringify(LOCAL_KEYS.map((k) => L[k]));
    const localTasks = normalizeTasks(L[KEYS.tasks]);
    const localTombs = isObj(L[KEYS.tombs]) ? L[KEYS.tombs] : {};
    const stamps = Object.assign({ settings: 0, layouts: 0 }, isObj(L[KEYS.stamps]) ? L[KEYS.stamps] : {});
    const localSettings = normalizeSettings(L[KEYS.settings]);
    const localLayouts = normalizeLayouts(L[KEYS.layouts]);
    // Users from before sync existed have customized settings but no change stamp.
    // Count those as "real" (stamp 1) so a new laptop picks them up, while a
    // device whose settings are still untouched defaults stays at 0 and never wins.
    if (!stamps.settings && JSON.stringify(localSettings) !== JSON.stringify(normalizeSettings({}))) stamps.settings = 1;
    if (!stamps.layouts && Object.keys(localLayouts).length) stamps.layouts = 1;

    const tombs = mergeTombs(localTombs, remote && remote.tombs, now);
    const mt = remote ? mergeTasks(localTasks, remote.tasks, tombs) : { tasks: localTasks.filter((t) => !(tombs[t.id] >= t.updatedAt)), changed: false };
    const write = {};
    if (mt.changed || mt.tasks.length !== localTasks.length) write[KEYS.tasks] = mt.tasks;
    const tombsOut = capTombs(tombs);
    if (JSON.stringify(tombsOut) !== JSON.stringify(localTombs)) write[KEYS.tombs] = tombsOut;

    // settings & layouts: cloud wins on first contact (if it has real changes), then newest wins
    const pick = async (name, local, at, norm) => {
      const r = remote && remote[name];
      if (!r || !isObj(r.d)) return { value: local, at };
      const ra = Number(r.at) || 0;
      const cloudWins = st.seen ? ra > at : ra > 0;
      if (!cloudWins) return { value: local, at };
      const value = name === "settings" ? await keepLocalMedia(r.d, local) : norm(r.d);
      if (JSON.stringify(value) !== JSON.stringify(local)) write[name === "settings" ? KEYS.settings : KEYS.layouts] = value;
      return { value, at: ra };
    };
    const s = await pick("settings", localSettings, stamps.settings, normalizeSettings);
    const l = await pick("layouts", localLayouts, stamps.layouts, normalizeLayouts);
    if (s.at !== stamps.settings || l.at !== stamps.layouts) write[KEYS.stamps] = Object.assign({}, stamps, { settings: s.at, layouts: l.at });

    if (Object.keys(write).length) {
      const again = await rawGet(LOCAL_KEYS);
      if (JSON.stringify(LOCAL_KEYS.map((k) => again[k])) !== before) continue;   // a page wrote meanwhile — redo
      if (!st.seen && remote) await snapshotNow("before-first-sync").catch(() => {});
      await rawSet(write);
    }
    merged = { tasks: mt.tasks, tombs: tombsOut, settings: { at: s.at, d: s.value }, layouts: { at: l.at, d: l.value }, pulled: Object.keys(write).length > 0 };
  }
  if (!merged) { requestSync(3000); return st; }
  if (remote && !st.seen) st = await setState({ seen: true, holdUntil: 0 });

  // ---- push ----
  const full = { v: FORMAT, tasks: merged.tasks.slice().sort((a, b) => (a.id < b.id ? -1 : 1)), tombs: merged.tombs, settings: merged.settings, layouts: merged.layouts };
  const nothingLocal = !full.tasks.length && !Object.keys(full.tombs).length && !merged.settings.at && !merged.layouts.at;
  if (!remote && nothingLocal) return setState({ status: "ok", message: "", lastOkAt: now, synced: 0, total: 0 });
  if (!remote && st.holdUntil > now) {
    chrome.alarms.create(SYNC_ALARM, { when: st.holdUntil + 1000 });
    return setState({ status: "waiting", message: "Checking your Google account for existing TaskBuddyLab data…" });
  }
  let fit;
  try { fit = await fitPayload(full); } catch (e) { return fail(e); }
  const h = sig(fit.enc.json);
  const counts = { synced: fit.kept, total: full.tasks.length };
  if (cloud.head && cloud.head.h === h) {
    return setState(Object.assign({ status: fit.kept < full.tasks.length ? "partial" : "ok", message: "", lastOkAt: now, seen: true }, counts));
  }
  const gap = now - st.lastPushAt;
  if (gap < MIN_PUSH_GAP) { requestSync(MIN_PUSH_GAP - gap + 200); return st; }

  const body = fit.enc.body, n = Math.max(1, Math.ceil(body.length / CHUNK_CHARS));
  const write = { [HEAD]: { v: FORMAT, n, z: fit.enc.z, cs: sig(body), h, at: now, dev: st.dev, ver: version() } };
  for (let i = 0; i < n; i++) write[CHUNK + i] = body.slice(i * CHUNK_CHARS, (i + 1) * CHUNK_CHARS);
  try {
    await setState({ lastPushAt: now });
    await syncSet(write);
    const stale = cloud.keys.filter((k) => k.startsWith(CHUNK) && Number(k.slice(CHUNK.length)) >= n);
    if (stale.length) await syncRemove(stale);
  } catch (e) { return fail(e); }
  return setState(Object.assign({ status: fit.kept < full.tasks.length ? "partial" : "ok", message: "", lastOkAt: now, seen: true, holdUntil: 0 }, counts));
}

function version() { try { return chrome.runtime.getManifest().version; } catch (e) { return ""; } }
async function fail(e) {
  const msg = String((e && e.message) || e || "");
  const quota = /QUOTA|MAX_WRITE/i.test(msg);
  chrome.alarms.create(SYNC_ALARM, { delayInMinutes: quota ? 5 : 2 });
  return setState({ status: "error", message: quota ? "Chrome Sync is busy — will retry in a few minutes. Your data is safe on this device." : "Sync paused: " + msg.slice(0, 140) });
}

/* ---------- wiring (called once from the service worker) ---------- */
const WATCH = new Set([KEYS.tasks, KEYS.tombs, KEYS.settings, KEYS.layouts]);
export function startSync() {
  if (!sync()) return;
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area === "sync" && Object.keys(ch).some((k) => k.startsWith("tbs."))) requestSync(1200);
    else if (area === "local" && Object.keys(ch).some((k) => WATCH.has(k))) {
      requestSync(2000);
      // if Chrome stops the worker before the timer fires, this alarm still pushes the change
      chrome.alarms.create(SYNC_ALARM, { delayInMinutes: 1 });
    }
  });
  chrome.alarms.onAlarm.addListener((a) => { if (a.name === SYNC_ALARM) syncNow(); });
}
/* Safety net from the 1-minute tick: a full check every 10 minutes. */
export async function maybePeriodicSync() {
  const st = await getState();
  if (st.enabled && Date.now() - (st.lastOkAt || 0) > 10 * 60e3) requestSync(0);
}
