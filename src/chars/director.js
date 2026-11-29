/* Director — decides what characters feel, say and do.
   It only knows what the app state tells it: each character is bound to one task
   id, and every reaction comes from a real change (task created, completed,
   reopened, snoozed, deadline approaching, overdue) or a real interaction
   (hover, click, inactivity). It never invents task status.

   Stages register with a config (zones, spots, limits); the director chooses
   which tasks get an actor there, moves them between zones as urgency changes,
   and runs a light idle loop (wander, chat, trait animations) while visible. */
import { CAST, castOf, VARIANTS, ROLES } from "./cast.js";
import { Mood, baseMood } from "./emotion.js";
import { Dialogue } from "./dialogue.js";
import { urgencyOf, URGENCY_RANK } from "../core/reminders.js";
import { hash, seeded, lerp, dueTs, Emitter } from "../core/util.js";

const ZONE_OF = { overdue: "upcoming", imminent: "upcoming", soon: "upcoming", today: "active", snoozed: "active", later: "active", none: "active", done: "done" };
const IDLE_GAP = { calm: [16e3, 26e3], normal: [7e3, 13e3], lively: [3.5e3, 7e3] };
const PERF_CAP = { low: 6, balanced: 20, high: 60 };

export class Director extends Emitter {
  constructor(app) {
    super();
    this.app = app;
    this.moods = new Map();
    this.prev = null;            // previous snapshot: id → {level, done}
    this.stages = new Map();     // stage → cfg
    this.dialogue = new Dialogue(() => this.app.settings);
    this.hovers = new Map();     // actor key → [timestamps]
    this.completions = [];
    this.lastActivity = Date.now();
    this.idleT = null;
    this.paused = false;
    this.onActivity = this.onActivity.bind(this);
    ["pointermove", "keydown", "pointerdown", "wheel"].forEach((ev) => window.addEventListener(ev, this.onActivity, { passive: true }));
  }

  /* ---------- identity ---------- */
  lineup(tasks) {
    const byChar = new Map();
    const out = new Map();
    tasks.slice().sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1)).forEach((t) => {
      const n = byChar.get(t.characterId) || 0;
      byChar.set(t.characterId, n + 1);
      out.set(t.id, n);
    });
    this.variants = out;
  }
  identity(task) {
    const s = this.app.settings.characters.cast[task.characterId] || {};
    const base = castOf(task.characterId);
    const variant = (this.variants && this.variants.get(task.id)) || 0;
    const v = VARIANTS[variant % VARIANTS.length];
    const name = (s.name || base.name) + (v.label ? " " + v.label : "");
    return { charId: base.id, variant, name, role: task.characterRole || s.role || base.role, hidden: !!s.hidden };
  }
  roleName(role) { return (ROLES[role] || ROLES.motivator).name; }
  mood(taskId) { const m = this.moods.get(taskId); return m ? m.current() : "neutral"; }

  /* ---------- settings-derived switches ---------- */
  get s() { return this.app.settings; }
  enabled() { return this.s.characters.enabled; }
  calm() { return this.s.characters.quiet || this.s.motion.focus; }
  cap() {
    let perf = this.s.motion.performance;
    if (perf === "auto") perf = (navigator.hardwareConcurrency || 4) <= 4 ? "balanced" : "high";
    return PERF_CAP[perf] || 10;
  }

  /* ---------- the main sync: called on every data change and on a slow tick ---------- */
  refresh(tasks, opts = {}) {
    this.lineup(tasks);
    const now = Date.now();
    const idleMs = now - this.lastActivity;
    const lead = this.s.stage.billboardLead;
    const snap = new Map();
    const events = [];
    tasks.forEach((t) => {
      const u = urgencyOf(t, now, lead);
      snap.set(t.id, { level: u.level, done: t.done, ms: u.ms });
      let m = this.moods.get(t.id);
      if (!m) { m = new Mood(); this.moods.set(t.id, m); }
      const role = this.identity(t).role;
      m.setBase(baseMood(u.level, role, this.calm() ? 0 : idleMs), now);
      if (this.prev && !opts.silent) {
        const p = this.prev.get(t.id);
        if (!p) events.push(["created", t]);
        else if (!p.done && t.done) events.push(["complete", t]);
        else if (p.done && !t.done) events.push(["reopen", t]);
        else if (!t.done && p.level !== u.level) {
          if (u.level === "overdue") events.push(["overdue", t, u]);
          else if (u.level === "imminent" && p.level !== "overdue") events.push(["imminent", t, u]);
          else if (u.level === "soon" && !["imminent", "overdue"].includes(p.level)) events.push(["dueSoon", t, u]);
          else if (u.level === "snoozed") events.push(["snooze", t, u]);
        }
      }
    });
    if (this.prev && !opts.silent) this.prev.forEach((p, id) => { if (!snap.has(id)) events.push(["delete", { id }]); });
    [...this.moods.keys()].forEach((id) => { if (!snap.has(id)) this.moods.delete(id); });
    this.prev = snap;
    this.tasks = tasks;
    this.stages.forEach((cfg, stage) => this.populate(stage, cfg));
    this.paintMoods();
    events.forEach((e) => this.react(...e));
    this.emit("billboards", this.billboardCandidates(tasks, now));
  }
  paintMoods() {
    this.forEachActor((a) => { if (a.taskId) a.setEmotion(this.mood(a.taskId)); });
    this.emit("moods");
  }
  forEachActor(fn) { this.stages.forEach((cfg, st) => st.list().forEach((a) => fn(a, st, cfg))); }
  actorsFor(taskId) { const out = []; this.forEachActor((a, st) => { if (a.taskId === taskId) out.push([a, st]); }); return out; }

  billboardCandidates(tasks, now) {
    return tasks.filter((t) => !t.done && dueTs(t) !== null).map((t) => ({ task: t, u: urgencyOf(t, now, this.s.stage.billboardLead) }))
      .filter(({ u, task }) => ["soon", "imminent"].includes(u.level) || (u.level === "overdue" && now - dueTs(task) < 6 * 3600e3))
      .sort((a, b) => URGENCY_RANK[b.u.level] - URGENCY_RANK[a.u.level] || a.u.ms - b.u.ms);
  }

  /* ---------- stages ---------- */
  attach(stage, cfg) {
    const c = Object.assign({ max: 12, includeDone: false, hosts: true, zones: null, wander: true, label: true }, cfg);
    stage.o.onHover = (a) => this.hover(a, stage);
    stage.o.onLeave = () => {};
    stage.o.onClick = (a, st, e) => this.click(a, st, e);
    this.stages.set(stage, c);
    if (this.tasks) { this.populate(stage, c); this.paintMoods(); }
    this.scheduleIdle();
    return () => this.detach(stage);
  }
  detach(stage) { this.stages.delete(stage); stage.destroy(); }

  pickForStage(cfg) {
    if (!this.enabled() || !this.tasks) return [];
    const now = Date.now();
    if (cfg.pick) return cfg.pick(this.tasks).filter((t) => !this.identity(t).hidden).slice(0, Math.min(cfg.max, this.cap()));
    const live = this.tasks.filter((t) => !t.done && !this.identity(t).hidden);
    live.sort((a, b) => (b.pinned - a.pinned) || (URGENCY_RANK[urgencyOf(b, now).level] - URGENCY_RANK[urgencyOf(a, now).level])
      || ((dueTs(a) || 9e15) - (dueTs(b) || 9e15)) || a.order - b.order);
    const max = Math.min(cfg.max, this.cap());
    const picked = live.slice(0, max);
    // Just-finished tasks linger a few seconds so their character can celebrate before leaving.
    const lingering = this.tasks.filter((t) => t.done && t.completedAt && now - t.completedAt < 7000);
    if (lingering.length && !cfg.includeDone) {
      picked.push(...lingering);
      clearTimeout(this.lingerT);
      this.lingerT = setTimeout(() => this.stages.forEach((c, st) => this.populate(st, c)), 7200);
    }
    if (cfg.includeDone && this.s.stage.showCompleted) {
      const done = this.tasks.filter((t) => t.done && t.completedAt && now - t.completedAt < 864e5 && !this.identity(t).hidden)
        .sort((a, b) => b.completedAt - a.completedAt).slice(0, Math.max(0, Math.min(3, max + 3 - picked.length)));
      picked.push(...done);
    }
    this.overflow = Math.max(0, live.length - max);
    return picked;
  }
  homeFor(task, stage, cfg, level) {
    const custom = cfg.custom && cfg.custom(task.id);
    if (custom) return custom;
    const zoneName = task ? ZONE_OF[level] || "active" : "active";
    const z = (cfg.zones && (cfg.zones[zoneName] || cfg.zones.active)) || null;
    const r = seeded(hash(task ? task.id : "host"));
    const b = z || stage.o.bounds;
    return { x: lerp(b.x0, b.x1, r()), y: lerp(b.y0, b.y1, r()) };
  }
  populate(stage, cfg) {
    const tasks = this.pickForStage(cfg);
    const want = new Map();
    const now = Date.now();
    tasks.forEach((t) => want.set(t.id, t));
    // remove actors whose task left the stage
    stage.list().forEach((a) => {
      if (a.host && (tasks.length || !this.enabled())) stage.remove(a.key, true);
      else if (!a.host && !want.has(a.key)) stage.remove(a.key, true);
    });
    tasks.forEach((t) => {
      const id = this.identity(t);
      const level = urgencyOf(t, now, this.s.stage.billboardLead).level;
      const home = this.homeFor(t, stage, cfg, level);
      const label = cfg.label ? `<b>${esc(id.name)}</b> · ${esc(t.title || "Untitled")}` : `<b>${esc(id.name)}</b>`;
      let a = stage.get(t.id);
      if (a && (a.charId !== id.charId || a.variant !== id.variant)) { stage.remove(t.id); a = null; }
      if (!a) {
        a = stage.add({ key: t.id, taskId: t.id, charId: id.charId, variant: id.variant, role: id.role, name: id.name, home, emotion: this.mood(t.id) });
        a.setLabel(label);
        a.zoneLevel = ZONE_OF[level];
      } else {
        stage.update(a, { taskId: t.id, role: id.role, name: id.name, home, label });
        if (a.zoneLevel !== ZONE_OF[level]) {
          a.zoneLevel = ZONE_OF[level];
          if (level === "done") a.later(() => stage.goHome(a), 1700);
          else if (!a.busy) stage.goHome(a);
        }
      }
      a.el.classList.toggle("is-done", t.done);
      a.setFlag(t.done ? null : level === "overdue" ? "overdue" : (level === "imminent" || level === "soon") ? "soon" : null);
    });
    // hosts keep an empty world alive
    if (!tasks.length && this.enabled() && cfg.hosts) {
      (cfg.hostIds || ["pip", "bix"]).forEach((cid, i) => {
        const key = "host-" + cid;
        if (stage.get(key)) return;
        const name = (this.s.characters.cast[cid] || {}).name || castOf(cid).name;
        const a = stage.add({ key, charId: cid, role: castOf(cid).role, name, home: this.homeFor(null, stage, Object.assign({}, cfg, { custom: null }), "none"), emotion: "happy" });
        a.host = true;
        a.x = Math.min(95, Math.max(5, a.home.x + (i - 1) * 9)); a.home = { x: a.x, y: a.home.y }; stage.place(a);
        a.setLabel(`<b>${esc(name)}</b> · waiting for a task`);
      });
    }
    this.emit("overflow", this.overflow || 0);
  }

  /* ---------- reactions to real events ---------- */
  say(taskId, trigger, ctx = {}, opt = {}) {
    const t = this.tasks && this.tasks.find((x) => x.id === taskId);
    if (!t) return null;
    const id = this.identity(t);
    const line = this.dialogue.pick(trigger, id.role, taskId, Object.assign({ task: t.title, user: this.s.widgets.userName, name: id.name }, ctx), opt);
    if (!line) return null;
    const actors = this.actorsFor(taskId);
    const tone = ["overdue", "imminent", "dueSoon"].includes(trigger) ? "alert" : ["complete", "groupComplete", "allDone"].includes(trigger) ? "party" : trigger === "reopen" ? "sad" : "";
    if (actors.length) actors.forEach(([a]) => a.say(line, { tone }));
    else this.emit("say", { task: t, identity: id, line, tone, trigger });
    return line;
  }
  react(kind, task, u) {
    const now = Date.now();
    const mood = this.moods.get(task.id);
    const actors = task.id ? this.actorsFor(task.id) : [];
    const moving = !this.s.motion.focus;
    switch (kind) {
      case "created":
        if (mood) mood.react("excited", 3500);
        actors.forEach(([a]) => a.later(() => a.act("hop"), 300));
        this.say(task.id, "created");
        break;
      case "complete": {
        if (mood) mood.react("celebrating", 6000);
        actors.forEach(([a]) => { a.act("celebrate"); });
        this.completions = this.completions.filter((t) => now - t < 10 * 60e3).concat(now);
        const allDone = this.tasks.length > 1 && this.tasks.every((t) => t.done);
        if (allDone || this.completions.length >= 3) {
          this.groupCelebrate(allDone ? "allDone" : "groupComplete", task.id);
          if (this.completions.length >= 3) this.completions = [];
        } else this.say(task.id, "complete");
        this.emit("celebrate", { task, group: false });
        break;
      }
      case "reopen":
        if (mood) mood.react("confused", 3000);
        actors.forEach(([a]) => a.act("wiggle"));
        this.say(task.id, "reopen");
        break;
      case "snooze":
        if (mood) mood.react(Math.random() < 0.5 ? "sleepy" : "neutral", 4000);
        actors.forEach(([a, st]) => { a.act("nod"); if (moving) st.goHome(a); });
        this.say(task.id, "snooze");
        break;
      case "delete":
        break;   // its actor waves goodbye as it leaves (handled by stage removal)
      case "dueSoon":
      case "imminent":
        if (mood) mood.react(kind === "imminent" ? "surprised" : "worried", 2500);
        actors.forEach(([a, st]) => { const c = this.stages.get(st); if (c && c.choreo) a.act("tap"); else this.toBillboard(a, st, kind === "imminent"); });
        this.say(task.id, kind, { ms: u && u.ms });
        break;
      case "overdue":
        if (mood) mood.react(this.identity(task).role === "joker" ? "confused" : "disappointed", 5000);
        actors.forEach(([a]) => a.act("slump"));
        this.say(task.id, "overdue", { ms: u && u.ms });
        break;
    }
    this.paintMoods();
    if (mood && mood.transient) setTimeout(() => this.paintMoods(), mood.until - now + 50);
  }
  toBillboard(a, st, run) {
    const spot = st.spot("billboard");
    if (!spot || this.s.motion.focus || a.busy) return;
    a.busy = true;
    st.moveTo(a, spot, { run }).then(() => { a.face(st.o.spots.billboard.face || 1); return a.act("tap"); }).then(() => { a.busy = false; });
  }
  groupCelebrate(trigger, speakerId) {
    let first = true;
    this.forEachActor((a) => {
      if (!a.taskId && !a.host) return;
      a.later(() => a.act(Math.random() < 0.5 ? "dance" : "celebrate"), Math.random() * 400);
      if (a.taskId) { const m = this.moods.get(a.taskId); if (m) m.react("celebrating", 5000); }
    });
    const line = this.dialogue.pick(trigger, "motivator", "group", { user: this.s.widgets.userName });
    if (line) {
      const target = this.actorsFor(speakerId)[0] || this.anyActor();
      if (target) (target[0] || target).say(line, { tone: "party" });
      else this.emit("say", { line, tone: "party", trigger });
    }
    this.emit("celebrate", { group: true });
    this.paintMoods();
    setTimeout(() => this.paintMoods(), 5200);
  }
  anyActor() { let out = null; this.forEachActor((a) => { if (!out) out = a; }); return out; }

  /* ---------- interactions ---------- */
  hover(a, stage) {
    if (!this.s.characters.cursor || this.calm()) return;
    const now = Date.now();
    const list = (this.hovers.get(a.key) || []).filter((t) => now - t < 20e3);
    list.push(now);
    this.hovers.set(a.key, list);
    const ann = this.s.characters.annoyance;
    const threshold = ann === "gentle" ? 4 : 3;
    const task = a.taskId && this.tasks.find((t) => t.id === a.taskId);
    if (ann !== "off" && list.length >= threshold) {
      const tier = ann;
      const line = this.dialogue.pick("hoverAgain", a.role, a.key, { task: task && task.title, user: this.s.widgets.userName }, { tier });
      if (line) {
        a.say(line, { tone: tier === "sassy" ? "alert" : "" });
        if (tier !== "gentle" && task) { const m = this.moods.get(task.id); if (m) { m.react("annoyed", 3500); this.paintMoods(); setTimeout(() => this.paintMoods(), 3600); } }
        else if (!task) a.setEmotion("annoyed");
        a.act(tier === "sassy" ? "shake" : "wiggle");
        this.hovers.set(a.key, []);
        if (!task) setTimeout(() => a.setEmotion("happy"), 3500);
        return;
      }
    }
    if (list.length === 1) {
      a.act(Math.random() < 0.6 ? "wave" : "hop");
      if (task) { const m = this.moods.get(task.id); if (m && ["neutral", "happy", "sleepy", "asleep"].includes(m.current())) { m.react("happy", 2200); this.paintMoods(); setTimeout(() => this.paintMoods(), 2300); } }
      const line = this.dialogue.pick(a.host ? "empty" : "hover", a.role, a.key, { task: task && task.title, user: this.s.widgets.userName });
      if (line) a.say(line);
    }
  }
  click(a, stage, e) {
    const task = a.taskId && this.tasks.find((t) => t.id === a.taskId);
    a.act("hop");
    if (!task) { const line = this.dialogue.pick("empty", a.role, a.key, {}, { force: this.dialogue.level() !== "off" }); if (line) a.say(line); this.emit("hostClick", { actor: a }); return; }
    this.emit("actorClick", { actor: a, task, stage, event: e });
  }
  onActivity() {
    const now = Date.now();
    const wasIdle = now - this.lastActivity;
    this.lastActivity = now;
    if (wasIdle > 4 * 60e3 && this.tasks && !this.calm()) {
      this.paintMoodsAfterWake();
    }
  }
  paintMoodsAfterWake() {
    if (!this.tasks) return;
    this.refresh(this.tasks, { silent: true });
    const a = this.anyActor();
    if (a && a.taskId) {
      const m = this.moods.get(a.taskId);
      if (m) m.react("surprised", 1500);
      this.paintMoods();
      const line = this.dialogue.pick("welcome", a.role, a.key, { user: this.s.widgets.userName });
      if (line) a.say(line);
      setTimeout(() => this.paintMoods(), 1600);
    }
  }
  /* First open of the session: welcome back after a long absence, otherwise maybe greet.
     Then a buddy briefs the user on their tasks. */
  welcome(lastOpenedAt) {
    setTimeout(() => {
      const a = this.anyActor();
      const away = lastOpenedAt ? Date.now() - lastOpenedAt : 0;
      const trigger = away > 8 * 3600e3 ? "welcome" : "greet";
      const user = this.s.widgets.userName;
      if (!a) { if (trigger === "welcome") this.emit("say", { line: this.dialogue.pick("welcome", "motivator", "welcome", { user }) || "", tone: "", trigger }); return; }
      const line = this.dialogue.pick(trigger, a.role, a.key, { user }, { force: trigger === "welcome" && this.dialogue.level() !== "off" });
      if (line) { a.act("wave"); a.say(line); }
      // task briefing a few seconds later — only when the user actually has tasks
      setTimeout(() => {
        if (a.destroyed || this.dialogue.level() === "off") return;
        const live = (this.tasks || []).filter((t) => !t.done);
        if (!live.length) return;
        const overdue = live.filter((t) => { const d = dueTs(t); return d !== null && d < Date.now(); }).length;
        const ranked = live.slice().sort((x, y) => (y.pinned - x.pinned) || (URGENCY_RANK[urgencyOf(y, Date.now()).level] - URGENCY_RANK[urgencyOf(x, Date.now()).level]) || ((dueTs(x) || 9e15) - (dueTs(y) || 9e15)));
        const next = ranked[0];
        const b = this.dialogue.pick("briefing", a.role, a.key + ":brief", { user, n: live.length, overdue, task: next && next.title });
        if (b) { a.act("nod"); a.say(b); }
      }, 5200);
    }, 1200);
  }

  /* ---------- idle life ---------- */
  setPaused(p) {
    this.paused = p;
    if (p) { clearTimeout(this.idleT); this.idleT = null; }
    else this.scheduleIdle();
  }
  scheduleIdle() {
    if (this.idleT || this.paused) return;
    const [lo, hi] = IDLE_GAP[this.calm() ? "calm" : this.s.characters.animation] || IDLE_GAP.normal;
    this.idleT = setTimeout(() => { this.idleT = null; this.idleBeat(); this.scheduleIdle(); }, lerp(lo, hi, Math.random()));
  }
  idleBeat() {
    if (this.paused || document.hidden || this.s.motion.focus || !this.enabled()) return;
    const all = [];
    this.forEachActor((a, st, cfg) => { if (!cfg.choreo && !a.busy && !a.moving && !a.destroyed) all.push([a, st, cfg]); });
    if (!all.length) return;
    const [a, st, cfg] = all[Math.floor(Math.random() * all.length)];
    const mood = a.emotion;
    const sleepy = mood === "sleepy" || mood === "asleep";
    const r = Math.random();
    if (sleepy) { if (r < 0.3) a.act("slump"); return; }
    if (r < 0.34 && cfg.wander) {
      const zoneName = a.zoneLevel || "active";
      const z = cfg.zones && cfg.zones[zoneName];
      const p = st.randomPoint(z || null);
      st.moveTo(a, p).then((ok) => { if (ok && Math.random() < 0.25) a.sit(true); });
    } else if (r < 0.6) {
      a.idleAct();
    } else if (r < 0.7) {
      const line = this.dialogue.pick(a.host ? "empty" : "idle", a.role, a.key, { task: a.taskId && (this.tasks.find((t) => t.id === a.taskId) || {}).title });
      if (line) a.say(line);
    } else if (r < 0.82 && all.length > 1) {
      const others = all.filter(([b, s2]) => b !== a && s2 === st);
      if (!others.length) return;
      const [b] = others[Math.floor(Math.random() * others.length)];
      const chat = this.dialogue.chat();
      if (!chat) return;
      a.busy = b.busy = true;
      const meet = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      Promise.all([st.moveTo(a, { x: meet.x - 5, y: meet.y }), st.moveTo(b, { x: meet.x + 5, y: meet.y })]).then(() => {
        a.face(1); b.face(-1);
        a.say(chat[0]);
        a.later(() => { b.say(chat[1]); b.act("nod"); }, 2200);
        a.later(() => { a.busy = b.busy = false; }, 4400);
      });
    } else if (r < 0.9) {
      st.goHome(a);
    } else {
      a.sit(!a.sitting);
    }
  }

  destroy() {
    clearTimeout(this.idleT);
    ["pointermove", "keydown", "pointerdown", "wheel"].forEach((ev) => window.removeEventListener(ev, this.onActivity));
    [...this.stages.keys()].forEach((s) => this.detach(s));
  }
}
function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
export { CAST };
