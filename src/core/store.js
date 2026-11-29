/* Storage layer — the only module that talks to chrome.storage for TaskBuddyLab data.
   Works in pages and in the service worker. Writes are serialised per context and
   always applied to the freshest stored copy (read-modify-write), so the popup,
   new tab, dashboard and worker never overwrite each other's changes.

   DATA SAFETY RULES (keep these in every future update):
   • Never rename or delete a "tb.*" key — existing users' data lives under them.
   • Never change the meaning of a stored field; add new fields instead. normalize*()
     in schema.js must keep accepting every older shape.
   • Deleting tasks writes a tombstone (tb.tombs) so Chrome Sync can carry the delete
     to other devices; any change bumps updatedAt so the newest edit wins.
   • Automatic snapshots (tb.bak.*) are taken daily, before every update/migration,
     before the first sync merge, before imports, restores and "Delete all data". */
import { uid, deepClone, isObj } from "./util.js";
import {
  normalizeTask, normalizeTasks, normalizeSettings, normalizeLayout, normalizeLayouts, nextAutoColor,
  DEFAULT_SETTINGS, SCHEMA_VERSION, makeBackup
} from "./schema.js";
import { autoAssign } from "../chars/cast.js";

export const KEYS = {
  tasks: "tb.tasks", settings: "tb.settings", layouts: "tb.layouts", fired: "tb.fired",
  meta: "tb.meta", history: "tb.history", ui: "tb.ui", search: "tb.search",
  tombs: "tb.tombs",      // { taskId: deletedAt } — deletes travel through Chrome Sync
  stamps: "tb.stamps",    // { settings: ts, layouts: ts } — when they last changed on this device
  sync: "tb.sync",        // this device's Chrome Sync state (see core/sync.js)
  backups: "tb.bak"       // index of automatic local snapshots (each one stored at tb.bak.<at>)
};
const MEDIA_PREFIX = "tb.media.";
const BACKUP_PREFIX = "tb.bak.";
const HISTORY_MAX = 400;
const TOMB_MAX = 3000;

const area = () => chrome.storage.local;
export function rawGet(keys) {
  return new Promise((resolve, reject) => {
    area().get(keys, (res) => (chrome.runtime.lastError ? reject(new Error(chrome.runtime.lastError.message)) : resolve(res || {})));
  });
}
export function rawSet(obj) {
  return new Promise((resolve, reject) => {
    area().set(obj, () => (chrome.runtime.lastError ? reject(new Error(chrome.runtime.lastError.message)) : resolve()));
  });
}
function rawRemove(keys) {
  return new Promise((resolve) => area().remove(keys, () => resolve()));
}

/* ---------- serialised read-modify-write ---------- */
let chain = Promise.resolve();
function serial(job) {
  const p = chain.then(job, job);
  chain = p.catch(() => {});
  return p;
}

/* ---------- reads ---------- */
export async function loadAll() {
  const res = await rawGet([KEYS.tasks, KEYS.settings, KEYS.layouts, KEYS.meta, KEYS.ui]);
  return {
    tasks: normalizeTasks(res[KEYS.tasks]),
    settings: normalizeSettings(res[KEYS.settings]),
    layouts: normalizeLayouts(res[KEYS.layouts]),
    meta: isObj(res[KEYS.meta]) ? res[KEYS.meta] : {},
    ui: isObj(res[KEYS.ui]) ? res[KEYS.ui] : {}
  };
}
export async function getTasks() { return normalizeTasks((await rawGet(KEYS.tasks))[KEYS.tasks]); }
export async function getSettings() { return normalizeSettings((await rawGet(KEYS.settings))[KEYS.settings]); }
export async function getHistory() { const h = (await rawGet(KEYS.history))[KEYS.history]; return Array.isArray(h) ? h : []; }

/* ---------- history (a small local activity log) ---------- */
let pendingHistory = [];
function queueHistory(task, action) {
  pendingHistory.push({ at: Date.now(), id: task.id, title: String(task.title || "").slice(0, 120), action });
}
async function flushHistory() {
  if (!pendingHistory.length) return;
  const add = pendingHistory; pendingHistory = [];
  const h = await getHistory();
  await rawSet({ [KEYS.history]: h.concat(add).slice(-HISTORY_MAX) });
}

/* ---------- tasks ---------- */
export function capTombs(tombs) {
  const ids = Object.keys(tombs);
  if (ids.length <= TOMB_MAX) return tombs;
  const out = {};
  ids.sort((a, b) => tombs[b] - tombs[a]).slice(0, TOMB_MAX).forEach((id) => { out[id] = tombs[id]; });
  return out;
}
/* Every task write goes through here. Besides applying `fn`, it keeps the sync
   bookkeeping honest: a changed task always gets a newer updatedAt, a removed task
   leaves a tombstone, and a task that comes back (undo / restore) clears its tombstone. */
function mutateTasks(fn) { return serial(() => taskTxn(fn)); }
async function taskTxn(fn) {
  {
    const res = await rawGet([KEYS.tasks, KEYS.fired, KEYS.tombs]);
    const tasks = normalizeTasks(res[KEYS.tasks]);
    const fired = isObj(res[KEYS.fired]) ? res[KEYS.fired] : {};
    const tombs = isObj(res[KEYS.tombs]) ? Object.assign({}, res[KEYS.tombs]) : {};
    const before = new Map(tasks.map((t) => [t.id, { json: JSON.stringify(t), at: t.updatedAt }]));
    const ctx = { clearFired: new Set() };
    const result = fn(tasks, ctx);
    const now = Date.now();
    let tombsChanged = false;
    const after = new Set();
    tasks.forEach((t, i) => {
      after.add(t.id);
      const b = before.get(t.id);
      if (tombs[t.id]) { delete tombs[t.id]; tombsChanged = true; tasks[i] = t = Object.assign({}, t, { updatedAt: Math.max(now, t.updatedAt) }); }
      else if (b && b.at === t.updatedAt && b.json !== JSON.stringify(t)) tasks[i] = Object.assign({}, t, { updatedAt: Math.max(now, t.updatedAt + 1) });
    });
    before.forEach((_, id) => { if (!after.has(id)) { tombs[id] = now; tombsChanged = true; } });
    const write = { [KEYS.tasks]: tasks };
    if (tombsChanged) write[KEYS.tombs] = capTombs(tombs);
    if (ctx.clearFired.size) { ctx.clearFired.forEach((id) => delete fired[id]); write[KEYS.fired] = fired; }
    await rawSet(write);
    await flushHistory().catch(() => {});
    return result;
  }
}
async function stampWrite(write, ...which) {
  const cur = (await rawGet(KEYS.stamps))[KEYS.stamps];
  const st = Object.assign({}, isObj(cur) ? cur : {});
  which.forEach((k) => { st[k] = Date.now(); });
  write[KEYS.stamps] = st;
  return write;
}
const SCHEDULE_FIELDS = ["dueDate", "dueTime", "reminders"];

export const Tasks = {
  add(partial) {
    return mutateTasks((tasks) => {
      const now = Date.now();
      const minOrder = tasks.reduce((m, t) => Math.min(m, t.order), now);
      const t = normalizeTask(Object.assign({ id: uid(), createdAt: now, updatedAt: now, order: minOrder - 1 }, partial || {}));
      if (!t.characterId) t.characterId = autoAssign(tasks);
      // New cards rotate through the whole palette — a different colour
      // every time, no repeats until all colours have been used.
      if (!partial || !partial.color) t.color = nextAutoColor(tasks);
      tasks.push(t);
      queueHistory(t, "created");
      return deepClone(t);
    });
  },
  update(id, patch) {
    return mutateTasks((tasks, ctx) => {
      const i = tasks.findIndex((t) => t.id === id);
      if (i < 0) return null;
      const before = tasks[i];
      const merged = Object.assign({}, before, patch);
      if (!("updatedAt" in patch)) merged.updatedAt = Date.now();
      if ("done" in patch && patch.done !== before.done) {
        merged.completedAt = patch.done ? Date.now() : null;
        if (patch.done) merged.snoozedUntil = null;
        queueHistory(merged, patch.done ? "completed" : "reopened");
      }
      const scheduleChanged = SCHEDULE_FIELDS.some((k) => k in patch && JSON.stringify(patch[k]) !== JSON.stringify(before[k]));
      if (scheduleChanged) {
        ctx.clearFired.add(id);
        if (!("snoozedUntil" in patch)) merged.snoozedUntil = null;
        if (("dueDate" in patch || "dueTime" in patch) && before.dueDate) queueHistory(merged, "rescheduled");
      }
      if ("snoozedUntil" in patch && patch.snoozedUntil) queueHistory(merged, "snoozed");
      tasks[i] = normalizeTask(merged);
      return deepClone(tasks[i]);
    });
  },
  setDone(id, done) { return Tasks.update(id, { done: !!done }); },
  snooze(id, minutes) { return Tasks.update(id, { snoozedUntil: Date.now() + Math.max(1, minutes) * 60000 }); },
  remove(id) {
    return mutateTasks((tasks, ctx) => {
      const i = tasks.findIndex((t) => t.id === id);
      if (i < 0) return null;
      const [t] = tasks.splice(i, 1);
      ctx.clearFired.add(id);
      queueHistory(t, "deleted");
      return t;
    });
  },
  removeMany(ids) {
    const set = new Set(ids);
    return mutateTasks((tasks, ctx) => {
      const removed = [];
      for (let i = tasks.length - 1; i >= 0; i--) if (set.has(tasks[i].id)) { removed.push(tasks[i]); ctx.clearFired.add(tasks[i].id); queueHistory(tasks[i], "deleted"); tasks.splice(i, 1); }
      return removed;
    });
  },
  restore(list) {
    list = Array.isArray(list) ? list : [list];
    return mutateTasks((tasks) => {
      list.forEach((t) => { if (t && !tasks.some((x) => x.id === t.id)) { const n = normalizeTask(t); tasks.push(n); queueHistory(n, "restored"); } });
      return list.length;
    });
  },
  setDoneMany(ids, done) {
    const set = new Set(ids), now = Date.now();
    return mutateTasks((tasks) => {
      tasks.forEach((t, i) => {
        if (set.has(t.id) && t.done !== done) { tasks[i] = normalizeTask(Object.assign({}, t, { done, completedAt: done ? now : null, updatedAt: now })); queueHistory(t, done ? "completed" : "reopened"); }
      });
    });
  },
  duplicate(id) {
    return mutateTasks((tasks) => {
      const src = tasks.find((t) => t.id === id);
      if (!src) return null;
      const now = Date.now();
      const copy = normalizeTask(Object.assign({}, src, {
        id: uid(), title: (src.title || "Untitled") + " (copy)", done: false, completedAt: null, pinned: false,
        snoozedUntil: null, createdAt: now, updatedAt: now, order: src.order + 0.001, characterId: null
      }));
      copy.characterId = autoAssign(tasks);
      tasks.push(copy);
      queueHistory(copy, "created");
      return copy;
    });
  },
  /* Manual order: place `id` before/after `targetId`. */
  reorder(id, targetId, pos) {
    return mutateTasks((tasks) => {
      const sorted = tasks.slice().sort((a, b) => a.order - b.order);
      const from = sorted.findIndex((t) => t.id === id);
      if (from < 0 || id === targetId) return false;
      const [moved] = sorted.splice(from, 1);
      let j = sorted.findIndex((t) => t.id === targetId);
      if (j < 0) sorted.push(moved); else sorted.splice(pos === "after" ? j + 1 : j, 0, moved);
      sorted.forEach((t, k) => { t.order = k; });
      return true;
    });
  },
  clearCompleted() {
    return mutateTasks((tasks, ctx) => {
      const removed = tasks.filter((t) => t.done);
      removed.forEach((t) => ctx.clearFired.add(t.id));
      tasks.splice(0, tasks.length, ...tasks.filter((t) => !t.done));
      return removed;
    });
  },
  /* Auto-clear finished tasks after the configured age. */
  purgeCompleted(maxAgeMs) {
    return mutateTasks((tasks, ctx) => {
      const now = Date.now(), keep = [];
      let n = 0;
      tasks.forEach((t) => { if (t.done && t.completedAt && now - t.completedAt > maxAgeMs) { ctx.clearFired.add(t.id); n++; } else keep.push(t); });
      if (n) tasks.splice(0, tasks.length, ...keep);
      return n;
    });
  }
};

/* ---------- settings ---------- */
function deepAssign(target, patch) {
  for (const [k, v] of Object.entries(patch)) {
    if (isObj(v) && isObj(target[k])) deepAssign(target[k], v);
    else target[k] = deepClone(v);
  }
  return target;
}
export function patchSettings(patch) {
  return serial(async () => {
    const cur = normalizeSettings((await rawGet(KEYS.settings))[KEYS.settings]);
    const was = JSON.stringify(cur);
    const next = normalizeSettings(deepAssign(cur, patch));
    if (JSON.stringify(next) === was) return next;
    await rawSet(await stampWrite({ [KEYS.settings]: next }, "settings"));
    return next;
  });
}
export function resetSettings(keep) {
  return serial(async () => {
    const next = normalizeSettings(Object.assign(deepClone(DEFAULT_SETTINGS), keep || {}));
    await rawSet(await stampWrite({ [KEYS.settings]: next }, "settings"));
    return next;
  });
}

/* ---------- layouts (Customize) ---------- */
export function setLayout(tpl, layout) {
  return serial(async () => {
    const all = normalizeLayouts((await rawGet(KEYS.layouts))[KEYS.layouts]);
    if (layout) all[tpl] = normalizeLayout(layout); else delete all[tpl];
    await rawSet(await stampWrite({ [KEYS.layouts]: all }, "layouts"));
    return all;
  });
}
/* Small per-item positions (e.g. Studio cards) merged without touching the rest of the layout. */
export function setLayoutItem(tpl, key, id, pos) {
  return serial(async () => {
    const all = normalizeLayouts((await rawGet(KEYS.layouts))[KEYS.layouts]);
    const L = all[tpl] || normalizeLayout({});
    if (pos) L[key][id] = pos; else delete L[key][id];
    all[tpl] = normalizeLayout(L);
    await rawSet(await stampWrite({ [KEYS.layouts]: all }, "layouts"));
  });
}

/* ---------- ui scratch state (billboard dismissals, last seen, etc.) ---------- */
export function patchUi(patch) {
  return serial(async () => {
    const cur = (await rawGet(KEYS.ui))[KEYS.ui];
    const next = Object.assign({}, isObj(cur) ? cur : {}, patch);
    await rawSet({ [KEYS.ui]: next });
    return next;
  });
}

/* ---------- media (custom backgrounds; kept apart so layout writes stay small) ---------- */
export async function putMedia(dataUrl) {
  const id = uid();
  await rawSet({ [MEDIA_PREFIX + id]: dataUrl });
  return "media:" + id;
}
export async function getMedia(ref) {
  if (!/^media:[\w-]+$/.test(ref || "")) return null;
  const k = MEDIA_PREFIX + ref.slice(6);
  return (await rawGet(k))[k] || null;
}
/* Removes uploaded images nobody uses any more. Any "media:" reference still found in
   settings or layouts is always kept, whatever the caller passed — so tidying up after
   Customize can never delete the wallpaper chosen in Designs & wallpapers. */
const MEDIA_REF_RE = /media:([\w-]{1,40})/g;
export async function pruneMedia(keepRefs) {
  const all = await rawGet(null);
  const keep = new Set((keepRefs || []).map((r) => MEDIA_PREFIX + String(r).slice(6)));
  const used = JSON.stringify([all[KEYS.settings], all[KEYS.layouts]]);
  for (const m of used.matchAll(MEDIA_REF_RE)) keep.add(MEDIA_PREFIX + m[1]);
  const drop = Object.keys(all).filter((k) => k.startsWith(MEDIA_PREFIX) && !keep.has(k));
  if (drop.length) await rawRemove(drop);
}

/* ---------- change feed ---------- */
export function onChanged(cb) {
  const fn = (ch, areaName) => {
    if (areaName !== "local") return;
    const out = {};
    if (ch[KEYS.tasks]) out.tasks = normalizeTasks(ch[KEYS.tasks].newValue);
    if (ch[KEYS.settings]) out.settings = normalizeSettings(ch[KEYS.settings].newValue);
    if (ch[KEYS.layouts]) out.layouts = normalizeLayouts(ch[KEYS.layouts].newValue);
    if (ch[KEYS.ui]) out.ui = isObj(ch[KEYS.ui].newValue) ? ch[KEYS.ui].newValue : {};
    if (Object.keys(out).length) cb(out);
  };
  chrome.storage.onChanged.addListener(fn);
  return () => chrome.storage.onChanged.removeListener(fn);
}

/* ---------- first run / updates ----------
   Only ever ADDS what is missing. Existing tasks, settings, layouts and meta
   fields are never overwritten here, so an update can't wipe anyone's data. */
export function ensureMigrated() {
  return serial(async () => {
    const res = await rawGet([KEYS.meta, KEYS.settings]);
    const cur = isObj(res[KEYS.meta]) ? res[KEYS.meta] : null;
    if (cur && cur.schema >= SCHEMA_VERSION) return { fresh: false, meta: cur };
    const meta = Object.assign({ installedAt: Date.now(), lastOpenedAt: 0 }, cur || {}, { schema: SCHEMA_VERSION });
    const write = { [KEYS.meta]: meta };
    if (!res[KEYS.settings]) write[KEYS.settings] = normalizeSettings({});
    await rawSet(write);
    return { fresh: !cur, meta };
  });
}

/* ---------- automatic local snapshots ----------
   Full copies of tasks + settings + layouts kept inside this Chrome profile
   (unlimitedStorage). Separate keys per snapshot so the index stays tiny. */
const BACKUP_KEEP = { daily: 7, other: 8 };
export async function listBackups() {
  const v = (await rawGet(KEYS.backups))[KEYS.backups];
  return Array.isArray(v) ? v.filter((b) => isObj(b) && typeof b.key === "string" && b.key.startsWith(BACKUP_PREFIX)) : [];
}
export async function snapshotNow(reason = "manual") {
  const res = await rawGet([KEYS.tasks, KEYS.settings, KEYS.layouts]);
  const tasks = Array.isArray(res[KEYS.tasks]) ? res[KEYS.tasks] : [];
  if (!tasks.length && !isObj(res[KEYS.settings])) return null;   // nothing worth keeping yet
  const at = Date.now(), key = BACKUP_PREFIX + at;
  let version = "";
  try { version = chrome.runtime.getManifest().version; } catch (e) { /* tests */ }
  const entry = { key, at, reason, count: tasks.length, version };
  const index = (await listBackups()).concat(entry).sort((a, b) => b.at - a.at);
  const keep = [], drop = [];
  let daily = 0, other = 0;
  index.forEach((b) => {
    const isDaily = b.reason === "daily";
    if (isDaily ? daily++ < BACKUP_KEEP.daily : other++ < BACKUP_KEEP.other) keep.push(b); else drop.push(b.key);
  });
  await rawSet({ [key]: { at, reason, version, tasks, settings: res[KEYS.settings] || null, layouts: res[KEYS.layouts] || null }, [KEYS.backups]: keep });
  if (drop.length) await rawRemove(drop);
  return entry;
}
export async function readBackup(key) {
  if (typeof key !== "string" || !key.startsWith(BACKUP_PREFIX)) return null;
  const b = (await rawGet(key))[key];
  return isObj(b) ? b : null;
}
/* Puts a snapshot back. The current state is snapshotted first, so a restore can itself be undone. */
export async function restoreBackup(key) {
  const b = await readBackup(key);
  if (!b) throw new Error("That backup couldn't be found.");
  await snapshotNow("before-restore");
  return serial(async () => {
    const restored = normalizeTasks(b.tasks);
    await taskTxn((tasks) => { tasks.splice(0, tasks.length, ...restored.map((t) => Object.assign({}, t, { updatedAt: Date.now() }))); });
    const write = {};
    if (isObj(b.settings)) write[KEYS.settings] = normalizeSettings(Object.assign({}, b.settings, { onboarded: true }));
    if (isObj(b.layouts)) write[KEYS.layouts] = normalizeLayouts(b.layouts);
    await rawSet(await stampWrite(write, ...(write[KEYS.settings] ? ["settings"] : []), ...(write[KEYS.layouts] ? ["layouts"] : [])));
    return restored.length;
  });
}
export async function deleteBackups() {
  const list = await listBackups();
  await rawRemove(list.map((b) => b.key).concat(KEYS.backups));
}
/* Self-heal: if the task list itself went missing (corruption) while snapshots
   with tasks exist, bring the newest one back. Never runs for a normal empty list. */
export async function recoverIfLost() {
  const res = await rawGet([KEYS.tasks, KEYS.meta]);
  if (Array.isArray(res[KEYS.tasks]) || !isObj(res[KEYS.meta])) return false;
  const best = (await listBackups()).find((b) => b.count > 0);
  if (!best) return false;
  const b = await readBackup(best.key);
  if (!b || !Array.isArray(b.tasks) || !b.tasks.length) return false;
  await rawSet({ [KEYS.tasks]: normalizeTasks(b.tasks) });
  return true;
}

/* ---------- local search history (only if enabled in Settings) ---------- */
export async function getSearchHistory() { const v = (await rawGet(KEYS.search))[KEYS.search]; return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; }
export function addSearch(q) {
  return serial(async () => {
    const list = await getSearchHistory();
    const next = list.filter((x) => x.toLowerCase() !== q.toLowerCase()).concat(q.slice(0, 200)).slice(-150);
    await rawSet({ [KEYS.search]: next });
  });
}
export function clearSearchHistory() { return rawRemove([KEYS.search]); }
export function touchMeta(patch) {
  return serial(async () => {
    const cur = (await rawGet(KEYS.meta))[KEYS.meta];
    const next = Object.assign({}, isObj(cur) ? cur : {}, patch);
    await rawSet({ [KEYS.meta]: next });
    return next;
  });
}

/* ---------- backup / restore ---------- */
export async function exportAll() {
  const res = await rawGet([KEYS.tasks, KEYS.settings, KEYS.layouts, KEYS.history]);
  return makeBackup({
    tasks: normalizeTasks(res[KEYS.tasks]),
    settings: normalizeSettings(res[KEYS.settings]),
    layouts: normalizeLayouts(res[KEYS.layouts]),
    history: Array.isArray(res[KEYS.history]) ? res[KEYS.history] : []
  });
}
/* mode "merge": add tasks whose id isn't present. mode "replace": swap the task list. */
export async function importAll(parsed, mode) {
  await snapshotNow("before-import").catch(() => {});
  return serial(async () => {
    const res = await rawGet([KEYS.layouts]);
    const added = await taskTxn((cur) => {
      const n = cur.length;
      if (mode === "replace") { cur.splice(0, cur.length, ...normalizeTasks(parsed.tasks)); return cur.length; }
      const ids = new Set(cur.map((t) => t.id));
      parsed.tasks.forEach((t) => { if (!ids.has(t.id)) cur.push(normalizeTask(t)); });
      return cur.length - n;
    });
    const write = {}, stamped = [];
    if (mode === "replace") write[KEYS.fired] = {};
    if (parsed.layouts && Object.keys(parsed.layouts).length) {
      write[KEYS.layouts] = Object.assign(normalizeLayouts(res[KEYS.layouts]), parsed.layouts);
      stamped.push("layouts");
    }
    if (parsed.settings) { write[KEYS.settings] = normalizeSettings(Object.assign({}, parsed.settings, { onboarded: true })); stamped.push("settings"); }
    await rawSet(await stampWrite(write, ...stamped));
    return { added };
  });
}
/* "Delete all data": empties tasks (as tombstones, so synced devices delete them too)
   and resets settings & layouts. A safety snapshot is taken first and the local
   snapshots are kept — they can be removed separately in Settings. */
export async function wipeAll() {
  await snapshotNow("before-delete-all").catch(() => {});
  return serial(async () => {
    await taskTxn((tasks) => { tasks.splice(0, tasks.length); });
    const all = await rawGet(null);
    const keep = new Set([KEYS.tasks, KEYS.tombs, KEYS.sync, KEYS.backups, KEYS.stamps]);
    const keys = Object.keys(all).filter((k) => k.startsWith("tb.") && !keep.has(k) && !k.startsWith(BACKUP_PREFIX));
    await rawRemove(keys);
    await rawSet(await stampWrite({ [KEYS.meta]: { schema: SCHEMA_VERSION, installedAt: Date.now(), lastOpenedAt: 0 }, [KEYS.settings]: normalizeSettings({}), [KEYS.layouts]: {} }, "settings", "layouts"));
  });
}
