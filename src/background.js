/* TaskBuddyLab service worker (Manifest V3, event-driven).
   Owns: reminder notifications, the toolbar badge, first-run migration and
   opening the app. It keeps no state in memory between wake-ups — everything
   lives in chrome.storage — so it is safe to be stopped by Chrome at any time.

   Scheduling: a 1-minute safety alarm ("tb.tick") plus a precise one-shot alarm
   ("tb.next") for the next reminder moment. Both run the same idempotent check;
   the fired-set in storage guarantees each reminder is delivered at most once,
   and notification ids are deterministic, so a duplicate can only replace, never stack. */
import * as Store from "./core/store.js";
import { KEYS } from "./core/store.js";
import { normalizeTasks, normalizeSettings } from "./core/schema.js";
import { planReminders, badgeCount } from "./core/reminders.js";
import { fmtDuration, fmtTime, isObj, pick, setClock24 } from "./core/util.js";
import { castOf } from "./chars/cast.js";
import { NOTIFY } from "./chars/lines.js";
import * as Sync from "./core/sync.js";

const TICK = "tb.tick", NEXT = "tb.next";
const AUTOCLEAR_MS = { "3h": 3 * 3600e3, "1d": 864e5, "7d": 7 * 864e5 };
const APP = "pages/app.html";

/* ---------- one check at a time ---------- */
let running = Promise.resolve();
function check() { running = running.then(doCheck, doCheck).catch((e) => console.warn("[TaskBuddyLab] check failed", e)); return running; }

async function doCheck() {
  const res = await Store.rawGet([KEYS.tasks, KEYS.settings, KEYS.fired]);
  const tasks = normalizeTasks(res[KEYS.tasks]);
  const settings = normalizeSettings(res[KEYS.settings]);
  setClock24(settings.widgets.clock24);
  const plan = planReminders(tasks, settings, isObj(res[KEYS.fired]) ? res[KEYS.fired] : {}, Date.now());
  if (plan.changed) await Store.rawSet({ [KEYS.fired]: plan.fired });
  for (const item of plan.fire) notify(item, settings);

  chrome.alarms.clear(NEXT);
  if (plan.next && settings.power && settings.reminders.enabled) chrome.alarms.create(NEXT, { when: plan.next + 750 });

  const maxAge = AUTOCLEAR_MS[settings.tasks.autoClear];
  if (maxAge && tasks.some((t) => t.done && t.completedAt && Date.now() - t.completedAt > maxAge)) await Store.Tasks.purgeCompleted(maxAge);

  paintBadge(tasks, settings);
}

function voiceLine(kind, role) {
  const set = NOTIFY[kind] || NOTIFY.soon;
  return pick((set[role] || []).concat(set["*"]));
}
function notify(item, settings) {
  const { task, offset, snooze, left } = item;
  const ch = settings.characters.cast[task.characterId] || castOf(task.characterId);
  const role = task.characterRole || (settings.characters.cast[task.characterId] || {}).role || castOf(task.characterId).role;
  const name = ch.name || castOf(task.characterId).name;
  let head, kind;
  if (snooze) { head = "Snooze over"; kind = "snooze"; }
  else if (offset === 0) { head = "Time's up"; kind = "due"; }
  else { head = "Due in " + fmtDuration(left); kind = "soon"; }
  const when = task.dueTime ? "Due " + fmtTime(task.dueTime) : "";
  const voiced = settings.characters.enabled && !settings.characters.quiet && settings.characters.dialogue !== "off";
  chrome.notifications.create("tf|" + task.id + "|" + item.key, {
    type: "basic",
    iconUrl: chrome.runtime.getURL("assets/icons/icon128.png"),
    title: (voiced ? name + " · " : "") + head,
    message: task.title || "Untitled task",
    contextMessage: [voiced ? "“" + voiceLine(kind, role) + "”" : "", when].filter(Boolean).join("  ·  "),
    buttons: [{ title: "Complete" }, { title: "Snooze " + settings.reminders.snooze + " min" }],
    priority: 2,
    requireInteraction: !!settings.reminders.sticky,
    silent: !settings.reminders.sound
  }, () => void chrome.runtime.lastError);
}
const taskIdOf = (notifId) => { const p = String(notifId).split("|"); return p[0] === "tf" ? p[1] : null; };

chrome.notifications.onClicked.addListener((nid) => {
  const id = taskIdOf(nid);
  chrome.notifications.clear(nid);
  if (id) openApp({ task: id });
});
chrome.notifications.onButtonClicked.addListener(async (nid, idx) => {
  const id = taskIdOf(nid);
  chrome.notifications.clear(nid);
  if (!id) return;
  if (idx === 0) await Store.Tasks.setDone(id, true);
  else { const s = await Store.getSettings(); await Store.Tasks.snooze(id, s.reminders.snooze); }
  check();
});

/* ---------- badge ---------- */
function paintBadge(tasks, settings) {
  const n = badgeCount(tasks, settings);
  chrome.action.setBadgeText({ text: n ? (n > 99 ? "99+" : String(n)) : "" });
  chrome.action.setBadgeBackgroundColor({ color: "#ef5a43" });
  if (chrome.action.setBadgeTextColor) chrome.action.setBadgeTextColor({ color: "#ffffff" });
}

/* ---------- open the app (reuse an open TaskBuddyLab tab when possible) ---------- */
async function openApp(opts = {}) {
  const base = chrome.runtime.getURL(APP);
  try {
    if (chrome.runtime.getContexts) {
      const ctxs = await chrome.runtime.getContexts({ contextTypes: ["TAB"] });
      const hit = ctxs.find((c) => c.documentUrl && c.documentUrl.startsWith(base) && /[?&]surface=dash/.test(c.documentUrl))
        || ctxs.find((c) => c.documentUrl && c.documentUrl.startsWith(base));
      if (hit && hit.tabId >= 0) {
        await chrome.tabs.update(hit.tabId, { active: true });
        if (hit.windowId >= 0) await chrome.windows.update(hit.windowId, { focused: true });
        chrome.runtime.sendMessage({ type: "tb.open", task: opts.task || null, view: opts.view || null }, () => void chrome.runtime.lastError);
        return;
      }
    }
  } catch (e) { /* fall through to a new tab */ }
  const q = new URLSearchParams({ surface: "dash" });
  if (opts.view) q.set("view", opts.view);
  if (opts.task) q.set("task", opts.task);
  chrome.tabs.create({ url: base + "?" + q.toString() });
}

/* ---------- data safety: daily local snapshot ---------- */
async function dailySnapshot() {
  const last = (await Store.listBackups()).find((b) => b.reason === "daily");
  if (!last || Date.now() - last.at > 20 * 3600e3) await Store.snapshotNow("daily");
}
/* ---------- lifecycle ---------- */
function ensureAlarms() {
  chrome.alarms.get(TICK, (a) => { if (!a) chrome.alarms.create(TICK, { periodInMinutes: 1 }); });
}
chrome.runtime.onInstalled.addListener(async (details) => {
  ensureAlarms();
  // An update never touches the data — but keep a copy of it from just before, anyway.
  if (details.reason === "update") await Store.snapshotNow("before-update " + (details.previousVersion || "")).catch(() => {});
  if (details.reason === "install") await Sync.holdFreshInstall().catch(() => {});
  const r = await Store.ensureMigrated().catch(() => ({}));
  if (details.reason === "install") chrome.tabs.create({ url: chrome.runtime.getURL(APP) + "?surface=dash&welcome=1" + (r && r.migrated ? "&migrated=1" : "") });
  Sync.syncNow();
  check();
});
chrome.runtime.onStartup.addListener(() => { ensureAlarms(); Sync.syncNow(); check(); });
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === TICK || a.name === NEXT) check();
  if (a.name === TICK) { Sync.maybePeriodicSync().catch(() => {}); dailySnapshot().catch(() => {}); }
});
Sync.startSync();

let changeTimer = null;
chrome.storage.onChanged.addListener((ch, area) => {
  if (area !== "local" || !(ch[KEYS.tasks] || ch[KEYS.settings])) return;
  clearTimeout(changeTimer);
  changeTimer = setTimeout(check, 400);
});

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg || typeof msg.type !== "string") return;
  if (msg.type === "tb.openApp") { openApp(msg); reply && reply({ ok: true }); }
  else if (msg.type === "tb.check") { check().then(() => reply && reply({ ok: true })); return true; }
  else if (msg.type === "tb.syncNow") { Sync.syncNow().then((st) => reply && reply({ ok: true, state: st }), (e) => reply && reply({ ok: false, error: String(e && e.message) })); return true; }
  else if (msg.type === "tb.syncEnable") { Sync.setEnabled(!!msg.enabled).then(() => reply && reply({ ok: true })); return true; }
  else if (msg.type === "tb.testNotification") {
    Store.getSettings().then((s) => {
      chrome.notifications.create("tb-test", {
        type: "basic", iconUrl: chrome.runtime.getURL("assets/icons/icon128.png"),
        title: "Pip · Test reminder", message: "Notifications are working!", contextMessage: "“You've got this!”",
        priority: 2, silent: !s.reminders.sound
      }, () => reply && reply({ ok: !chrome.runtime.lastError, error: chrome.runtime.lastError && chrome.runtime.lastError.message }));
    });
    return true;
  }
});

ensureAlarms();
Store.ensureMigrated()
  .then(() => Store.recoverIfLost().catch(() => false))
  .then((recovered) => { if (recovered) console.warn("[TaskBuddyLab] task list was missing — restored from the latest local snapshot"); })
  .then(check, check);
