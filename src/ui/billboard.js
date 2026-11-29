/* Billboards & nudges — characters communicating deadlines visually.
   • billboard(app, host): a sign in the scene showing the most urgent task with a
     live countdown and Open / Complete / Snooze / Reschedule actions. Paged when
     several tasks qualify. Dismissing hides it until the task's urgency level
     changes (soon → imminent → overdue), so it never nags repeatedly.
   • nudges(app): a corner stack for templates without a scene, and for character
     lines whose character isn't currently on stage.
   • characterCard(app, task, anchor): opened by clicking a character. */
import { h, clear } from "./dom.js";
import { icon } from "./icons.js";
import { popover } from "./overlay.js";
import { rescheduleMenu, avatarEl } from "./tasklist.js";
import { fmtCountdown, fmtDue, dueTs } from "../core/util.js";
import * as Store from "../core/store.js";
import { ROLES } from "../chars/cast.js";

const LEVEL_TEXT = { soon: "Coming up", imminent: "Due any minute", overdue: "Overdue" };

function dismissedMap(app) { return (app.ui && app.ui.bbDismiss) || {}; }
export function dismissBillboard(app, task, level) {
  const m = Object.assign({}, dismissedMap(app));
  m[task.id] = level;
  Object.keys(m).forEach((id) => { if (!app.tasks.some((t) => t.id === id && !t.done)) delete m[id]; });
  app.ui = Object.assign({}, app.ui, { bbDismiss: m });
  Store.patchUi({ bbDismiss: m });
}
export function visibleCandidates(app, list) {
  const d = dismissedMap(app);
  return (list || []).filter(({ task, u }) => d[task.id] !== u.level);
}

export function billboard(app, opt = {}) {
  const el = h("section.bb" + (opt.cls ? "." + opt.cls : ""), { "aria-live": "polite", "aria-label": "Deadline billboard", hidden: true });
  let list = [], idx = 0, tick = null;
  const render = () => {
    clear(el);
    if (!app.settings.stage.billboards || app.settings.motion.focus || !list.length) { el.hidden = true; stopTick(); return; }
    idx = Math.min(idx, list.length - 1);
    const { task, u } = list[idx];
    el.hidden = false;
    el.className = "bb" + (opt.cls ? " " + opt.cls : "") + " lvl-" + u.level;
    const head = h("div.bb__head", null, h("span.bb__lvl", { text: LEVEL_TEXT[u.level] || "Heads up" }));
    if (list.length > 1) head.appendChild(h("span.bb__pager", null,
      h("button.bb__pg", { type: "button", "aria-label": "Previous", html: icon("chevLeft", 14), onclick: () => { idx = (idx - 1 + list.length) % list.length; render(); } }),
      h("span", { text: idx + 1 + "/" + list.length }),
      h("button.bb__pg", { type: "button", "aria-label": "Next", html: icon("chevRight", 14), onclick: () => { idx = (idx + 1) % list.length; render(); } })));
    head.appendChild(h("button.bb__x", { type: "button", "aria-label": "Dismiss", title: "Dismiss until it gets more urgent", html: icon("x", 14), onclick: () => { dismissBillboard(app, task, u.level); list = visibleCandidates(app, list); render(); } }));
    el.appendChild(head);
    const body = h("div.bb__body");
    if (app.settings.characters.enabled) body.appendChild(avatarEl(app, task, 34));
    body.appendChild(h("div.bb__txt", null, h("div.bb__title", { text: task.title }), h("div.bb__time", { dataset: { due: String(dueTs(task)) } })));
    el.appendChild(body);
    el.appendChild(h("div.bb__acts", null,
      h("button.bb__btn.primary", { type: "button", html: icon("check", 14) + "<span>Done</span>", onclick: () => app.actions.setDone(task.id, true) }),
      h("button.bb__btn", { type: "button", html: icon("snooze", 14) + "<span>Snooze</span>", onclick: () => app.actions.snooze(task.id) }),
      h("button.bb__btn", { type: "button", html: icon("calendar", 14) + "<span>Move</span>", onclick: (e) => rescheduleMenu(app, task, e.currentTarget) }),
      h("button.bb__btn", { type: "button", html: icon("edit", 14) + "<span>Open</span>", onclick: () => app.openEditor(task.id) })));
    paintTime();
    startTick();
  };
  const paintTime = () => {
    const t = el.querySelector(".bb__time");
    if (!t) return;
    const ms = Number(t.dataset.due) - Date.now();
    t.textContent = fmtCountdown(ms) + " · " + fmtDue(list[idx].task);
  };
  const startTick = () => { if (!tick) tick = setInterval(() => { if (!document.hidden) paintTime(); }, 1000); };
  const stopTick = () => { clearInterval(tick); tick = null; };
  const off = app.director.on("billboards", (cands) => {
    const prevId = list[idx] && list[idx].task.id;
    list = visibleCandidates(app, cands);
    const keep = list.findIndex((x) => x.task.id === prevId);
    idx = keep >= 0 ? keep : 0;
    render();
  });
  const off2 = app.on("change", (ch) => { if (ch.settings) render(); });
  return { el, destroy() { off(); off2(); stopTick(); } };
}

/* ---------- nudges (corner stack) ---------- */
export function nudges(app, opt = {}) {
  const el = h("div.nudges" + (opt.cls ? "." + opt.cls : ""), { "aria-live": "polite" });
  const show = (n) => {
    if (app.settings.motion.focus) return;
    const card = h("div.nudge" + (n.tone ? ".tone-" + n.tone : ""));
    if (n.task && app.settings.characters.enabled) card.appendChild(avatarEl(app, n.task, 32));
    const txt = h("div.nudge__txt");
    if (n.identity) txt.appendChild(h("b.nudge__who", { text: n.identity.name }));
    txt.appendChild(h("span.nudge__line", { text: n.line }));
    card.appendChild(txt);
    if (n.actions) { const a = h("div.nudge__acts"); n.actions.forEach((b) => a.appendChild(h("button.bb__btn" + (b.primary ? ".primary" : ""), { type: "button", text: b.label, onclick: () => { b.run(); close(); } }))); txt.appendChild(a); }
    card.appendChild(h("button.nudge__x", { type: "button", "aria-label": "Dismiss", html: icon("x", 13), onclick: () => close() }));
    el.appendChild(card);
    while (el.children.length > 3) el.firstChild.remove();
    requestAnimationFrame(() => card.classList.add("show"));
    const t = setTimeout(close, n.ms || 6500);
    function close() { clearTimeout(t); card.classList.remove("show"); setTimeout(() => card.remove(), 300); }
  };
  const off = app.director.on("say", (s) => { if (s && s.line) show(s); });
  // In templates without a scene billboard, deadline billboards become nudges with actions.
  let shownFor = new Map();
  const off2 = opt.billboards ? app.director.on("billboards", (cands) => {
    if (!app.settings.stage.billboards) return;
    visibleCandidates(app, cands).slice(0, 2).forEach(({ task, u }) => {
      if (shownFor.get(task.id) === u.level) return;
      shownFor.set(task.id, u.level);
      const id = app.director.identity(task);
      show({ task, identity: id, tone: "alert", ms: 12000, line: (LEVEL_TEXT[u.level] || "Heads up") + ": “" + task.title + "” — " + fmtCountdown(dueTs(task) - Date.now()),
        actions: [{ label: "Done", primary: true, run: () => app.actions.setDone(task.id, true) }, { label: "Snooze", run: () => app.actions.snooze(task.id) }, { label: "Dismiss", run: () => dismissBillboard(app, task, u.level) }] });
    });
  }) : () => {};
  return { el, show, destroy() { off(); off2(); } };
}

/* ---------- character card (click a character) ---------- */
const MOOD_LABEL = { neutral: "Calm", happy: "Happy", excited: "Excited", celebrating: "Celebrating!", focused: "Focused", worried: "Worried",
  annoyed: "A little annoyed", disappointed: "Disappointed", sleepy: "Sleepy", asleep: "Napping", confused: "Puzzled", surprised: "Surprised" };
export function characterCard(app, task, anchor) {
  const id = app.director.identity(task);
  const box = h("div.ccard");
  const top = h("div.ccard__top", null, avatarEl(app, task, 56),
    h("div.ccard__who", null, h("b", { text: id.name }), h("span", { text: (ROLES[id.role] || ROLES.motivator).name + " · " + (MOOD_LABEL[app.director.mood(task.id)] || "Calm") })));
  box.appendChild(top);
  box.appendChild(h("div.ccard__task", null, h("span.ccard__lbl", { text: "Looking after" }), h("div.ccard__title", { text: task.title }),
    h("div.ccard__due", { text: task.done ? "Completed" : task.dueDate ? fmtDue(task) : "No deadline" })));
  const acts = h("div.ccard__acts");
  if (!task.done) acts.appendChild(h("button.bb__btn.primary", { type: "button", html: icon("check", 14) + "<span>Complete</span>", onclick: () => { pop.close(); app.actions.setDone(task.id, true); } }));
  else acts.appendChild(h("button.bb__btn", { type: "button", html: icon("refresh", 14) + "<span>Reopen</span>", onclick: () => { pop.close(); app.actions.setDone(task.id, false); } }));
  if (!task.done && task.dueDate) acts.appendChild(h("button.bb__btn", { type: "button", html: icon("snooze", 14) + "<span>Snooze</span>", onclick: () => { pop.close(); app.actions.snooze(task.id); } }));
  acts.appendChild(h("button.bb__btn", { type: "button", html: icon("edit", 14) + "<span>Open</span>", onclick: () => { pop.close(); app.openEditor(task.id); } }));
  acts.appendChild(h("button.bb__btn", { type: "button", html: icon("users", 14) + "<span>Swap</span>", title: "Choose another character", onclick: () => { pop.close(); app.openEditor(task.id, { focus: "character" }); } }));
  box.appendChild(acts);
  const pop = popover(anchor, box, { align: "center", cls: "ccard-pop" });
  return pop;
}
