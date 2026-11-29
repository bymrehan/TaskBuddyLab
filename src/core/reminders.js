/* Reminder engine — pure functions shared by the service worker (notifications)
   and the pages (billboards, character moods). Given the tasks, settings, the
   record of already-fired reminders and "now", it decides what fires.

   Rules:
   • Each reminder offset fires once, and only inside its own window — from its
     threshold down to the next smaller one — so a task created 7 minutes before
     its deadline gets the 5-minute reminder, not a burst of 60/30/10.
   • The at-deadline reminder (offset 0) fires once, up to an hour after the deadline.
   • A snoozed task stays silent until the snooze ends, then fires one "snooze" reminder.
   • Quiet hours hold back notifications (urgent tasks can be allowed through). */
import { dueTs, hasExactTime, timeInRange, timeStr, todayStr } from "./util.js";

export const OVERDUE_GRACE_MS = 60 * 60 * 1000;
const MIN = 60000;

export function offsetsFor(task, settings) {
  const list = Array.isArray(task.reminders) ? task.reminders : settings.reminders.offsets;
  return [...new Set(list)].sort((a, b) => b - a);
}
export function inQuietHours(settings, now = Date.now()) {
  const q = settings.reminders.quiet;
  return !!(q && q.enabled && timeInRange(timeStr(new Date(now)), q.start, q.end));
}

/* Urgency of one task right now → drives moods, billboards, sorting. */
export function urgencyOf(task, now = Date.now(), leadMin = 60) {
  if (task.done) return { level: "done", ms: null };
  const t = dueTs(task);
  if (t === null) return { level: "none", ms: null };
  const ms = t - now;
  if (ms <= 0) return { level: "overdue", ms };
  if (task.snoozedUntil && task.snoozedUntil > now && ms > 0) return { level: "snoozed", ms };
  if (ms <= 10 * MIN) return { level: "imminent", ms };
  if (ms <= Math.max(leadMin, 15) * MIN) return { level: "soon", ms };
  if (task.dueDate === todayStr() || ms <= 24 * 60 * MIN) return { level: "today", ms };
  return { level: "later", ms };
}
export const URGENCY_RANK = { overdue: 6, imminent: 5, soon: 4, snoozed: 3, today: 2, later: 1, none: 0, done: -1 };

/* Decide which reminders to fire now. Returns { fire, fired, changed, next }.
   `fired` is a {taskId: [keys]} map (keys "o60", "o0", "s<ts>"); it is copied, not mutated. */
export function planReminders(tasks, settings, firedIn, now = Date.now()) {
  const fired = {};
  const live = new Set(tasks.map((t) => t.id));
  let changed = false;
  Object.keys(firedIn || {}).forEach((id) => { if (live.has(id) && Array.isArray(firedIn[id])) fired[id] = firedIn[id].slice(); else changed = true; });
  const fire = [];
  let next = null;
  const soonest = (ts) => { if (ts > now && (next === null || ts < next)) next = ts; };
  const enabled = settings.power && settings.reminders.enabled;
  const quiet = inQuietHours(settings, now);

  for (const task of tasks) {
    if (task.done || !hasExactTime(task)) continue;
    const due = dueTs(task);
    const left = due - now;
    const offs = offsetsFor(task, settings);
    if (!offs.length && !task.snoozedUntil) continue;
    const f = fired[task.id] || (fired[task.id] = []);
    const mark = (k) => { if (!f.includes(k)) { f.push(k); changed = true; } };
    const muted = !enabled || (quiet && !(settings.reminders.quiet.allowUrgent && task.priority === "urgent"));

    // Snooze: silence until it ends, then one reminder (if it ended recently).
    if (task.snoozedUntil) {
      if (task.snoozedUntil > now) { soonest(task.snoozedUntil); continue; }
      const key = "s" + task.snoozedUntil;
      if (!f.includes(key)) {
        if (muted) continue;
        mark(key);
        // Anything that would have fired during the snooze is skipped.
        offs.forEach((o) => { if (due - o * MIN <= task.snoozedUntil) mark("o" + o); });
        if (now - task.snoozedUntil < 2 * 60 * MIN) fire.push({ task, key, offset: null, snooze: true, left });
        continue;
      }
    }

    if (left <= 0) {
      offs.forEach((o) => { if (o > 0) mark("o" + o); });
      if (offs.includes(0) && !f.includes("o0")) {
        if (left < -OVERDUE_GRACE_MS) mark("o0");
        else if (!muted) { mark("o0"); fire.push({ task, key: "o0", offset: 0, left }); }
      }
      continue;
    }
    let firedOne = false;
    for (let i = 0; i < offs.length; i++) {
      const o = offs[i], lower = i + 1 < offs.length ? offs[i + 1] : -1;
      const key = "o" + o;
      if (f.includes(key)) continue;
      const trigger = due - o * MIN;
      if (o === 0) { soonest(due); continue; }
      if (left <= o * MIN && left > Math.max(lower, 0) * MIN) {
        if (!firedOne && !muted) { mark(key); fire.push({ task, key, offset: o, left }); firedOne = true; }
      } else if (left <= Math.max(lower, 0) * MIN) {
        mark(key);              // its window has passed: never fire late
      } else soonest(trigger);
    }
  }
  Object.keys(fired).forEach((id) => { if (!fired[id].length) delete fired[id]; });
  return { fire, fired, changed: changed || fire.length > 0, next };
}

/* The toolbar badge number. */
export function badgeCount(tasks, settings) {
  if (!settings.power || settings.reminders.badge === "off") return 0;
  if (settings.reminders.badge === "pending") return tasks.filter((t) => !t.done).length;
  const today = todayStr();
  return tasks.filter((t) => !t.done && t.dueDate && t.dueDate <= today).length;
}
