/* Dashboard mode — TaskBuddyLab's dedicated task management page.
   Shares the same task data as Creative mode. Uses Creative's wallpaper by
   default (optional custom wallpaper via Settings → Modes). No characters. */
import { h, clear } from "../ui/dom.js";
import { icon } from "../ui/icons.js";
import { modeSwitch } from "../home/homewidgets.js";
import { reminderStack, priorityBadge } from "../home/taskwidgets.js";
import { VIEWS, sortTasks } from "../app/app.js";
import { wallpaperOf, wallpaperArt } from "../looks/wallpapers.js";
import { colorOf, effectiveColors } from "../core/schema.js";
import { urgencyOf } from "../core/reminders.js";
import { fmtDue, clamp, inkFor } from "../core/util.js";
import { avatarEl } from "../ui/tasklist.js";

const ELEMENTS = [
  { id: "wall", label: "Background", def: { x: 0, y: 0, w: 100, h: 100 }, z: 0, fixed: true, cls: "cz-scene" },
  { id: "dbar", label: "Top bar", def: { x: 1.2, y: 1.6, w: 97.6, h: 8 }, z: 3 },
  { id: "grid", label: "Task grid", def: { x: 4, y: 12, w: 92, h: 85 }, z: 2 }
];

const FILTERS = ["all", "pending", "upcoming", "overdue", "done"];

function dashCard(app, t, eff) {
  const c = colorOf(t.color === "none" && eff ? (eff.get(t.id) || t.color) : t.color);
  const u = urgencyOf(t, Date.now(), app.settings.stage.billboardLead);
  const el = h("article.db-card" + (t.done ? ".is-done" : "") + " u-" + u.level, {
    draggable: "true", dataset: { id: t.id }, tabindex: "0", "aria-label": t.title,
    style: { "--bg": c.bg, "--edge": c.edge, "--cink": inkFor(c.bg) }
  });
  el.append(
    h("div.db-card__top", null,
      h("button.db-check", { type: "button", "aria-label": t.done ? "Reopen task" : "Complete task", html: icon("check", 13) }),
      h("div.db-card__title", { text: t.title }),
      h("button.tb-iconbtn.xs", { type: "button", title: "Edit", "aria-label": "Edit", html: icon("edit", 13), onclick: (e) => { e.stopPropagation(); app.openEditor(t.id); } }),
      h("button.tb-iconbtn.xs.db-del", { type: "button", title: "Delete", "aria-label": "Delete", html: icon("trash", 13) })),
    h("div.db-card__meta", null,
      priorityBadge(t),
      t.dueDate ? h("span.db-pill" + (u.level === "overdue" ? ".od" : ""), { html: icon(u.level === "overdue" ? "flag" : "clock", 11) }, (u.level === "overdue" ? "Overdue · " : "") + fmtDue(t)) : null,
      t.pinned ? h("span.db-pill", { html: icon("pin", 11) }, "Pinned") : null,
      app.settings.characters.enabled ? avatarEl(app, t, 20) : null));
  el.querySelector(".db-check").addEventListener("click", (e) => { e.stopPropagation(); el.classList.add("flip"); setTimeout(() => app.actions.setDone(t.id, !t.done), 240); });
  el.querySelector(".db-del").addEventListener("click", (e) => { e.stopPropagation(); app.actions.remove(t.id); });
  el.addEventListener("click", (e) => { if (!e.target.closest("button")) app.openEditor(t.id); });
  el.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target === el) app.openEditor(t.id); });
  return el;
}

export const dashboardMode = {
  id: "dashboard",
  scheme: "any",
  elementsFor() { return ELEMENTS; },
  mount(ws, app, kit) {
    const parts = [];
    const use = (w) => { parts.push(w); return w; };
    ws.classList.add("mode-dash");
    const looks = app.settings.looks;
    const cLook = looks.creative;
    // Shared appearance: Dashboard always uses Creative's wallpaper (one canonical selection).
    const wpId = looks.creative.wallpaper;
    const wp = wallpaperOf(wpId);

    const wall = h("div.db-wall.cz-scene", { dataset: { cz: "wall" } });
    if (wp) wall.innerHTML = wallpaperArt(wp.id);
    wall.appendChild(h("div.db-veil", { style: { "--dim": String(cLook.dim) } }));

    // top bar: identity, filters, search, add, mode switch, settings
    const dbar = h("header.db2-bar", { dataset: { cz: "dbar" } });
    let view = "all", query = "", sortMode = "smart";
    const chips = h("div.db2-chips", { role: "group", "aria-label": "Filter tasks" });
    const q = h("input.tb-input.db2-q", { type: "search", placeholder: "Search tasks…", "aria-label": "Search tasks" });
    const sortSel = h("select.tb-input.db2-sort", { "aria-label": "Sort tasks" },
      h("option", { value: "smart", text: "Smart order" }), h("option", { value: "due", text: "Due date" }),
      h("option", { value: "priority", text: "Priority" }), h("option", { value: "created", text: "Newest" }));
    const ms = use(modeSwitch(app, { cls: "db2-msw" }));
    dbar.append(
      kit.brandMark({ cls: "db2-brand" }),
      chips,
      q, sortSel,
      h("button.tb-btn.primary.sm", { type: "button", html: icon("plus", 15) + "<span>New task</span>", onclick: () => app.openEditor(null) }),
      ms.el,
      h("button.tb-iconbtn", { type: "button", title: "Settings", "aria-label": "Settings", html: icon("gear", 18), onclick: () => app.openSettings() }));

    // grid of task cards (organized rows/columns, drag to reorder)
    const grid = h("main.db2-grid", { dataset: { cz: "grid" }, "aria-label": "Tasks" });
    const empty = h("div.db2-empty", null, h("b", { text: "Nothing here yet" }), h("p", { text: "Add a task and it will appear here and in Creative mode." }),
      h("button.tb-btn.primary", { type: "button", text: "+ New task", onclick: () => app.openEditor(null) }));

    const visible = () => {
      const fn = VIEWS[view] ? VIEWS[view].fn : VIEWS.all.fn;
      let list = app.tasks.filter(fn);
      if (query) { const needle = query.toLowerCase(); list = list.filter((t) => (t.title || "").toLowerCase().includes(needle)); }
      return sortTasks(list, sortMode === "smart" && view === "all" ? "smart" : sortMode);
    };
    const paintChips = () => {
      clear(chips);
      FILTERS.forEach((v) => {
        const n = app.tasks.filter(VIEWS[v].fn).length;
        chips.appendChild(h("button.db2-chip" + (v === view ? ".on" : ""), { type: "button", onclick: () => { view = v; paint(); } },
          h("span", { text: VIEWS[v].label }), h("span.db2-n", { text: String(n) })));
      });
    };
    const paint = () => {
      paintChips();
      clear(grid);
      const list = visible();
      if (!list.length) { grid.appendChild(empty); return; }
      const eff = effectiveColors(app.tasks);
      list.forEach((t) => grid.appendChild(dashCard(app, t, eff)));
    };
    // drag to reorder within the grid
    let dragId = null;
    grid.addEventListener("dragstart", (e) => {
      const c = e.target.closest(".db-card"); if (!c) return;
      dragId = c.dataset.id; c.classList.add("dragging");
      e.dataTransfer.effectAllowed = "move";
      try { e.dataTransfer.setData("text/plain", dragId); } catch (err) {}
    });
    grid.addEventListener("dragend", () => { dragId = null; grid.querySelectorAll(".dragging,.drop-before,.drop-after").forEach((x) => x.classList.remove("dragging", "drop-before", "drop-after")); });
    grid.addEventListener("dragover", (e) => {
      if (!dragId) return; e.preventDefault();
      const c = e.target.closest(".db-card");
      grid.querySelectorAll(".drop-before,.drop-after").forEach((x) => x.classList.remove("drop-before", "drop-after"));
      if (c && c.dataset.id !== dragId) {
        const r = c.getBoundingClientRect();
        c.classList.add((e.clientX < r.left + r.width / 2) ? "drop-before" : "drop-after");
      }
    });
    grid.addEventListener("drop", async (e) => {
      if (!dragId) return; e.preventDefault();
      const c = e.target.closest(".db-card");
      const list = visible();
      const from = list.findIndex((t) => t.id === dragId);
      let to = c ? list.findIndex((t) => t.id === c.dataset.id) : list.length - 1;
      if (c) { const r = c.getBoundingClientRect(); if (e.clientX >= r.left + r.width / 2) to += 1; }
      if (from < 0 || to < 0 || from === to) return;
      const ids = list.map((t) => t.id);
      const [moved] = ids.splice(from, 1);
      ids.splice(to > from ? to - 1 : to, 0, moved);
      // persist manual order
      const all = app.tasks.slice().sort((a, b) => a.order - b.order);
      ids.forEach((id, i) => { const t = all.find((x) => x.id === id); if (t) t._newOrder = i; });
      for (const t of all) if (t._newOrder != null) { await app.actions.update(t.id, { order: t._newOrder }); delete t._newOrder; }
    });
    q.addEventListener("input", () => { query = q.value.trim(); paint(); });
    sortSel.addEventListener("change", () => { sortMode = sortSel.value; paint(); });
    paint();

    const rem = use(reminderStack(app, { max: 1 })); rem.el.dataset.cz = "reminders";
    ws.append(wall, dbar, grid, rem.el);

    const off = app.on("change", (ch) => { if (ch.tasks) paint(); });
    return { stage: null, destroy() { off(); parts.forEach((p) => p.destroy && p.destroy()); } };
  }
};
