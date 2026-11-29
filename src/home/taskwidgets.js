/* Task widgets on the homepage: tasks panel, pinned sticky notes, reminder pop-ups. */
import { h, clear } from "../ui/dom.js";
import { icon } from "../ui/icons.js";
import * as Store from "../core/store.js";
import { taskList, avatarEl, taskMenu, rescheduleMenu } from "../ui/tasklist.js";
import { quickAdd, viewTabs } from "../ui/widgets.js";
import { sortTasks } from "../app/app.js";
import { colorOf, priorityOf, COLORS, effectiveColors } from "../core/schema.js";
import { urgencyOf } from "../core/reminders.js";
import { fmtDue, fmtCountdown, dueTs, hash, clamp, inkFor } from "../core/util.js";
import { plainOf } from "../ui/richtext.js";
import { applyExpression } from "../chars/svg.js";
import { dismissBillboard, visibleCandidates } from "../ui/billboard.js";

/* ---------- tasks panel ---------- */
export function tasksPanel(app, opt = {}) {
  const el = h("section.htk", { "aria-label": "Tasks" });
  const parts = [];
  const list = taskList(app, { variant: "rows", view: "active", avatarSize: 24, showNotes: false, label: "Tasks", empty: { title: "All clear", text: "Add a task and a buddy will keep an eye on it." } });
  const tabs = viewTabs((v) => list.setView(v), ["active", "today", "pinned", "done"], "active", app);
  const qa = quickAdd(app, { cls: "htk__qa", placeholder: "Add a task…" });
  parts.push(list, tabs, qa);
  const collapse = h("button.tb-iconbtn.sm.htk__col", { type: "button", title: "Collapse", "aria-label": "Collapse tasks panel", html: icon("chevUp", 16) });
  const head = h("div.htk__head", null, h("h2.htk__title", { text: "Tasks" }), h("span.htk__count"), h("span.tb-spacer"),
    h("button.tb-iconbtn.sm", { type: "button", title: "All tasks", "aria-label": "Open all tasks", html: icon("maximize", 15), onclick: () => app.openManager() }), collapse);
  const body = h("div.htk__body", null, qa.el, tabs.el, h("div.htk__scroll", null, list.el));
  el.append(head, body);
  const paint = () => {
    const collapsed = !!(app.ui && app.ui.tasksCollapsed);
    el.classList.toggle("is-collapsed", collapsed);
    collapse.innerHTML = icon(collapsed ? "chevDown" : "chevUp", 16);
    collapse.title = collapsed ? "Expand" : "Collapse";
    const n = app.tasks.filter((t) => !t.done).length;
    head.querySelector(".htk__count").textContent = n ? String(n) : "";
  };
  collapse.addEventListener("click", () => { const v = !(app.ui && app.ui.tasksCollapsed); app.ui = Object.assign({}, app.ui, { tasksCollapsed: v }); Store.patchUi({ tasksCollapsed: v }); paint(); });
  paint();
  const off = app.on("change", paint);
  return { el, destroy() { off(); parts.forEach((p) => p.destroy && p.destroy()); } };
}

/* ---------- individual task cards (Creative mode: one card per task, no list panel) ---------- */
export function taskCards(app, opt = {}) {
  const el = h("section.htc", { "aria-label": "Tasks" });
  const list = taskList(app, { variant: "cards", view: "active", sort: "smart", avatarSize: 26, showNotes: false, label: "Tasks", empty: { title: "All clear", text: "Add a task and a buddy will keep an eye on it." } });
  const qa = quickAdd(app, { cls: "htc__qa", placeholder: "Add a task…" });
  const collapse = h("button.tb-iconbtn.sm.htc__col", { type: "button", title: "Collapse", "aria-label": "Collapse tasks", html: icon("chevUp", 16) });
  const head = h("div.htc__head", null, h("h2.htc__title", { text: "Tasks" }), h("span.htc__count"), h("span.tb-spacer"),
    h("button.tb-iconbtn.sm", { type: "button", title: "All tasks", "aria-label": "Open all tasks", html: icon("maximize", 15), onclick: () => app.openManager() }), collapse);
  const body = h("div.htc__body", null, qa.el, h("div.htc__scroll", null, list.el));
  el.append(head, body);
  const paint = () => {
    const collapsed = !!(app.ui && app.ui.tasksCollapsed);
    el.classList.toggle("is-collapsed", collapsed);
    collapse.innerHTML = icon(collapsed ? "chevDown" : "chevUp", 16);
    collapse.title = collapsed ? "Expand" : "Collapse";
    const n = app.tasks.filter((t) => !t.done).length;
    head.querySelector(".htc__count").textContent = n ? String(n) : "";
  };
  collapse.addEventListener("click", () => { const v = !(app.ui && app.ui.tasksCollapsed); app.ui = Object.assign({}, app.ui, { tasksCollapsed: v }); Store.patchUi({ tasksCollapsed: v }); paint(); });
  paint();
  const off = app.on("change", paint);
  return { el, destroy() { off(); list.destroy(); qa.destroy && qa.destroy(); } };
}

/* Shared priority badge — URGENT / HIGH / NORMAL / LOW. Always matches the saved priority. */
export function priorityBadge(t) {
  const pr = priorityOf(t.priority);
  return h("span.tb-pri.pri-" + pr.id, { title: "Priority: " + pr.name, style: { "--pc": pr.color } }, pr.name.toUpperCase());
}

/* ---------- floating task cards (Creative mode) ----------
   Every active task is its own card, freely draggable anywhere on screen.
   Position is saved per task and restored on reopen. Complete / edit /
   delete from the card. */
const CARD_SLOTS = [[2, 13], [78, 13], [2, 37], [78, 37], [2, 61], [78, 61], [21, 62], [40, 62], [59, 62]];
export function floatCards(app) {
  const el = h("div.hfc", { "aria-label": "Tasks" });
  const key = app.layoutKey;
  const items = () => (app.layoutFor(key).items) || {};
  const posOf = (id, i) => {
    const s = items()["card-" + id];
    if (s && Number.isFinite(Number(s.x)) && Number.isFinite(Number(s.y))) return { x: s.x, y: s.y };
    // default spots (cards the user hasn't dragged): left & right columns first,
    // then a row under the search bar — never on top of the centered clock/search band
    const slot = CARD_SLOTS[i % CARD_SLOTS.length], lap = Math.floor(i / CARD_SLOTS.length);
    return { x: slot[0] + lap * 2 + (hash(id) % 3), y: slot[1] + lap * 3 + (hash(id + "y") % 3) };
  };

  let effMap = new Map();
  function card(t, i) {
    const c = colorOf(t.color === "none" ? (effMap.get(t.id) || "yellow") : t.color);
    const u = urgencyOf(t, Date.now(), app.settings.stage.billboardLead);
    const p = posOf(t.id, i);
    const card = h("article.hfc__card.hcs-" + ((app.settings.appearance && app.settings.appearance.cardStyle) || "glass") + ".u-" + u.level, {
      tabindex: "0", dataset: { id: t.id }, "aria-label": t.title,
      style: { left: p.x + "%", top: p.y + "%", "--bg": c.bg, "--edge": c.edge, "--cink": inkFor(c.bg) }
    });
    card.append(
      h("div.hfc__head", null,
        h("span.hfc__grip", { html: icon("grip", 13), title: "Drag to move" }),
        u.level === "overdue" ? h("span.hfc__od", { text: "Overdue" }) : (t.dueDate ? h("span.hfc__due", { text: fmtDue(t) }) : h("span")),
        h("span.tb-spacer"),
        h("button.tb-iconbtn.xs", { type: "button", title: "Edit", "aria-label": "Edit task", html: icon("edit", 13), onclick: () => app.openEditor(t.id) }),
        h("button.tb-iconbtn.xs.hfc__del", { type: "button", title: "Delete", "aria-label": "Delete task", html: icon("trash", 13) })),
      h("div.hfc__body", null,
        h("button.hfc__check", { type: "button", "aria-label": "Complete task", title: "Mark complete", html: icon("check", 13) }),
        h("div.hfc__main", null,
          h("div.hfc__title", { text: t.title }),
          h("div.hfc__tags", null, priorityBadge(t)),
          t.dueDate ? h("div.hfc__meta", { html: icon(u.level === "overdue" ? "flag" : "clock", 11) }, (u.level === "overdue" ? "Overdue · " : "") + fmtDue(t)) : null)));
    // drag by header only — buttons never start a drag
    const head = card.querySelector(".hfc__head");
    head.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || e.target.closest("button") || app.customizing) return;
      e.preventDefault();
      const wr = el.getBoundingClientRect();
      const r = card.getBoundingClientRect();
      const ox = e.clientX - r.left, oy = e.clientY - r.top;
      card.classList.add("dragging");
      const mv = (ev) => {
        card.style.left = clamp(((ev.clientX - ox - wr.left) / wr.width) * 100, -14, 88) + "%";
        card.style.top = clamp(((ev.clientY - oy - wr.top) / wr.height) * 100, 0, 90) + "%";
      };
      const up = () => {
        document.removeEventListener("pointermove", mv); document.removeEventListener("pointerup", up);
        card.classList.remove("dragging");
        Store.setLayoutItem(key, "items", "card-" + t.id, {
          x: +clamp(parseFloat(card.style.left), -14, 88).toFixed(2),
          y: +clamp(parseFloat(card.style.top), 0, 90).toFixed(2)
        });
      };
      document.addEventListener("pointermove", mv); document.addEventListener("pointerup", up);
    });
    card.querySelector(".hfc__check").addEventListener("click", () => { card.classList.add("done"); setTimeout(() => app.actions.setDone(t.id, true), 300); });
    card.querySelector(".hfc__del").addEventListener("click", () => app.actions.remove(t.id));
    card.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target === card) app.openEditor(t.id); });
    return card;
  }

  function colorMenu(anchor, t) {
    document.querySelector(".hfc__pal")?.remove();
    const pal = h("div.hfc__pal", { role: "menu", "aria-label": "Card colour" });
    COLORS.filter((c) => c.id !== "none").forEach((c) => {
      pal.appendChild(h("button.hfc__sw", { type: "button", title: c.name, "aria-label": c.name, style: { background: c.bg, borderColor: c.edge }, onclick: async () => { await app.actions.update(t.id, { color: c.id }); pal.remove(); } }));
    });
    // custom color
    const custom = h("label.hfc__sw.hfc__custom", { title: "Custom colour", "aria-label": "Custom colour" },
      h("input", { type: "color", value: "#3d7bff", "aria-label": "Pick a custom colour" }),
      h("span", { html: "+" }));
    custom.querySelector("input").addEventListener("input", async (e) => {
      await app.actions.update(t.id, { color: e.target.value });
    });
    custom.querySelector("input").addEventListener("change", () => pal.remove());
    pal.appendChild(custom);
    anchor.appendChild(pal);
    const away = (e) => { if (!pal.contains(e.target)) { pal.remove(); document.removeEventListener("pointerdown", away); } };
    setTimeout(() => document.addEventListener("pointerdown", away), 0);
  }

  function render() {
    clear(el);
    const list = sortTasks(app.tasks.filter((t) => !t.done), "smart");
    effMap = effectiveColors(list);
    list.forEach((t, i) => el.appendChild(card(t, i)));
  }
  render();
  const off = app.on("change", (ch) => { if (ch.tasks || ch.layouts) render(); });
  return { el, destroy() { off(); } };
}
/* ---------- pinned sticky notes ---------- */
export function notesBoard(app, opt = {}) {
  const free = opt.free !== false;
  const el = h("section.hnb" + (free ? ".is-free" : ""), { "aria-label": "Pinned notes" });
  const head = h("div.hnb__head", null, h("span.hnb__title", { html: icon("pin", 14) + "<span>Pinned</span>" }), h("span.tb-spacer"),
    h("button.tb-iconbtn.sm", { type: "button", title: "New pinned note", "aria-label": "New pinned note", html: icon("plus", 15), onclick: () => app.openEditor(null, { draft: { title: "", pinned: true } }) }));
  const area = h("div.hnb__area");
  el.append(head, area);
  let local = {};
  const items = () => (app.layoutFor(app.layoutKey).items || {});
  function render() {
    clear(area);
    const pinned = sortTasks(app.tasks.filter((t) => t.pinned && !t.done), "manual").slice(0, 12);
    el.classList.toggle("is-empty", !pinned.length);
    if (!pinned.length) { area.appendChild(h("div.hnb__empty", { text: "Pin a task to keep it on your homepage." })); return; }
    const saved = items();
    const effMap = effectiveColors(pinned);
    pinned.forEach((t, i) => {
      const c = colorOf(t.color === "none" ? (effMap.get(t.id) || "yellow") : t.color);
      const u = urgencyOf(t, Date.now(), app.settings.stage.billboardLead);
      const rot = ((hash(t.id) % 7) - 3) * 0.8;
      const p = local[t.id] || saved[t.id] || { x: (i % 2) * 50 + 2, y: Math.floor(i / 2) * 30 + 2 };
      const note = h("article.hnb__note.u-" + u.level, { tabindex: "0", dataset: { id: t.id }, "aria-label": t.title, style: { "--bg": c.bg, "--edge": c.edge, "--rot": rot + "deg", left: free ? p.x + "%" : "", top: free ? p.y + "%" : "" } });
      note.appendChild(h("div.hnb__top", null, h("button.hnb__check", { type: "button", "aria-label": "Complete", html: icon("check", 12) }), h("div.hnb__ttl", { text: t.title }), h("button.hnb__more", { type: "button", "aria-label": "More", html: icon("more", 14) })));
      const n = plainOf(t);
      if (n) note.appendChild(h("div.hnb__txt", { text: n.slice(0, 110) }));
      if (t.dueDate) note.appendChild(h("div.hnb__due", { html: icon(u.level === "overdue" ? "flag" : "clock", 11) }, (u.level === "overdue" ? "Overdue · " : "") + fmtDue(t)));
      area.appendChild(note);
    });
  }
  area.addEventListener("pointerdown", (e) => {
    const note = e.target.closest(".hnb__note");
    if (!note || e.button !== 0 || app.customizing || e.target.closest("button")) return;
    const id = note.dataset.id;
    if (!free) { const up = () => { document.removeEventListener("pointerup", up); app.openEditor(id); }; document.addEventListener("pointerup", up); return; }
    const r = area.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, ox = parseFloat(note.style.left) || 0, oy = parseFloat(note.style.top) || 0;
    let moved = false;
    const mv = (ev) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
      if (!moved) { moved = true; note.classList.add("dragging"); area.appendChild(note); }
      note.style.left = clamp(ox + ((ev.clientX - sx) / r.width) * 100, -10, 80) + "%";
      note.style.top = clamp(oy + ((ev.clientY - sy) / r.height) * 100, -5, 85) + "%";
    };
    const up = () => {
      document.removeEventListener("pointermove", mv); document.removeEventListener("pointerup", up);
      note.classList.remove("dragging");
      if (!moved) { app.openEditor(id); return; }
      const pos = { x: +parseFloat(note.style.left).toFixed(2), y: +parseFloat(note.style.top).toFixed(2) };
      local[id] = pos;
      Store.setLayoutItem(app.layoutKey, "items", id, pos);
    };
    document.addEventListener("pointermove", mv); document.addEventListener("pointerup", up);
  });
  area.addEventListener("click", (e) => {
    const note = e.target.closest(".hnb__note");
    if (!note) return;
    const t = app.tasks.find((x) => x.id === note.dataset.id);
    if (!t) return;
    if (e.target.closest(".hnb__check")) { note.classList.add("done"); setTimeout(() => app.actions.setDone(t.id, true), 300); }
    else if (e.target.closest(".hnb__more")) taskMenu(app, t, e.target.closest(".hnb__more"));
  });
  area.addEventListener("keydown", (e) => { const n = e.target.closest(".hnb__note"); if (n && e.key === "Enter") app.openEditor(n.dataset.id); });
  render();
  const off = app.on("change", (ch) => { if (ch.tasks || ch.layouts) { if (ch.layouts) local = {}; render(); } });
  return { el, destroy: off };
}

/* ---------- reminder pop-ups (live countdown, draggable, remembered position) ---------- */
const LEVEL = { soon: "Coming up", imminent: "Due any minute", overdue: "Overdue" };
export function reminderStack(app, opt = {}) {
  const el = h("div.hrs", { "aria-live": "polite", "aria-label": "Reminders" });
  let cands = [], tick = null;
  const posKey = "remPos";
  function render() {
    clear(el);
    if (!app.settings.reminders.popups || app.settings.motion.focus && false) { stop(); return; }
    const list = visibleCandidates(app, cands).filter((c) => c.task.id !== app.signTaskId).slice(0, opt.max || 2);
    list.forEach(({ task, u }) => el.appendChild(card(task, u)));
    if (list.length) start(); else stop();
  }
  function card(t, u) {
    const c = h("div.hrs__card.lvl-" + u.level, { dataset: { id: t.id } });
    const head = h("div.hrs__head", { title: "Drag to move · double-click to reset" }, h("span.hrs__grip", { html: icon("drag", 14) }), h("span.hrs__lvl", { text: LEVEL[u.level] || "Reminder" }), h("span.tb-spacer"),
      h("button.hrs__x", { type: "button", "aria-label": "Dismiss", title: "Dismiss until it gets more urgent", html: icon("x", 13), onclick: () => { dismissBillboard(app, t, u.level); render(); } }));
    const body = h("div.hrs__body", null, app.settings.characters.enabled ? avatarEl(app, t, 30) : null,
      h("div.hrs__txt", null, h("div.hrs__title", { text: t.title }), h("div.hrs__count", { dataset: { due: String(dueTs(t)) } })));
    const acts = h("div.hrs__acts", null,
      h("button.bb__btn.primary", { type: "button", title: "Done", html: icon("check", 13) + "<span>Done</span>", onclick: () => app.actions.setDone(t.id, true) }),
      h("button.bb__btn", { type: "button", title: "Snooze", "aria-label": "Snooze", html: icon("snooze", 13), onclick: () => app.actions.snooze(t.id) }),
      h("button.bb__btn", { type: "button", title: "Reschedule", "aria-label": "Reschedule", html: icon("calendar", 13), onclick: (e) => rescheduleMenu(app, t, e.currentTarget) }),
      h("button.bb__btn", { type: "button", title: "Open", "aria-label": "Open task", html: icon("edit", 13), onclick: () => app.openEditor(t.id) }));
    body.querySelector(".hrs__txt").appendChild(acts);
    c.append(head, body);
    const saved = ((app.ui && app.ui[posKey]) || {})[t.id];
    if (saved) { c.classList.add("is-placed"); c.style.left = saved.x + "px"; c.style.top = saved.y + "px"; }
    head.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || e.target.closest("button")) return;
      e.preventDefault();
      const r = c.getBoundingClientRect(), sx = e.clientX, sy = e.clientY;
      c.classList.add("is-placed", "is-dragging");
      const mv = (ev) => { c.style.left = clamp(r.left + ev.clientX - sx, 0, innerWidth - r.width) + "px"; c.style.top = clamp(r.top + ev.clientY - sy, 0, innerHeight - 60) + "px"; };
      const up = () => {
        document.removeEventListener("pointermove", mv); document.removeEventListener("pointerup", up);
        c.classList.remove("is-dragging");
        const all = Object.assign({}, (app.ui && app.ui[posKey]) || {}, { [t.id]: { x: parseFloat(c.style.left), y: parseFloat(c.style.top) } });
        app.ui = Object.assign({}, app.ui, { [posKey]: all }); Store.patchUi({ [posKey]: all });
      };
      document.addEventListener("pointermove", mv); document.addEventListener("pointerup", up);
    });
    head.addEventListener("dblclick", () => { const all = Object.assign({}, (app.ui && app.ui[posKey]) || {}); delete all[t.id]; app.ui = Object.assign({}, app.ui, { [posKey]: all }); Store.patchUi({ [posKey]: all }); render(); });
    paintCount(c);
    return c;
  }
  function paintCount(c) { const n = c.querySelector(".hrs__count"); if (n) n.textContent = fmtCountdown(Number(n.dataset.due) - Date.now()); }
  function start() { if (!tick) tick = setInterval(() => { if (!document.hidden) el.querySelectorAll(".hrs__card").forEach(paintCount); }, 1000); }
  function stop() { clearInterval(tick); tick = null; }
  const off = app.director.on("billboards", (c) => { cands = c; render(); });
  const off2 = app.on("change", (ch) => { if (ch.settings) render(); });
  const off3 = app.on("sign", render);
  return { el, destroy() { off(); off2(); off3(); stop(); } };
}

/* keep moods on any avatars inside a root up to date */
export function liveAvatars(app, root) {
  return app.director.on("moods", () => root.querySelectorAll(".tfav[data-av]").forEach((av) => { if (av.firstChild) applyExpression(av.firstChild, app.director.mood(av.dataset.av)); }));
}
export { priorityOf };
