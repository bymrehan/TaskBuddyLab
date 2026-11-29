/* Choreographer — gives the buddies a life on the homepage.
   The stage is the whole screen: a ground lane along the bottom edge and a sky
   lane above the page. Activities are small async scripts; a slow scheduler
   picks varied activities (weighted by personality and settings, never the
   same one twice in a row for a buddy), at most a couple at a time.
   Characters live UNDER the interface layer, so they can never block a control;
   idle stops are chosen away from panels that reach the ground.
   Events from the Director: urgent task → its buddy carries a sign in; task done →
   celebration with confetti; group milestones → dance party. */
import { h } from "../ui/dom.js";
import { icon } from "../ui/icons.js";
import { lerp, clamp, pick, fmtCountdown, dueTs } from "../core/util.js";
import { dismissBillboard, visibleCandidates } from "../ui/billboard.js";

const GROUND = [95.2, 98.6];          // y range (% of screen) where feet touch the ground
const SKY = [16, 40];                 // flight band
const GAP = { calm: [14e3, 24e3], normal: [6e3, 11e3], lively: [2.8e3, 5.5e3] };
const CONCURRENT = { calm: 1, normal: 2, lively: 3 };
const FLY_BY_ROLE = { competitor: "jetpack", planner: "jetpack", dreamer: "balloons", sleepy: "umbrella", motivator: "balloons", drama: "balloons", coach: "jetpack", joker: "heli" };

export class Choreographer {
  constructor(app, stage, layer, opt = {}) {
    this.app = app; this.stage = stage; this.layer = layer;
    this.opt = Object.assign({ avoid: () => [], solo: false }, opt);
    this.running = 0; this.timer = null; this.stopped = false;
    this.last = new Map();       // actor key → last activity
    this.signs = new Map();      // task id → level shown this session
    this.signActor = null;
    const D = app.director;
    this.offB = D.on("billboards", (c) => this.considerSigns(c));
    this.offC = D.on("celebrate", (e) => this.celebrate(e));
  }
  get s() { return this.app.settings; }
  level() { return this.s.characters.quiet || this.s.motion.focus ? "calm" : this.s.characters.animation; }
  start() { this.stopped = false; this.schedule(800 + Math.random() * 1500); }
  stop() { this.stopped = true; clearTimeout(this.timer); this.timer = null; }
  schedule(ms) {
    clearTimeout(this.timer);
    if (this.stopped) return;
    const [lo, hi] = GAP[this.level()] || GAP.normal;
    this.timer = setTimeout(() => { this.timer = null; this.beat(); this.schedule(); }, ms != null ? ms : lerp(lo, hi, Math.random()));
  }
  destroy() { this.stop(); this.offB(); this.offC(); this.layer.querySelectorAll(".chx").forEach((x) => x.remove()); }

  /* ---------- helpers ---------- */
  free() { return this.stage.list().filter((a) => !a.busy && !a.destroyed && !a.moving); }
  groundY() { return lerp(GROUND[0], GROUND[1], Math.random()); }
  /* x positions (%) that aren't under a panel reaching down to the ground */
  freeX(near, reach = 0.86) {
    const W = innerWidth, H = innerHeight, blocked = [];
    this.opt.avoid().forEach((r) => { if (r.bottom > H * reach && r.top < H) blocked.push([(r.left / W) * 100 - 4, (r.right / W) * 100 + 4]); });
    for (let i = 0; i < 48; i++) {
      const x = near != null && i < 24 ? clamp(near + (Math.random() - 0.5) * 24, 4, 96) : lerp(5, 95, Math.random());
      if (!blocked.some(([a, b]) => x > a && x < b)) return x;
    }
    return near != null ? near : 50;
  }
  async go(a, x, y, o = {}) {
    if (a.destroyed || (a.sign && !o.forSign)) return false;
    const ok = await this.stage.moveTo(a, { x, y }, o);
    return ok !== false && !a.destroyed && !this.stopped && (!a.sign || !!o.forSign);
  }
  wait(a, ms) { return new Promise((r) => a.later(r, ms)); }
  async run(actors, name, fn) {
    actors.forEach((a) => { a.busy = true; a.sit(false); this.last.set(a.key, name); });
    this.running++;
    try { await fn(); } catch (e) { /* an actor left mid-activity */ }
    finally {
      actors.forEach((a) => { if (!a.destroyed) { a.busy = false; a.setFlying(false); if (a.prop && !a.keepProp) a.setProp(null); a.setEmotion(this.app.director.mood(a.taskId) || "happy"); } });
      this.running--;
    }
  }
  say(a, trigger, ctx, force) {
    const t = a.taskId && this.app.tasks.find((x) => x.id === a.taskId);
    const line = this.app.director.dialogue.pick(trigger, a.role, a.key, Object.assign({ task: t && t.title, user: this.s.widgets.userName }, ctx || {}), { force });
    if (line) a.say(line);
    return line;
  }

  /* ---------- the scheduler ---------- */
  beat() {
    if (document.hidden || this.app.customizing || this.s.motion.focus || !this.s.characters.enabled) return;
    if (this.running >= (this.opt.solo ? 1 : CONCURRENT[this.level()] || 2)) return;
    const free = this.free().filter((a) => !a.sign);
    if (!free.length) return;
    const a = free[Math.floor(Math.random() * free.length)];
    const others = free.filter((b) => b !== a);
    const reduced = document.documentElement.classList.contains("tb-reduced");
    const role = a.role;
    const lively = this.level() === "lively", calm = this.level() === "calm";
    const W = (name, w) => (this.last.get(a.key) === name ? 0 : w);
    const options = this.opt.solo
      ? [["stroll", 3], ["idle", 4], ["nap", role === "sleepy" ? 3 : 1], ["juggle", 1], ["wave", 1]]
      : [
          ["stroll", 3], ["idle", 2], ["cycle", calm ? 1 : 3], ["skate", calm ? 0.5 : 2], ["fly", reduced ? 0 : (calm ? 0.5 : 2.4)],
          ["parachute", reduced || calm ? 0 : 1.2], ["kite", 1.2], ["juggle", 1.2], ["nap", role === "sleepy" ? 3 : 0.8], ["wave", 1],
          ["chat", others.length ? 2.2 : 0], ["ball", others.length ? 1.6 : 0], ["race", others.length && !calm ? (role === "competitor" ? 3 : 1) : 0],
          ["dance", others.length >= 1 && (lively || Math.random() < 0.5) ? 1.2 : 0],
          ["sprint", calm ? 0.4 : 1.6], ["spin", 1.0], ["trip", calm ? 0 : 0.9],
          ["leapfrog", others.length && !calm ? 1.1 : 0]
        ];
    const weighted = options.map(([n, w]) => [n, W(n, w)]).filter(([, w]) => w > 0);
    let r = Math.random() * weighted.reduce((s, [, w]) => s + w, 0);
    let name = weighted[0][0];
    for (const [n, w] of weighted) { r -= w; if (r <= 0) { name = n; break; } }
    const partner = others.length ? others[Math.floor(Math.random() * others.length)] : null;
    const act = this["a_" + name];
    if (act) act.call(this, a, partner);
  }

  /* ---------- activities ---------- */
  a_stroll(a) { return this.run([a], "stroll", async () => { const x = this.freeX(); if (await this.go(a, x, this.groundY())) { if (Math.random() < 0.35) a.sit(true); else a.idleAct(); a.home = { x: a.x, y: a.y }; } }); }
  a_idle(a) { return this.run([a], "idle", async () => { await a.idleAct(); if (Math.random() < 0.3) this.say(a, "idle"); }); }
  a_wave(a) { return this.run([a], "wave", async () => { a.face(Math.random() < 0.5 ? -1 : 1); await a.act("wave"); this.say(a, "hover"); await this.wait(a, 1200); }); }
  a_nap(a) {
    return this.run([a], "nap", async () => {
      const x = this.freeX(a.x);
      if (!(await this.go(a, x, this.groundY()))) return;
      a.sit(true); a.setEmotion("asleep");
      await this.wait(a, 9000 + Math.random() * 6000);
      if (a.destroyed) return;
      a.setEmotion("surprised"); a.sit(false); await a.act("stretch");
    });
  }
  ride(a, kind, speed) {
    return this.run([a], kind, async () => {
      a.setProp(kind);
      const dir = a.x < 50 ? 1 : -1;
      const y = this.groundY();
      if (kind === "bike" && Math.random() < 0.4) this.say(a, "idle", null);
      if (!(await this.go(a, dir > 0 ? 116 : -16, y, { ride: true, speed }))) return;
      await this.wait(a, 900 + Math.random() * 1800);
      if (!(await this.go(a, this.freeX(), y, { ride: true, speed }))) return;
      a.setProp(null);
      a.home = { x: a.x, y: a.y };
      await a.act("hop");
    });
  }
  a_cycle(a) { return this.ride(a, "bike", 2.6); }
  a_skate(a) { return this.ride(a, "skate", 1.9); }
  a_fly(a) {
    const how = a.charId === "bix" ? "heli" : FLY_BY_ROLE[a.role] || "balloons";
    return this.run([a], "fly", async () => {
      if (how === "heli") a.el.classList.add("is-heli"); else a.setProp(how === "umbrella" ? "umbrella" : how);
      await a.act("jump");
      a.setFlying(true);
      a.setEmotion("excited");
      const dir = a.x < 50 ? 1 : -1;
      const top = lerp(SKY[0], SKY[1], Math.random());
      if (!(await this.go(a, a.x + dir * 12, top, { fly: true, speed: 1.4 }))) return;
      if (Math.random() < 0.5) this.say(a, "idle");
      const across = dir > 0 ? lerp(70, 92, Math.random()) : lerp(8, 30, Math.random());
      if (!(await this.go(a, across, top + (Math.random() - 0.5) * 10, { fly: true, speed: how === "jetpack" || how === "heli" ? 2.6 : 1.1 }))) return;
      if (!(await this.go(a, this.freeX(across), this.groundY(), { fly: true, speed: 1.3 }))) return;
      a.setFlying(false); a.el.classList.remove("is-heli");
      a.home = { x: a.x, y: a.y };
      await a.act("hop");
    }).finally(() => a.el.classList.remove("is-heli"));
  }
  a_parachute(a) {
    return this.run([a], "parachute", async () => {
      // hop off-screen, then float down from the top somewhere else
      const exit = a.x < 50 ? -14 : 114;
      if (!(await this.go(a, exit, a.y, { run: true }))) return;
      const x = this.freeX();
      a.setFlying(true); a.setProp("parachute"); a.setEmotion("excited");
      a.x = x; a.y = -14; this.stage.place(a);
      if (!(await this.go(a, x + (Math.random() - 0.5) * 10, this.groundY(), { fly: true, speed: 0.55 }))) return;
      a.setFlying(false); a.setProp(null);
      a.home = { x: a.x, y: a.y };
      await a.act("celebrate");
    });
  }
  a_kite(a) {
    return this.run([a], "kite", async () => {
      if (!(await this.go(a, this.freeX(a.x < 50 ? 25 : 70), this.groundY()))) return;
      a.face(1); a.setProp("kite"); a.setEmotion("happy");
      await this.wait(a, 7000 + Math.random() * 4000);
    });
  }
  a_juggle(a) {
    return this.run([a], "juggle", async () => {
      a.setProp("juggle"); a.setEmotion("focused");
      await this.wait(a, 4200);
      if (a.destroyed) return;
      a.setProp(null); a.setEmotion("excited"); await a.act("pose");
    });
  }
  a_chat(a, b) {
    return this.run([a, b], "chat", async () => {
      const chat = this.app.director.dialogue.chat();
      const mid = this.freeX((a.x + b.x) / 2), y = this.groundY();
      const ok = await Promise.all([this.go(a, mid - 3.5, y), this.go(b, mid + 3.5, y)]);
      if (!ok.every(Boolean)) return;
      a.face(1); b.face(-1);
      if (!chat) { await a.act("wave"); await b.act("nod"); return; }
      a.say(chat[0]); await this.wait(a, 2300);
      if (b.destroyed) return;
      b.say(chat[1]); b.act("nod"); await this.wait(b, 2400);
    });
  }
  a_ball(a, b) {
    return this.run([a, b], "ball", async () => {
      const mid = this.freeX(50), y = this.groundY();
      const ok = await Promise.all([this.go(a, mid - 11, y), this.go(b, mid + 11, y)]);
      if (!ok.every(Boolean)) return;
      a.face(1); b.face(-1);
      const ball = h("div.chx.chx-ball");
      this.layer.appendChild(ball);
      const H = this.layer.clientHeight, W = this.layer.clientWidth;
      const pos = (act) => ({ x: (act.x / 100) * W, y: (act.y / 100) * H - this.stage.size * 0.85 });
      let from = a, to = b;
      for (let i = 0; i < 6 && !a.destroyed && !b.destroyed && !this.stopped; i++) {
        const p0 = pos(from), p1 = pos(to);
        from.act("hop");
        const anim = ball.animate([
          { transform: `translate(${p0.x}px, ${p0.y}px)` },
          { transform: `translate(${(p0.x + p1.x) / 2}px, ${p0.y - 120}px)`, offset: 0.5 },
          { transform: `translate(${p1.x}px, ${p1.y}px)` }], { duration: 900, easing: "ease-in-out" });
        await anim.finished.catch(() => {});
        [from, to] = [to, from];
      }
      ball.remove();
      if (!a.destroyed) a.act("celebrate");
    });
  }
  a_race(a, b) {
    return this.run([a, b], "race", async () => {
      const y = this.groundY(), startX = 8;
      const ok = await Promise.all([this.go(a, startX, y), this.go(b, startX + 4, Math.min(GROUND[1], y + 1.5))]);
      if (!ok.every(Boolean)) return;
      a.face(1); b.face(1);
      a.say(pick(["Race you!", "Ready… set…", "Last one there does the dishes!"]));
      await this.wait(a, 1400);
      const sa = 2 + Math.random() * 1.2, sb = 2 + Math.random() * 1.2;
      const fin = this.freeX(88);
      await Promise.all([this.go(a, fin, a.y, { run: true, speed: sa }), this.go(b, fin - 4, b.y, { run: true, speed: sb })]);
      if (a.destroyed || b.destroyed) return;
      const [win, lose] = sa >= sb ? [a, b] : [b, a];
      win.setEmotion("celebrating"); win.act("celebrate"); win.say(pick(["Winner!", "Too fast!", "Gold medal!"]));
      lose.setEmotion("annoyed"); lose.act("shake");
      await this.wait(a, 2200);
    });
  }
  a_dance(a) {
    const crew = [a].concat(this.free().filter((x) => x !== a && !x.sign).slice(0, 2));
    return this.run(crew, "dance", async () => {
      const mid = this.freeX(50), y = this.groundY();
      const ok = await Promise.all(crew.map((c, i) => this.go(c, mid + (i - (crew.length - 1) / 2) * 7, y)));
      if (!ok.every(Boolean)) return;
      crew.forEach((c) => { c.setEmotion("celebrating"); c.act("dance"); });
      if (Math.random() < 0.5) crew[0].say(pick(["Dance break!", "Everybody, move!", "This is my jam!"]));
      await this.wait(a, 2900);
    });
  }

  a_sprint(a) {
    return this.run([a], "sprint", async () => {
      const dir = a.x < 50 ? 1 : -1;
      a.setEmotion("excited");
      if (Math.random() < 0.5) a.say(pick(["Out of my way, deadlines!", "Wheee!", "Cardio!"]));
      if (!(await this.go(a, dir > 0 ? 114 : -14, this.groundY(), { run: true, speed: 4.2 }))) return;
      await this.wait(a, 600 + Math.random() * 900);
      if (!(await this.go(a, this.freeX(), this.groundY(), { run: true, speed: 3.4 }))) return;
      a.home = { x: a.x, y: a.y };
      await a.act("hop");
    });
  }
  a_spin(a) {
    return this.run([a], "spin", async () => {
      a.setEmotion("surprised");
      await a.act("spin");
      if (a.destroyed) return;
      a.setEmotion("confused");
      a.say(pick(["Whoa… the room is spinning.", "I regret nothing.", "Okay, who moved the floor?"]));
      await this.wait(a, 1500);
    });
  }
  a_trip(a) {
    return this.run([a], "trip", async () => {
      const dir = a.x < 50 ? 1 : -1;
      const mid = this.freeX(a.x + dir * 18);
      if (!(await this.go(a, mid, this.groundY(), { run: true, speed: 3.2 }))) return;
      await a.act("shake");
      if (a.destroyed) return;
      a.setEmotion("surprised");
      a.sit(true);
      await this.wait(a, 900);
      if (a.destroyed) return;
      a.setEmotion("confused");
      a.say(pick(["I'm okay! Nobody saw that.", "The floor attacked me.", "Totally meant to do that."]));
      await this.wait(a, 1400);
      if (a.destroyed) return;
      a.sit(false); a.setEmotion("happy");
      await a.act("hop");
    });
  }
  a_leapfrog(a, b) {
    return this.run([a, b], "leapfrog", async () => {
      const y = this.groundY(), x = this.freeX(50);
      const ok = await Promise.all([this.go(a, x - 10, y), this.go(b, x, y)]);
      if (!ok.every(Boolean)) return;
      a.face(1);
      b.sit(true); b.setEmotion("surprised");
      await this.wait(a, 700);
      if (a.destroyed || b.destroyed) { b.sit(false); return; }
      a.say(pick(["Leapfrog!", "Watch this!"]));
      // hop clean over the buddy: run past their spot with a jump at the crossing
      const cross = this.go(a, x + 10, y, { run: true, speed: 2.6 });
      await this.wait(a, 320);
      if (!a.destroyed) a.act("jump");
      await cross;
      if (a.destroyed || b.destroyed) { if (!b.destroyed) b.sit(false); return; }
      b.sit(false); b.setEmotion("happy"); b.act("wiggle");
      b.say(pick(["Hey!", "Do it again!", "Rude. Funny, but rude."]));
      a.face(-1); a.act("celebrate");
      await this.wait(a, 1600);
    });
  }

  /* ---------- events ---------- */
  considerSigns(cands) {
    if (!this.s.stage.billboards || this.s.motion.focus || this.signActor) return;
    const next = visibleCandidates(this.app, cands).find(({ task, u }) => this.signs.get(task.id) !== u.level);
    if (!next) return;
    const a = this.stage.get(next.task.id);
    if (!a || a.destroyed) return;
    this.signs.set(next.task.id, next.u.level);
    this.sign(a, next.task, next.u);
  }
  sign(a, task, u) {
    this.signActor = a;
    this.app.signTaskId = task.id; this.app.emit("sign", task.id);
    const wasBusy = a.busy;
    a.busy = true; a.keepProp = false;
    if (a.moving) a.moving.resolve(false);
    a.setFlying(false); a.setProp(null); a.sit(false);
    const card = h("div.tfs" + ".lvl-" + u.level, null,
      h("div.tfs__lvl", { text: u.level === "overdue" ? "Overdue!" : u.level === "imminent" ? "Due any minute!" : "Coming up" }),
      h("div.tfs__title", { text: task.title }),
      h("div.tfs__time", { dataset: { due: String(dueTs(task)) } }),
      h("div.tfs__acts", null,
        h("button.tfs__btn.ok", { type: "button", title: "Done", "aria-label": "Mark done", html: icon("check", 13), onclick: () => finish(() => this.app.actions.setDone(task.id, true)) }),
        h("button.tfs__btn", { type: "button", title: "Snooze", "aria-label": "Snooze", html: icon("snooze", 13), onclick: () => finish(() => this.app.actions.snooze(task.id)) }),
        h("button.tfs__btn", { type: "button", title: "Open", "aria-label": "Open task", html: icon("edit", 13), onclick: () => finish(() => this.app.openEditor(task.id)) }),
        h("button.tfs__btn", { type: "button", title: "Dismiss", "aria-label": "Dismiss", html: icon("x", 13), onclick: () => finish(() => dismissBillboard(this.app, task, u.level)) })));
    const paint = () => { const t = card.querySelector(".tfs__time"); if (t) t.textContent = fmtCountdown(Number(t.dataset.due) - Date.now()); };
    paint();
    const tick = setInterval(paint, 1000);
    a.showSign(card);
    let done = false;
    const finish = (fn) => {
      if (done) return; done = true;
      clearInterval(tick); clearTimeout(timeout);
      fn && fn();
      a.hideSign();
      this.signActor = null;
      this.app.signTaskId = null; this.app.emit("sign", null);
      if (!a.destroyed) { a.busy = wasBusy && false; this.stage.goHome(a); }
    };
    const timeout = setTimeout(() => finish(null), 32000);
    (async () => {
      const x = this.freeX(a.x < 50 ? 32 : 66, 0.6);
      await this.go(a, x, GROUND[0] + 0.5, { run: u.level !== "soon", forSign: true });
      if (done || a.destroyed) return;
      a.face(x < 50 ? 1 : -1);
      a.act("tap");
    })();
  }
  celebrate(e) {
    if (this.s.motion.focus || document.hidden) return;
    const burst = (x, y, n) => {
      const box = h("div.chx.chx-confetti", { style: { left: x + "px", top: y + "px" } });
      for (let i = 0; i < n; i++) box.appendChild(h("i", { style: { "--dx": (Math.random() - 0.5) * 340 + "px", "--dy": -(80 + Math.random() * 260) + "px", "--r": Math.random() * 720 + "deg", "--c": ["#ff6b57", "#ffd34e", "#4fd1c5", "#8b6cf6", "#ff8fb5", "#7fd3ff"][i % 6], "--d": (0.9 + Math.random() * 0.7) + "s" } }));
      this.layer.appendChild(box);
      setTimeout(() => box.remove(), 2000);
    };
    const W = this.layer.clientWidth, H = this.layer.clientHeight;
    if (e.group) { burst(W * 0.3, H * 0.9, 40); burst(W * 0.7, H * 0.9, 40); return; }
    const a = e.task && this.stage.get(e.task.id);
    if (a) burst((a.x / 100) * W, (a.y / 100) * H - this.stage.size, 26);
  }
}
