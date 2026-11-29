/* The app object shared by every UI module on the main page (new tab / dashboard).
   Holds the current data, broadcasts changes, applies appearance, and exposes
   task actions. All writes go through core/store.js; the storage change feed
   brings every open surface (popup, other tabs) up to date. */
import * as Store from "../core/store.js";
import { normalizeLayout, priorityOf, FONTS } from "../core/schema.js";
import { Emitter, validHex, rgba, inkFor, mix, setClock24, todayStr, addDays, dueTs, isValidTime, pad2, dateStr } from "../core/util.js";
import { CAST } from "../chars/cast.js";
import { Director } from "../chars/director.js";
import { setStageReducedMotion } from "../chars/stage.js";
import { toast } from "../ui/overlay.js";

export function createApp(data, opts = {}) {
  const app = new Emitter();
  Object.assign(app, data);
  app.surface = opts.surface || "newtab";
  app.customizing = false;
  app.media = new Map();
  app.layoutFor = (tpl) => app.layouts[tpl] || normalizeLayout({});
  app.castList = () => CAST.map((c) => ({ id: c.id, name: (app.settings.characters.cast[c.id] || {}).name || c.name }));

  /* ---------- change feed ---------- */
  app.unsubscribeStore = Store.onChanged((ch) => {
    if (ch.settings) { app.settings = ch.settings; applyAppearance(app); }
    if (ch.layouts) { app.layouts = ch.layouts; }
    if (ch.ui) app.ui = ch.ui;
    if (ch.tasks) { app.tasks = ch.tasks; }
    if (ch.tasks || ch.settings) app.director.refresh(app.tasks);
    app.emit("change", ch);
  });

  app.director = new Director(app);
  app.actions = makeActions(app);
  return app;
}

/* ---------- appearance: scheme, motion, performance, theme overrides ---------- */
const mqDark = matchMedia("(prefers-color-scheme: dark)");
const mqReduce = matchMedia("(prefers-reduced-motion: reduce)");
export function reducedMotion(app) {
  const r = app.settings.motion.reduced;
  return r === "on" || (r === "system" && mqReduce.matches);
}
export function applyAppearance(app) {
  const root = document.documentElement, s = app.settings;
  setClock24(s.widgets.clock24);
  const forced = app.currentTemplate && app.currentTemplate.scheme;
  const scheme = forced && forced !== "any" ? forced : s.scheme === "auto" ? (mqDark.matches ? "dark" : "light") : s.scheme;
  root.dataset.scheme = scheme;
  const reduced = reducedMotion(app);
  root.classList.toggle("tb-reduced", reduced);
  setStageReducedMotion(reduced);
  let perf = s.motion.performance;
  if (perf === "auto") perf = (navigator.hardwareConcurrency || 4) <= 2 ? "low" : "balanced";
  root.classList.toggle("tb-perf-low", perf === "low");
  root.classList.toggle("tb-focus", !!s.motion.focus);
  root.classList.toggle("tb-quiet", !!s.characters.quiet);
  root.classList.toggle("tb-no-chars", !s.characters.enabled);
  root.dataset.ambient = s.motion.focus ? "off" : s.stage.ambient;
  // Theme color — ONE picked color drives the whole extension. Every
  // background, surface and glass tint is derived from its hue; the
  // extension works out the dark/light shades itself.
  if (s.appearance && validHex(s.appearance.accent)) {
    const acc = s.appearance.accent;
    root.style.setProperty("--accent", acc);
    root.style.setProperty("--h-acc", acc);
    root.style.setProperty("--focus", acc);
    const n = parseInt(acc.slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let hue = 0; const lig = (mx + mn) / 2, sat = d === 0 ? 0 : d / (1 - Math.abs(2 * lig - 1));
    if (d) hue = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    hue = Math.round(hue * 60); if (hue < 0) hue += 360;
    const S = Math.round(Math.min(72, Math.max(24, sat * 100)));
    const H = (l, sMul = 0.5, a = null) => a === null ? `hsl(${hue} ${Math.round(S * sMul)}% ${l}%)` : `hsla(${hue} ${Math.round(S * sMul)}% ${l}% / ${a})`;
    if (scheme === "dark") {
      root.style.setProperty("--bg", H(7, .55));
      root.style.setProperty("--surface", H(11, .5));
      root.style.setProperty("--surface-2", H(15, .48));
      root.style.setProperty("--surface-3", H(20, .45));
      root.style.setProperty("--panel-base", H(10, .5));
      root.style.setProperty("--panel-ink", H(95, .35));
      root.style.setProperty("--ink", H(95, .35));
      root.style.setProperty("--ink-2", H(76, .3));
      root.style.setProperty("--ink-3", H(58, .28));
      root.style.setProperty("--accent-soft", H(50, 1, .18));
    } else {
      root.style.setProperty("--bg", H(96.5, .6));
      root.style.setProperty("--surface", H(99.5, .5));
      root.style.setProperty("--surface-2", H(94, .55));
      root.style.setProperty("--surface-3", H(89, .5));
      root.style.setProperty("--panel-base", H(99, .5));
      root.style.setProperty("--panel-ink", H(13, .45));
      root.style.setProperty("--ink", H(13, .45));
      root.style.setProperty("--ink-2", H(38, .3));
      root.style.setProperty("--ink-3", H(55, .25));
      root.style.setProperty("--accent-soft", H(50, 1, .14));
    }
    root.style.setProperty("--glass-deep", H(11, .82, .58));
    // Designs set their own --h-acc on the mode element, which would shadow
    // the user's theme color — re-assert it on the mounted mode surfaces.
    document.querySelectorAll(".mode-home, .mode-dash").forEach((el) => el.style.setProperty("--h-acc", acc));
  }
  root.style.setProperty("--fx", String((s.motion.focus ? 0 : s.motion.effects) / 100));
  root.classList.remove("names-always", "names-hover", "names-never");
  root.classList.add("names-" + s.characters.names);
}
mqDark.addEventListener && mqDark.addEventListener("change", () => window.__tbApp && applyAppearance(window.__tbApp));
mqReduce.addEventListener && mqReduce.addEventListener("change", () => window.__tbApp && applyAppearance(window.__tbApp));

/* Theme overrides from Customize → CSS variables on the workspace. */
export async function applyTheme(app, ws, theme) {
  const t = theme || {};
  const set = (k, v) => { if (v == null) ws.style.removeProperty(k); else ws.style.setProperty(k, v); };
  // The Settings theme color wins over a layout's own accent — one color, everywhere.
  const effAcc = validHex(app.settings && app.settings.appearance && app.settings.appearance.accent) || validHex(t.accent);
  set("--accent", effAcc);
  set("--accent-ink", effAcc ? inkFor(effAcc) : null);
  set("--accent-soft", effAcc ? rgba(effAcc, 0.16) : null);
  set("--h-acc", effAcc);
  set("--font-body", t.font && FONTS[t.font] ? FONTS[t.font].css : null);
  set("--h-font", t.font && FONTS[t.font] ? FONTS[t.font].css : null);
  set("--h-display", t.font && FONTS[t.font] ? FONTS[t.font].css : null);
  set("--fs", t.fontScale ? String(t.fontScale) : null);
  set("--r-scale", t.radius != null ? String(t.radius / 14) : null);
  set("--panel-base", validHex(t.panel));
  set("--panel-ink", validHex(t.panel) ? inkFor(t.panel) : null);
  set("--panel-a", t.panelA != null ? String(t.panelA) : null);
  set("--panel-blur", t.blur != null ? t.blur + "px" : null);
  set("--sh-k", t.shadow != null ? String(t.shadow) : null);
}

/* ---------- actions ---------- */
function makeActions(app) {
  const A = {};
  const find = (id) => app.tasks.find((t) => t.id === id);
  A.add = async (partial) => {
    const p = Object.assign({ priority: app.settings.tasks.defaultPriority }, partial);
    if (!p.title || !String(p.title).trim()) p.title = "Untitled task";
    const t = await Store.Tasks.add(p);
    return t;
  };
  A.update = (id, patch) => Store.Tasks.update(id, patch);
  A.toggleDone = async (id) => { const t = find(id); if (!t) return; await Store.Tasks.setDone(id, !t.done); };
  A.setDone = (id, v) => Store.Tasks.setDone(id, v);
  A.togglePin = (id) => { const t = find(id); if (t) return Store.Tasks.update(id, { pinned: !t.pinned }); };
  A.remove = async (id, opt = {}) => {
    const removed = await Store.Tasks.remove(id);
    if (removed && !opt.silent) toast("Task deleted", { action: "Undo", onAction: () => Store.Tasks.restore(removed) });
    return removed;
  };
  A.removeMany = async (ids) => {
    const removed = await Store.Tasks.removeMany(ids);
    if (removed.length) toast(removed.length + (removed.length === 1 ? " task" : " tasks") + " deleted", { action: "Undo", onAction: () => Store.Tasks.restore(removed) });
  };
  A.duplicate = async (id) => { const c = await Store.Tasks.duplicate(id); if (c) toast("Duplicated — " + c.title); return c; };
  A.snooze = async (id, minutes) => {
    const m = minutes || app.settings.reminders.snooze;
    await Store.Tasks.snooze(id, m);
    toast("Snoozed for " + m + " minutes");
  };
  /* Reschedule presets relative to now / the current deadline. */
  A.reschedulePresets = (task) => {
    const now = new Date();
    const at = (d, hh, mm) => ({ dueDate: dateStr(d), dueTime: pad2(hh) + ":" + pad2(mm) });
    const plus = (min) => { const d = new Date(Date.now() + min * 60000); return { dueDate: dateStr(d), dueTime: pad2(d.getHours()) + ":" + pad2(d.getMinutes()) }; };
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const nextMon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ((8 - now.getDay()) % 7 || 7));
    const list = [
      { label: "In 1 hour", value: plus(60) },
      { label: "In 3 hours", value: plus(180) }
    ];
    if (now.getHours() < 17) list.push({ label: "This evening", hint: "18:00", value: at(now, 18, 0) });
    list.push({ label: "Tomorrow morning", hint: "09:00", value: at(tomorrow, 9, 0) });
    list.push({ label: "Next Monday", hint: "09:00", value: at(nextMon, 9, 0) });
    if (task && task.dueDate) list.push({ label: "Same time +1 day", value: { dueDate: addDays(task.dueDate, 1), dueTime: task.dueTime } });
    list.push({ label: "Remove deadline", value: { dueDate: null, dueTime: null }, danger: true });
    return list;
  };
  A.reschedule = async (id, value) => {
    await Store.Tasks.update(id, Object.assign({}, value, { snoozedUntil: null }));
    toast(value.dueDate ? "Rescheduled" : "Deadline removed");
  };
  A.reorder = (id, targetId, pos) => Store.Tasks.reorder(id, targetId, pos);
  A.setDoneMany = (ids, v) => Store.Tasks.setDoneMany(ids, v);
  A.clearCompleted = async () => {
    const removed = await Store.Tasks.clearCompleted();
    if (removed.length) toast("Cleared " + removed.length + " completed", { action: "Undo", onAction: () => Store.Tasks.restore(removed) });
    else toast("Nothing to clear");
  };
  A.patchSettings = (p) => Store.patchSettings(p);
  return A;
}

/* ---------- task queries (shared by templates) ---------- */
export const VIEWS = {
  active: { label: "Active", fn: (t) => !t.done },
  today: { label: "Today", fn: (t) => !t.done && t.dueDate && t.dueDate <= todayStr() },
  upcoming: { label: "Upcoming", fn: (t) => !t.done && t.dueDate && t.dueDate > todayStr() && t.dueDate <= addDays(todayStr(), 7) },
  overdue: { label: "Overdue", fn: (t) => !t.done && dueTs(t) !== null && dueTs(t) < Date.now() },
  pending: { label: "Pending", fn: (t) => !t.done && !(dueTs(t) !== null && dueTs(t) < Date.now()) },
  nodate: { label: "No date", fn: (t) => !t.done && !t.dueDate },
  pinned: { label: "Pinned", fn: (t) => t.pinned && !t.done },
  done: { label: "Completed", fn: (t) => t.done },
  all: { label: "All tasks", fn: () => true }
};
export function sortTasks(list, mode) {
  const rank = (t) => priorityOf(t.priority).rank;
  const due = (t) => { const d = dueTs(t); return d === null ? 9e15 : d; };
  const cmp = {
    smart: (a, b) => (a.done - b.done) || (b.pinned - a.pinned) || (due(a) - due(b)) || (rank(b) - rank(a)) || (a.order - b.order),
    manual: (a, b) => a.order - b.order,
    due: (a, b) => (due(a) - due(b)) || (a.order - b.order),
    priority: (a, b) => (rank(b) - rank(a)) || (due(a) - due(b)),
    created: (a, b) => b.createdAt - a.createdAt,
    title: (a, b) => (a.title || "").localeCompare(b.title || "", undefined, { sensitivity: "base" })
  }[mode] || ((a, b) => a.order - b.order);
  return list.slice().sort(cmp);
}
export function counts(tasks) {
  const now = Date.now(), today = todayStr();
  let active = 0, overdue = 0, dueToday = 0, doneToday = 0;
  tasks.forEach((t) => {
    if (t.done) { if (t.completedAt && dateStr(new Date(t.completedAt)) === today) doneToday++; return; }
    active++;
    const d = dueTs(t);
    if (d !== null && d < now) overdue++;
    else if (t.dueDate === today) dueToday++;
  });
  const total = active + doneToday;
  return { active, overdue, dueToday, doneToday, total: tasks.length, progress: total ? doneToday / total : 0 };
}
export { isValidTime, mix };
