/* Emotion state machine (one per character instance).
   A character has a BASE mood derived from its task's real state (urgency, done,
   overdue) plus the user's activity, and short TRANSIENT reactions triggered by
   events (hover, completion, snooze...). Transients expire back to the base.
   A minimum dwell time stops faces flickering when inputs change quickly. */

export const STATES = ["neutral", "happy", "focused", "excited", "worried", "annoyed", "disappointed", "celebrating", "sleepy", "asleep", "confused", "surprised"];

/* Base mood from task urgency, flavoured by personality. */
const BASE = {
  done:     { "*": "happy" },
  overdue:  { "*": "disappointed", joker: "confused", competitor: "annoyed", motivator: "worried", coach: "focused" },
  imminent: { "*": "worried", coach: "focused", competitor: "focused", motivator: "excited", planner: "focused" },
  soon:     { "*": "worried", coach: "focused", competitor: "focused", planner: "focused", motivator: "excited", joker: "neutral" },
  snoozed:  { "*": "neutral", sleepy: "sleepy" },
  today:    { "*": "focused", motivator: "happy", joker: "happy", dreamer: "happy", sleepy: "neutral", drama: "happy" },
  later:    { "*": "neutral", motivator: "happy", dreamer: "happy", sleepy: "sleepy" },
  none:     { "*": "neutral", motivator: "happy", dreamer: "happy", sleepy: "sleepy", joker: "happy" }
};
export function baseMood(level, role, idleMs) {
  const row = BASE[level] || BASE.none;
  let m = row[role] || row["*"];
  // Long inactivity: calm moods get drowsy (urgent ones stay alert).
  if (idleMs > 10 * 60000 && ["neutral", "happy", "sleepy"].includes(m)) m = role === "sleepy" ? "asleep" : "sleepy";
  else if (idleMs > 4 * 60000 && role === "sleepy" && ["neutral", "happy"].includes(m)) m = "sleepy";
  return m;
}

export class Mood {
  constructor() {
    this.base = "neutral";
    this.transient = null;
    this.until = 0;
    this.changedAt = 0;
    this.shown = "neutral";
  }
  setBase(m, now = Date.now()) {
    if (m === this.base) return false;
    if (now - this.changedAt < 1500 && this.transient === null) return false;   // dwell
    this.base = m;
    this.changedAt = now;
    return true;
  }
  react(m, ms, now = Date.now()) {
    this.transient = m;
    this.until = now + ms;
    this.changedAt = now;
  }
  current(now = Date.now()) {
    if (this.transient && now < this.until) return this.transient;
    this.transient = null;
    return this.base;
  }
}
