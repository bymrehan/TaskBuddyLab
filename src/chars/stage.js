/* Stage — the homepage area that hosts the buddies.
   Actors move in x/y (% of the stage) with depth scaling (further = smaller).
   Movement is interpolated with requestAnimationFrame only while someone is
   walking, and stops entirely when the page is hidden. */
import { Actor } from "./actor.js";
import { clamp, lerp } from "../core/util.js";

let reducedMotion = false;
export function setStageReducedMotion(v) { reducedMotion = !!v; }

export class Stage {
  constructor(el, opts = {}) {
    this.el = el;
    this.o = Object.assign({ mode: "ground", bounds: { x0: 6, x1: 94, y0: 60, y1: 94 }, depth: [0.72, 1.08], size: (b) => clamp(b.h * 0.2, 46, 104), spots: {} }, opts);
    this.actors = new Map();
    this.moving = new Set();
    this.box = { w: el.clientWidth || 800, h: el.clientHeight || 400 };
    this.raf = 0;
    this.last = 0;
    el.classList.add("tb-stage");
    this.layer = document.createElement("div");
    this.layer.className = "tb-stage__actors";
    el.appendChild(this.layer);
    this.ro = new ResizeObserver(() => this.measure());
    this.ro.observe(el);
    this.onPointer = this.onPointer.bind(this);
    this.layer.addEventListener("pointerover", (e) => { const a = this.actorAt(e.target); if (a && !a.hovered) { a.hovered = true; this.o.onHover && this.o.onHover(a, this); } });
    this.layer.addEventListener("pointerout", (e) => { const a = this.actorAt(e.target); if (a && !a.el.contains(e.relatedTarget)) { a.hovered = false; this.o.onLeave && this.o.onLeave(a, this); } });
    this.layer.addEventListener("click", (e) => { const a = this.actorAt(e.target); if (a && e.target.closest(".tfa__hit")) { e.stopPropagation(); this.o.onClick && this.o.onClick(a, this, e); } });
    this.measure();
  }
  actorAt(t) { const el = t && t.closest && t.closest(".tfa"); return el ? this.actors.get(el.dataset.key) : null; }
  measure() {
    const r = this.el.getBoundingClientRect();
    this.box = { w: r.width || this.box.w, h: r.height || this.box.h };
    this.size = this.o.size(this.box);
    this.actors.forEach((a) => { a.el.style.setProperty("--size", Math.round(this.size * (a.scale || 1)) + "px"); this.place(a); });
  }
  /* stage coordinates → pixels on the actor's CSS vars */
  place(a) {
    const { w, h } = this.box;
    const b = this.o.bounds;
    const t = clamp((a.y - b.y0) / Math.max(1, b.y1 - b.y0), 0, 1);
    a.el.style.setProperty("--ax", ((a.x / 100) * w).toFixed(1) + "px");
    a.el.style.setProperty("--ay", ((a.y / 100) * h).toFixed(1) + "px");
    a.el.style.setProperty("--depth", a.flying ? "0.92" : lerp(this.o.depth[0], this.o.depth[1], t).toFixed(3));
    a.el.style.zIndex = a.flying ? 600 : 10 + Math.round(a.y * 4);
  }

  /* ---------- actors ---------- */
  add(item) {
    const a = new Actor(Object.assign({}, item));
    a.scale = item.scale || 1;
    a.el.style.setProperty("--size", Math.round(this.size * a.scale) + "px");
    if (item.home) { a.x = item.home.x; a.y = item.home.y; }
    this.actors.set(a.key, a);
    this.layer.appendChild(a.el);
    this.place(a);
    a.face(Math.random() < 0.5 ? -1 : 1);
    return a;
  }
  update(a, item) {
    a.taskId = item.taskId; a.role = item.role; a.name = item.name; a.home = item.home || a.home;
    if (item.label != null) a.setLabel(item.label);
  }
  remove(key, animate) {
    const a = this.actors.get(key);
    if (!a) return;
    this.actors.delete(key);
    this.moving.delete(a);
    if (animate && !reducedMotion && !document.hidden) {
      a.act("wave");
      setTimeout(() => { a.el.classList.add("is-leaving"); setTimeout(() => a.destroy(), 520); }, 650);
    } else a.destroy();
  }
  get(key) { return this.actors.get(key); }
  list() { return [...this.actors.values()]; }

  /* ---------- movement ---------- */
  moveTo(a, pos, opt = {}) {
    if (!a || a.destroyed) return Promise.resolve();
    if (a.moving) a.moving.resolve(false);
    a.sit(false);
    return new Promise((resolve) => {
      const x = clamp(pos.x, -25, 125), y = clamp(pos.y, -40, 100);
      if (Math.hypot(x - a.x, y - a.y) < 0.3) { resolve(true); return; }
      a.moving = { kind: "ground", tx: x, ty: y, run: !!opt.run, speed: opt.speed || 1, resolve: (v) => { a.moving = null; a.el.classList.remove("is-walking", "is-running", "is-riding"); resolve(v); } };
      if (Math.abs(x - a.x) > 0.5) a.face(x < a.x ? -1 : 1);
      if (reducedMotion || document.hidden) { this.finishMove(a); return; }
      if (opt.ride) a.el.classList.add("is-riding");
      else if (!opt.fly) { a.el.classList.add(opt.run ? "is-running" : "is-walking"); if (opt.run) a.el.classList.add("is-walking"); }
      this.moving.add(a);
      this.kick();
    });
  }
  finishMove(a) {
    const m = a.moving;
    if (!m) return;
    a.x = m.tx; a.y = m.ty;
    this.place(a);
    this.moving.delete(a);
    m.resolve(true);
  }
  /* Frame loop: requestAnimationFrame with a timer fallback, so movement never
     stalls if frames are throttled (background-ish iframes, busy pages). */
  kick() {
    if (this.ticking || !this.moving.size) return;
    this.ticking = true;
    this.last = performance.now();
    const schedule = () => {
      let done = false;
      const run = () => { if (done) return; done = true; cancelAnimationFrame(this.raf); clearTimeout(this.tm); step(performance.now()); };
      this.raf = requestAnimationFrame(run);
      this.tm = setTimeout(run, 50);
    };
    const step = (now) => {
      if (document.hidden) { [...this.moving].forEach((a) => this.finishMove(a)); this.ticking = false; return; }
      const dt = clamp((now - this.last) / 1000, 0, 0.05);
      this.last = now;
      for (const a of [...this.moving]) {
        const m = a.moving;
        if (!m || a.destroyed) { this.moving.delete(a); continue; }
        const speed = 72 * (a.traits.speed || 1) * (m.run ? 1.9 : 1) * (m.speed || 1);   // px / second
        const dxp = ((m.tx - a.x) / 100) * this.box.w, dyp = ((m.ty - a.y) / 100) * this.box.h;
        const dist = Math.hypot(dxp, dyp);
        const depthSlow = a.flying ? 1 : this.o.depth ? lerp(0.75, 1, clamp((a.y - this.o.bounds.y0) / Math.max(1, this.o.bounds.y1 - this.o.bounds.y0), 0, 1)) : 1;
        const stepPx = speed * depthSlow * dt;
        if (dist <= stepPx) this.finishMove(a);
        else { a.x += (dxp / dist) * stepPx / this.box.w * 100; a.y += (dyp / dist) * stepPx / this.box.h * 100; this.place(a); }
      }
      if (this.moving.size && !this.destroyed) schedule(); else this.ticking = false;
    };
    schedule();
  }
  randomPoint(zone) {
    const b = zone || this.o.bounds;
    return { x: lerp(b.x0, b.x1, Math.random()), y: lerp(b.y0, b.y1, Math.random()) };
  }
  spot(name) {
    const s = this.o.spots[name];
    if (!s) return null;
    return { x: s.x + (Math.random() * (s.jx || 4) - (s.jx || 4) / 2), y: s.y + (Math.random() * (s.jy || 2) - (s.jy || 2) / 2) };
  }
  goHome(a, opt) { return a.home ? this.moveTo(a, a.home, opt) : Promise.resolve(); }

  /* Pupils follow the pointer (only actors near it react, cheap per frame). */
  onPointer(cx, cy) {
    for (const a of this.actors.values()) {
      const r = a.el.getBoundingClientRect();
      if (!r.width) continue;
      const ex = r.left + r.width / 2, ey = r.top + r.height * 0.5;
      const dx = cx - ex, dy = cy - ey, dist = Math.hypot(dx, dy);
      if (dist > 520) { a.look(0, 0); continue; }
      const k = Math.min(1, dist / 160);
      a.look((dx / (dist || 1)) * 2.3 * k * (a.facing || 1), (dy / (dist || 1)) * 1.9 * k);
    }
  }
  resetLook() { this.actors.forEach((a) => a.look(0, 0)); }
  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    clearTimeout(this.tm);
    this.ro.disconnect();
    this.actors.forEach((a) => a.destroy());
    this.actors.clear();
    this.moving.clear();
    this.layer.remove();
  }
}
