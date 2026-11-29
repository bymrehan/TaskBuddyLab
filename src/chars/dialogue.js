/* Dialogue picker: contextual, varied and rate-limited.
   • role lines are mixed with shared lines
   • the last few lines are never repeated
   • each (character, trigger) pair has its own cooldown
   • a global gap keeps the scene from getting noisy (set by "dialogue frequency")
   • quiet mode / dialogue "off" silence everything except explicitly forced lines */
import { LINES, CHATS } from "./lines.js";
import { fmtDuration } from "../core/util.js";

const COOLDOWN = { hover: 25e3, hoverAgain: 30e3, click: 6e3, idle: 90e3, dueToday: 30 * 60e3, dueSoon: 4 * 60e3, imminent: 3 * 60e3,
  overdue: 10 * 60e3, created: 0, complete: 0, groupComplete: 20e3, allDone: 60e3, reopen: 0, snooze: 0, delete: 0, greet: 0, welcome: 0, empty: 120e3 };
const GAP = { rare: 30e3, normal: 9e3, chatty: 3.5e3 };
const CHANCE = { rare: 0.3, normal: 0.65, chatty: 1 };
/* Triggers that carry real information or respond to the user's action: they bypass the ambient chance roll. */
const IMPORTANT = new Set(["created", "complete", "groupComplete", "allDone", "reopen", "snooze", "dueSoon", "imminent", "overdue", "welcome", "click", "hoverAgain", "delete"]);

export class Dialogue {
  constructor(getSettings) {
    this.getSettings = getSettings;
    this.recent = [];
    this.cool = new Map();
    this.lastAt = 0;
  }
  level() {
    const c = this.getSettings().characters;
    if (!c.enabled || c.quiet || c.dialogue === "off" || this.getSettings().motion.focus) return "off";
    return c.dialogue;
  }
  /* Returns a line or null. key = per-character identity for cooldowns. */
  pick(trigger, role, key, ctx = {}, opt = {}) {
    const lvl = this.level();
    if (lvl === "off" && !opt.force) return null;
    const now = Date.now();
    const ck = key + ":" + trigger;
    if (!opt.force) {
      if ((this.cool.get(ck) || 0) > now) return null;
      if (!IMPORTANT.has(trigger) && now - this.lastAt < (GAP[lvl] || GAP.normal)) return null;
      if (!IMPORTANT.has(trigger) && Math.random() > (CHANCE[lvl] || 0.6)) return null;
      if (IMPORTANT.has(trigger) && lvl === "rare" && now - this.lastAt < 2500) return null;
    }
    let pool;
    if (trigger === "hoverAgain") {
      const tier = opt.tier || "playful";
      pool = (LINES.hoverAgain[tier] || LINES.hoverAgain.playful).slice();
    } else {
      const set = LINES[trigger];
      if (!set) return null;
      pool = (set[role] || []).concat(set[role] ? set[role] : [], set["*"] || []);   // role lines weighted ×2
    }
    const fresh = pool.filter((l) => !this.recent.includes(l));
    const line = (fresh.length ? fresh : pool)[Math.floor(Math.random() * (fresh.length ? fresh.length : pool.length))];
    if (!line) return null;
    this.recent.push(line);
    if (this.recent.length > 14) this.recent.shift();
    this.cool.set(ck, now + (COOLDOWN[trigger] != null ? COOLDOWN[trigger] : 15e3));
    this.lastAt = now;
    return fill(line, ctx);
  }
  chat() {
    if (this.level() === "off") return null;
    const now = Date.now();
    if (now - this.lastAt < (GAP[this.level()] || GAP.normal) * 1.5) return null;
    const fresh = CHATS.filter((c) => !this.recent.includes(c[0]));
    const c = (fresh.length ? fresh : CHATS)[Math.floor(Math.random() * (fresh.length || CHATS.length))];
    this.recent.push(c[0]);
    if (this.recent.length > 14) this.recent.shift();
    this.lastAt = now;
    return c;
  }
}

export function fill(line, ctx) {
  const task = ctx.task ? (ctx.task.length > 34 ? ctx.task.slice(0, 32) + "…" : ctx.task) : "this task";
  const time = ctx.ms != null ? fmtDuration(Math.abs(ctx.ms)) : "a little";
  return line.replace(/\{task\}/g, "“" + task + "”").replace(/\{time\}/g, time).replace(/\{name\}/g, ctx.name || "")
    .replace(/\{user\}/g, ctx.user || "friend").replace(/\{n\}/g, String(ctx.n != null ? ctx.n : ""))
    .replace(/\{overdue\}/g, String(ctx.overdue != null ? ctx.overdue : ""));
}
