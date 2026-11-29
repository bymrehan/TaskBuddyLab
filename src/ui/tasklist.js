/* TaskList — the conventional, readable task list used by every template.
   Variants (CSS): rows · cards · compact · parchment · chapter · terminal · sticky.
   Large lists render in chunks; manual order supports pointer drag-to-reorder
   with a movement threshold so clicks never turn into accidental drags. */
import { h, clear } from "./dom.js";
import { icon } from "./icons.js";
import { menu } from "./overlay.js";
import { characterSVG, applyExpression } from "../chars/svg.js";
import { VIEWS, sortTasks } from "../app/app.js";
import { fmtDue, dueTs, todayStr } from "../core/util.js";
import { priorityOf, colorOf } from "../core/schema.js";
import { urgencyOf } from "../core/reminders.js";
import { plainOf } from "./richtext.js";

const CHUNK = 120;

export function avatarEl(app, task, size = 30) {
  const id = app.director.identity(task);
  const el = h("span.tfav", { style: { "--av": size + "px" }, title: id.name + " · " + app.director.roleName(id.role), dataset: { av: task.id } });
  el.innerHTML = characterSVG({ id: id.charId, variant: id.variant });
  applyExpression(el.firstChild, app.director.mood(task.id));
  return el;
}

export function taskMenu(app, task, anchor) {
  const A = app.actions;
  const items = [
    { label: "Edit task", icon: "edit", onClick: () => app.openEditor(task.id) },
    { label: task.done ? "Mark as not done" : "Complete", icon: "check", onClick: () => A.toggleDone(task.id) },
    { label: task.pinned ? "Unpin" : "Pin to top", icon: "pin", onClick: () => A.togglePin(task.id) }
  ];
  if (!task.done && task.dueDate) items.push({ label: "Snooze " + app.settings.reminders.snooze + " min", icon: "snooze", onClick: () => A.snooze(task.id) });
  items.push({ label: "Reschedule…", icon: "calendar", onClick: () => rescheduleMenu(app, task, anchor) });
  items.push({ label: "Duplicate", icon: "copy", onClick: () => A.duplicate(task.id) });
  items.push("sep", { label: "Delete", icon: "trash", danger: true, onClick: () => A.remove(task.id) });
  return menu(anchor, items, { align: "right" });
}
export function rescheduleMenu(app, task, anchor) {
  const items = [{ heading: "Reschedule “" + (task.title.length > 28 ? task.title.slice(0, 27) + "…" : task.title) + "”" }];
  app.actions.reschedulePresets(task).forEach((p) => items.push({ label: p.label, hint: p.hint, danger: p.danger, onClick: () => app.actions.reschedule(task.id, p.value) }));
  items.push("sep", { label: "Pick a date & time…", icon: "calendar", onClick: () => app.openEditor(task.id, { focus: "due" }) });
  return menu(anchor, items, { align: "right" });
}

export function taskList(app, opts = {}) {
  const o = Object.assign({ variant: "rows", view: "active", sort: null, avatars: true, avatarSize: 30, limit: null, showNotes: true, empty: null, reorder: true, selectable: false, query: "", filter: null, emptyAction: true }, opts);
  const root = h("div.tl.tl--" + o.variant, { role: "list", "aria-label": o.label || "Tasks" });
  let shown = CHUNK;
  let selected = new Set();
  let lastKey = "";

  function items() {
    const view = typeof o.view === "function" ? o.view : (VIEWS[o.view] || VIEWS.active).fn;
    let list = app.tasks.filter(view);
    if (o.filter) list = list.filter(o.filter);
    if (o.query) {
      const q = o.query.toLowerCase();
      list = list.filter((t) => (t.title || "").toLowerCase().includes(q) || (t.category || "").toLowerCase().includes(q) || t.tags.some((x) => x.toLowerCase().includes(q)) || plainOf(t).toLowerCase().includes(q));
    }
    const sort = o.sort || app.settings.tasks.sort;
    list = sortTasks(list, sort);
    if (o.limit) list = list.slice(0, o.limit);
    return list;
  }

  function row(t) {
    const pr = priorityOf(t.priority);
    const u = urgencyOf(t, Date.now(), app.settings.stage.billboardLead);
    const el = h("div.tl-item.p-" + t.priority + ".u-" + u.level + (t.done ? ".is-done" : "") + (t.pinned ? ".is-pinned" : "") + (selected.has(t.id) ? ".is-selected" : ""),
      { role: "listitem", tabindex: "0", dataset: { id: t.id }, "aria-label": (t.done ? "Completed: " : "") + t.title });
    if (t.color && t.color !== "none") { const c = colorOf(t.color); el.style.setProperty("--tint", c.edge); el.style.setProperty("--tint-bg", c.bg); el.classList.add("is-tinted"); }
    if (o.selectable) el.appendChild(h("label.tl-sel", { title: "Select" }, h("input", { type: "checkbox", checked: selected.has(t.id), "aria-label": "Select task" })));
    el.appendChild(h("button.tl-check", { type: "button", "aria-label": t.done ? "Mark as not done" : "Complete task", "aria-pressed": String(t.done), style: { "--pc": pr.color }, html: icon("check", 14) }));
    if (o.avatars && app.settings.characters.enabled) el.appendChild(avatarEl(app, t, o.avatarSize));
    const main = h("div.tl-main");
    main.appendChild(h("div.tl-title", { text: t.title || "Untitled task" }));
    const meta = h("div.tl-meta");
    if (t.pinned) meta.appendChild(h("span.tl-chip.tl-pin", { html: icon("pin", 12), title: "Pinned" }));
    if (t.dueDate) {
      const cls = u.level === "overdue" ? ".over" : (u.level === "imminent" || u.level === "soon") ? ".soon" : t.dueDate === todayStr() ? ".today" : "";
      meta.appendChild(h("span.tl-chip.tl-due" + cls, { html: icon(u.level === "overdue" ? "flag" : "clock", 12) }, (u.level === "overdue" ? "Overdue · " : "") + fmtDue(t)));
    }
    if (t.snoozedUntil && t.snoozedUntil > Date.now() && !t.done) meta.appendChild(h("span.tl-chip.tl-snz", { html: icon("snooze", 12) }, "Snoozed"));
    if (t.priority === "high" || t.priority === "urgent") meta.appendChild(h("span.tl-chip.tl-pri", { style: { "--pc": pr.color } }, pr.name));
    if (t.category) meta.appendChild(h("span.tl-chip.tl-cat", { text: t.category }));
    t.tags.slice(0, 3).forEach((g) => meta.appendChild(h("span.tl-chip.tl-tag", { text: "#" + g })));
    if (meta.childNodes.length) main.appendChild(meta);
    if (o.showNotes && t.notes) { const p = plainOf(t); if (p) main.appendChild(h("div.tl-notes", { text: p.length > 140 ? p.slice(0, 138) + "…" : p })); }
    el.appendChild(main);
    const acts = h("div.tl-acts");
    if (!t.done && dueTs(t) !== null && ["soon", "imminent", "overdue"].includes(u.level)) acts.appendChild(h("button.tb-iconbtn.sm.tl-snooze", { type: "button", title: "Snooze", "aria-label": "Snooze", html: icon("snooze", 15) }));
    acts.appendChild(h("button.tb-iconbtn.sm.tl-pinbtn" + (t.pinned ? ".on" : ""), { type: "button", title: t.pinned ? "Unpin" : "Pin", "aria-label": t.pinned ? "Unpin" : "Pin", html: icon("pin", 15) }));
    acts.appendChild(h("button.tb-iconbtn.sm.tl-more", { type: "button", title: "More actions", "aria-label": "More actions", html: icon("more", 16) }));
    el.appendChild(acts);
    return el;
  }

  function render(force) {
    const list = items();
    const key = list.map((t) => t.id + t.updatedAt).join("|") + app.settings.characters.enabled + selected.size + shown + o.query;
    if (key === lastKey && !force) return list;
    lastKey = key;
    const scroll = root.scrollTop;
    clear(root);
    if (!list.length) {
      const e = o.empty || {};
      root.appendChild(h("div.tl-empty", null,
        h("div.tl-empty__t", { text: e.title || (app.tasks.length ? "Nothing here" : "No tasks yet") }),
        h("div.tl-empty__s", { text: e.text || (app.tasks.length ? "Try another view or filter." : "Add your first task and a character will look after it.") }),
        o.emptyAction && !app.tasks.length ? h("button.tb-btn.primary.sm", { type: "button", html: icon("plus", 15) + "<span>New task</span>", onclick: () => app.openEditor(null) }) : null));
      return list;
    }
    const frag = document.createDocumentFragment();
    list.slice(0, shown).forEach((t) => frag.appendChild(row(t)));
    root.appendChild(frag);
    if (list.length > shown) root.appendChild(h("button.tl-more-btn", { type: "button", text: "Show " + Math.min(CHUNK, list.length - shown) + " more (" + (list.length - shown) + " left)", onclick: () => { shown += CHUNK; render(true); } }));
    root.scrollTop = scroll;
    o.onRender && o.onRender(list);
    return list;
  }

  /* ---------- interactions ---------- */
  root.addEventListener("click", (e) => {
    if (root.dataset.dragged) { delete root.dataset.dragged; return; }
    const item = e.target.closest(".tl-item");
    if (!item) return;
    const t = app.tasks.find((x) => x.id === item.dataset.id);
    if (!t) return;
    if (e.target.closest(".tl-check")) {
      item.classList.add("is-checking");
      setTimeout(() => app.actions.toggleDone(t.id), t.done ? 0 : 340);   // let the check animation play
    } else if (e.target.closest(".tl-pinbtn")) app.actions.togglePin(t.id);
    else if (e.target.closest(".tl-snooze")) app.actions.snooze(t.id);
    else if (e.target.closest(".tl-more")) taskMenu(app, t, e.target.closest(".tl-more"));
    else if (e.target.closest(".tl-sel")) {
      const cb = item.querySelector(".tl-sel input");
      if (e.target !== cb) return;
      if (cb.checked) selected.add(t.id); else selected.delete(t.id);
      item.classList.toggle("is-selected", cb.checked);
      o.onSelect && o.onSelect(new Set(selected));
    } else if (e.target.closest(".tfav")) app.openCharacter(t.id, e.target.closest(".tfav"));
    else app.openEditor(t.id);
  });
  root.addEventListener("keydown", (e) => {
    const item = e.target.closest(".tl-item");
    if (!item || e.target !== item) return;
    const t = app.tasks.find((x) => x.id === item.dataset.id);
    if (!t) return;
    if (e.key === "Enter") { e.preventDefault(); app.openEditor(t.id); }
    else if (e.key === " ") { e.preventDefault(); app.actions.toggleDone(t.id); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const sib = e.key === "ArrowDown" ? item.nextElementSibling : item.previousElementSibling;
      if (sib && sib.classList.contains("tl-item")) sib.focus();
    }
  });

  /* drag to reorder (manual sort only) */
  root.addEventListener("pointerdown", (e) => {
    if (!o.reorder || (o.sort || app.settings.tasks.sort) !== "manual" || e.button !== 0) return;
    const item = e.target.closest(".tl-item");
    if (!item || e.target.closest("button, input, label, .tfav")) return;
    const sx = e.clientX, sy = e.clientY;
    let dragging = false, marker = null, target = null, pos = "before";
    const move = (ev) => {
      if (!dragging && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
      if (!dragging) { dragging = true; item.classList.add("is-dragging"); marker = h("div.tl-drop"); root.appendChild(marker); }
      ev.preventDefault();
      item.style.transform = `translateY(${ev.clientY - sy}px)`;
      const others = [...root.querySelectorAll(".tl-item")].filter((x) => x !== item);
      target = null;
      for (const x of others) { const r = x.getBoundingClientRect(); if (ev.clientY < r.top + r.height / 2) { target = x; pos = "before"; break; } }
      if (!target && others.length) { target = others[others.length - 1]; pos = "after"; }
      if (target) { const r = target.getBoundingClientRect(), rr = root.getBoundingClientRect(); marker.style.top = (pos === "before" ? r.top : r.bottom) - rr.top + root.scrollTop - 1 + "px"; }
    };
    const up = () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", up);
      if (!dragging) return;
      item.classList.remove("is-dragging"); item.style.transform = "";
      if (marker) marker.remove();
      root.dataset.dragged = "1";
      setTimeout(() => delete root.dataset.dragged, 50);
      if (target) app.actions.reorder(item.dataset.id, target.dataset.id, pos);
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", up);
  });

  const offChange = app.on("change", (ch) => { if (ch.tasks || ch.settings) render(); });
  const offMood = app.director.on("moods", () => {
    root.querySelectorAll(".tfav[data-av]").forEach((av) => { const svg = av.firstChild; if (svg) applyExpression(svg, app.director.mood(av.dataset.av)); });
  });
  const tick = setInterval(() => { if (!document.hidden) render(true); }, 60000);
  render(true);
  return {
    el: root, render,
    setQuery(q) { o.query = q; shown = CHUNK; render(true); },
    setView(v) { o.view = v; shown = CHUNK; render(true); },
    setSort(s) { o.sort = s; render(true); },
    setFilter(f) { o.filter = f; shown = CHUNK; render(true); },
    clearSelection() { selected = new Set(); render(true); o.onSelect && o.onSelect(new Set()); },
    selectAll(ids) { selected = new Set(ids); render(true); o.onSelect && o.onSelect(new Set(selected)); },
    destroy() { offChange(); offMood(); clearInterval(tick); root.remove(); }
  };
}
