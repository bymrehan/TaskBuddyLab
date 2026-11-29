/* Actor — one animated character on a stage (DOM + behaviour primitives).
   Position/movement is driven by its Stage; this class owns appearance:
   expression, one-shot actions, speech bubbles, talking mouth, look-at. */
import { characterSVG, applyExpression } from "./svg.js";
import { castOf } from "./cast.js";
import { clamp } from "../core/util.js";
import { propSVG } from "./props.js";

const ACT_MS = { wave: 1100, jump: 760, hop: 860, celebrate: 1520, dance: 2780, shake: 740, nod: 1000, wiggle: 720, stretch: 1420, spin: 950,
  pose: 1620, scan: 1820, sway: 2420, tap: 1820, slump: 1620, bow: 1250, cheer: 2100 };
const IDLE_ACT = { hop: "hop", wiggle: "wiggle", nod: "nod", doze: "slump", stretch: "stretch", pose: "pose", scan: "scan", sway: "sway", dance: "dance", float: "sway", flicker: "wiggle" };

export class Actor {
  constructor(o) {
    this.key = o.key;
    this.taskId = o.taskId || null;
    this.charId = o.charId;
    this.variant = o.variant || 0;
    this.role = o.role;
    this.name = o.name;
    this.cast = castOf(o.charId);
    this.traits = this.cast.traits;
    this.x = o.x || 50; this.y = o.y || 80; this.angle = o.angle || 0;
    this.home = o.home || null;
    this.moving = null;
    this.timers = new Set();
    const el = this.el = document.createElement("div");
    el.className = "tfa is-entering";
    el.dataset.key = this.key;
    if (this.taskId) el.dataset.task = this.taskId;
    el.style.setProperty("--size", (o.size || 84) + "px");
    el.style.setProperty("--spd", this.traits.speed);
    el.style.setProperty("--bnc", this.traits.bounce);
    el.innerHTML = `<div class="tfa__flip"><div class="tfa__pb"></div>${characterSVG({ id: this.charId, variant: this.variant })}<div class="tfa__pf"></div></div>
      <div class="tfa__hit" role="button" tabindex="-1"></div><div class="tfa__tag"></div><div class="tfa__flag" hidden></div><div class="tfb" aria-live="polite"></div>`;
    this.svg = el.querySelector(".tfc");
    this.bubble = el.querySelector(".tfb");
    this.tag = el.querySelector(".tfa__tag");
    this.flag = el.querySelector(".tfa__flag");
    this.hit = el.querySelector(".tfa__hit");
    this.pb = el.querySelector(".tfa__pb"); this.pf = el.querySelector(".tfa__pf");
    this.hit.setAttribute("aria-label", this.name);
    const r = Math.random();
    this.svg.style.setProperty("--blink", (4.2 + r * 2.6).toFixed(2) + "s");
    this.svg.style.setProperty("--blinkd", (-r * 5).toFixed(2) + "s");
    this.svg.style.setProperty("--breath", (3 + r * 1.2).toFixed(2) + "s");
    this.emotion = null;
    this.setEmotion(o.emotion || "neutral");
    this.later(() => el.classList.remove("is-entering"), 520);
  }
  later(fn, ms) { const t = setTimeout(() => { this.timers.delete(t); fn(); }, ms); this.timers.add(t); return t; }

  setLabel(html) { this.tag.innerHTML = html; }
  setFlag(kind) {
    if (!kind) { this.flag.hidden = true; return; }
    this.flag.hidden = false;
    this.flag.className = "tfa__flag" + (kind === "soon" ? " soon" : "");
    this.flag.innerHTML = kind === "overdue" ? "!" : '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5"/></svg>';
  }
  setEmotion(e) {
    if (e === this.emotion) return;
    this.emotion = e;
    applyExpression(this.svg, e);
  }
  face(dir) { this.el.classList.toggle("face-left", dir < 0); this.facing = dir < 0 ? -1 : 1; }

  act(name) {
    if (!ACT_MS[name] || this.destroyed) return Promise.resolve();
    [...this.el.classList].forEach((c) => { if (c.startsWith("act-")) this.el.classList.remove(c); });
    void this.el.offsetWidth;   // restart the animation if repeated
    this.el.classList.add("act-" + name);
    return new Promise((res) => this.later(() => { this.el.classList.remove("act-" + name); res(); }, ACT_MS[name]));
  }
  idleAct() { return this.act(IDLE_ACT[this.traits.idle] || "sway"); }
  sit(on) { this.el.classList.toggle("is-sitting", !!on); this.sitting = !!on; }
  /* Props: bike, skate, balloon(s), jetpack, umbrella, parachute, kite, juggle — or null. */
  setProp(kind) {
    if (this.prop) this.el.classList.remove("prop-" + this.prop);
    this.prop = kind || null;
    this.pb.innerHTML = kind ? propSVG(kind, "back") : "";
    this.pf.innerHTML = kind ? propSVG(kind, "front") : "";
    if (kind) this.el.classList.add("prop-" + kind);
  }
  setFlying(on) { this.flying = !!on; this.el.classList.toggle("is-flying", !!on); }
  /* A sign the character holds up (task billboard). content: an element. */
  showSign(content) {
    this.hideSign();
    this.sign = document.createElement("div");
    this.sign.className = "tfa__sign";
    this.sign.appendChild(content);
    this.el.appendChild(this.sign);
    this.el.classList.add("has-sign");
    requestAnimationFrame(() => this.sign && this.sign.classList.add("show"));
    this.liftBubble();
  }
  hideSign() { if (this.sign) { this.sign.remove(); this.sign = null; } this.el.classList.remove("has-sign"); this.liftBubble(); }
  /* The speech bubble and the sign normally share the space above the
     character, so the sign hides the words. When a sign is up, stack the
     bubble above the sign — both stay fully readable. */
  liftBubble() {
    if (!this.bubble) return;
    if (this.sign) {
      const sh = this.sign.offsetHeight || 120;
      this.bubble.style.bottom = "calc(100% + " + (sh + 22) + "px)";
      this.bubble.style.zIndex = "6";
    } else {
      this.bubble.style.bottom = "";
      this.bubble.style.zIndex = "";
    }
  }

  say(text, opt = {}) {
    if (!text || this.destroyed) return;
    const b = this.bubble;
    b.className = "tfb" + (opt.tone ? " tone-" + opt.tone : "");
    b.textContent = text;
    void b.offsetWidth;
    b.classList.add("show");
    this.liftBubble();
    const ms = opt.ms || clamp(1800 + text.length * 55, 2600, 7500);
    clearTimeout(this.sayT);
    this.sayT = this.later(() => b.classList.remove("show"), ms);
    this.talk(Math.min(ms - 400, 400 + text.length * 50));
  }
  hush() { clearTimeout(this.sayT); this.bubble.classList.remove("show"); this.stopTalk(); }
  talk(ms) {
    this.stopTalk();
    const d = this.svg.dataset;
    let open = false;
    this.el.classList.add("is-talking");
    this.talkI = setInterval(() => { open = !open; d.mouth = open ? (Math.random() < 0.5 ? "open" : "grin") : (d.baseMouth || "smile"); }, 150);
    this.talkT = setTimeout(() => this.stopTalk(), ms);
  }
  stopTalk() {
    clearInterval(this.talkI); clearTimeout(this.talkT);
    this.el.classList.remove("is-talking");
    if (this.svg) this.svg.dataset.mouth = this.svg.dataset.baseMouth || "smile";
  }
  look(px, py) {
    this.svg.style.setProperty("--px", px.toFixed(2));
    this.svg.style.setProperty("--py", py.toFixed(2));
  }
  destroy() {
    this.destroyed = true;
    this.stopTalk();
    this.timers.forEach(clearTimeout); this.timers.clear();
    clearTimeout(this.sayT);
    this.el.remove();
  }
}
