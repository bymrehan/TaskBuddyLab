/* Task manager — the full, conventional dashboard available from every template.
   Views (with live counts) · search · sort · filters (priority, category, tag,
   character) · bulk complete/delete · activity history. */
import { h, clear } from "./dom.js";
import { icon } from "./icons.js";
import { modal, menu, confirmDialog } from "./overlay.js";
import { taskList } from "./tasklist.js";
import { VIEWS, counts } from "../app/app.js";
import { PRIORITIES } from "../core/schema.js";
import { CAST } from "../chars/cast.js";
import * as Store from "../core/store.js";
import { ago } from "../core/util.js";
import { quickAdd, stats } from "./widgets.js";

const SORTS = [["smart", "Smart (due & priority)"], ["manual", "My order (drag)"], ["due", "Deadline"], ["priority", "Priority"], ["created", "Newest first"], ["title", "Title A–Z"]];
const ACTION_TEXT = { created: "Created", completed: "Completed", reopened: "Reopened", deleted: "Deleted", restored: "Restored", snoozed: "Snoozed", rescheduled: "Rescheduled" };

export function openManager(app, view = "active") {
  let current = VIEWS[view] ? view : "active";
  let filters = { priority: null, category: null, tag: null, character: null };
  let selection = new Set();
  let mode = "tasks";

  const side = h("aside.mg__side");
  const main = h("section.mg__main");
  const search = h("input.tb-input.mg__search", { type: "search", placeholder: "Search titles, notes, tags…", "aria-label": "Search tasks" });
  const sortBtn = h("button.tb-btn.ghost.sm", { type: "button" });
  const filterBtn = h("button.tb-btn.ghost.sm", { type: "button", html: icon("filter", 15) + "<span>Filter</span>" });
  const chips = h("div.mg__chips");
  const bulk = h("div.mg__bulk", { hidden: true });
  const listHost = h("div.mg__list");
  const historyHost = h("div.mg__history", { hidden: true });

  const filterFn = (t) => (!filters.priority || t.priority === filters.priority) && (!filters.category || t.category === filters.category)
    && (!filters.tag || t.tags.includes(filters.tag)) && (!filters.character || t.characterId === filters.character);
  const list = taskList(app, { variant: "rows", view: current, sort: app.settings.tasks.sort, selectable: true, filter: filterFn, label: "Task manager list",
    onSelect: (s) => { selection = s; paintBulk(); } });
  listHost.appendChild(list.el);
  const qa = quickAdd(app, { cls: "mg__qa", placeholder: "Quick add — “Pay rent friday 9am !high #home”" });

  const paintSort = () => { const s = SORTS.find((x) => x[0] === (app.settings.tasks.sort)) || SORTS[0]; sortBtn.innerHTML = icon("sort", 15) + "<span>" + s[1] + "</span>"; };
  sortBtn.addEventListener("click", () => menu(sortBtn, SORTS.map(([id, label]) => ({ label, checked: app.settings.tasks.sort === id, onClick: async () => { await Store.patchSettings({ tasks: { sort: id } }); list.setSort(id); paintSort(); } }))));
  paintSort();
  search.addEventListener("input", () => list.setQuery(search.value.trim()));
  filterBtn.addEventListener("click", () => {
    const cats = [...new Set(app.tasks.map((t) => t.category).filter(Boolean))];
    const tags = [...new Set(app.tasks.flatMap((t) => t.tags))].slice(0, 30);
    const items = [{ heading: "Priority" }];
    PRIORITIES.forEach((p) => items.push({ label: p.name, swatch: p.color, checked: filters.priority === p.id, onClick: () => setFilter("priority", p.id) }));
    if (cats.length) { items.push({ heading: "Category" }); cats.forEach((c) => items.push({ label: c, checked: filters.category === c, onClick: () => setFilter("category", c) })); }
    if (tags.length) { items.push({ heading: "Tag" }); tags.forEach((g) => items.push({ label: "#" + g, checked: filters.tag === g, onClick: () => setFilter("tag", g) })); }
    items.push({ heading: "Character" });
    CAST.forEach((c) => items.push({ label: (app.settings.characters.cast[c.id] || {}).name || c.name, swatch: c.palette.body, checked: filters.character === c.id, onClick: () => setFilter("character", c.id) }));
    menu(filterBtn, items);
  });
  function setFilter(k, v) { filters[k] = filters[k] === v ? null : v; list.setFilter(filterFn); paintChips(); }
  function paintChips() {
    clear(chips);
    Object.entries(filters).forEach(([k, v]) => {
      if (!v) return;
      const label = k === "character" ? (app.settings.characters.cast[v] || {}).name || v : k === "priority" ? PRIORITIES.find((p) => p.id === v).name : k === "tag" ? "#" + v : v;
      chips.appendChild(h("button.tb-tag.mg__chip", { type: "button", title: "Remove filter", onclick: () => setFilter(k, v) }, label, h("span", { html: icon("x", 11) })));
    });
  }
  function paintBulk() {
    bulk.hidden = !selection.size;
    clear(bulk);
    if (!selection.size) return;
    const ids = [...selection];
    bulk.append(h("span.mg__bulkn", { text: ids.length + " selected" }),
      h("button.tb-btn.sm", { type: "button", html: icon("check", 14) + "<span>Complete</span>", onclick: () => { app.actions.setDoneMany(ids, true); list.clearSelection(); } }),
      h("button.tb-btn.sm.ghost", { type: "button", html: icon("refresh", 14) + "<span>Reopen</span>", onclick: () => { app.actions.setDoneMany(ids, false); list.clearSelection(); } }),
      h("button.tb-btn.sm.ghost.danger-text", { type: "button", html: icon("trash", 14) + "<span>Delete</span>", onclick: async () => {
        if (ids.length > 3 && !(await confirmDialog({ title: "Delete " + ids.length + " tasks?", message: "You can undo right after.", ok: "Delete", danger: true }))) return;
        app.actions.removeMany(ids); list.clearSelection();
      } }),
      h("span.tb-spacer"),
      h("button.tb-btn.sm.ghost", { type: "button", text: "Select all shown", onclick: () => list.selectAll([...list.el.querySelectorAll(".tl-item")].map((x) => x.dataset.id)) }),
      h("button.tb-btn.sm.ghost", { type: "button", text: "Clear", onclick: () => list.clearSelection() }));
  }

  const statsW = stats(app, { ringSize: 54, ringStroke: 6, cls: "mg__stats" });
  const navHost = h("div.mg__navhost");
  side.append(statsW.el, navHost, h("button.tb-btn.ghost.sm.mg__clear", { type: "button", text: "Clear completed", onclick: () => app.actions.clearCompleted() }));
  function paintSide() {
    clear(navHost);
    const nav = h("nav.mg__nav", { "aria-label": "Views" });
    ["active", "today", "upcoming", "overdue", "nodate", "pinned", "done", "all"].forEach((v) => {
      const n = app.tasks.filter(VIEWS[v].fn).length;
      nav.appendChild(h("button.mg__view" + (mode === "tasks" && current === v ? ".on" : "") + (v === "overdue" && n ? ".alert" : ""), { type: "button", onclick: () => { mode = "tasks"; current = v; list.setView(v); paintSide(); paintMode(); } },
        h("span", { text: VIEWS[v].label }), h("span.mg__n", { text: String(n) })));
    });
    nav.appendChild(h("div.mg__sep"));
    nav.appendChild(h("button.mg__view" + (mode === "history" ? ".on" : ""), { type: "button", onclick: () => { mode = "history"; paintSide(); paintMode(); } }, h("span", { html: icon("history", 15) + " History" })));
    navHost.appendChild(nav);
  }
  async function paintHistory() {
    clear(historyHost);
    const hist = (await Store.getHistory()).slice().reverse();
    if (!hist.length) { historyHost.appendChild(h("div.tl-empty", null, h("div.tl-empty__t", { text: "No activity yet" }), h("div.tl-empty__s", { text: "Created, completed and rescheduled tasks show up here." }))); return; }
    const ul = h("ol.mg__hist");
    hist.slice(0, 300).forEach((e) => ul.appendChild(h("li.mg__hrow.a-" + e.action, null, h("span.mg__hact", { text: ACTION_TEXT[e.action] || e.action }), h("span.mg__htitle", { text: e.title }), h("time.mg__hwhen", { text: ago(e.at), title: new Date(e.at).toLocaleString() }))));
    historyHost.appendChild(ul);
  }
  function paintMode() {
    const tasksMode = mode === "tasks";
    listHost.hidden = !tasksMode; historyHost.hidden = tasksMode;
    toolbar.hidden = !tasksMode; qa.el.hidden = !tasksMode;
    title.textContent = tasksMode ? VIEWS[current].label : "History";
    if (!tasksMode) paintHistory();
  }
  const title = h("h2.mg__title");
  const toolbar = h("div.mg__toolbar", null, search, filterBtn, sortBtn);
  main.append(h("div.mg__top", null, title, h("span.tb-spacer"), h("button.tb-iconbtn.mg__x", { type: "button", "aria-label": "Close", html: icon("x", 20), onclick: () => m.close() })), qa.el, toolbar, chips, bulk, listHost, historyHost);
  const root = h("div.mg", null, side, main);
  const m = modal({ cls: "mg-modal", size: "full", body: root, onClose: () => { off(); list.destroy(); qa.destroy(); statsW.destroy(); app.managerOpen = null; } });
  m.el.setAttribute("aria-label", "All tasks");
  const off = app.on("change", (ch) => { if (ch.tasks) { paintSide(); if (mode === "history") paintHistory(); } });
  paintSide(); paintMode();
  setTimeout(() => qa.focus(), 60);
  app.managerOpen = { setView: (v) => { mode = "tasks"; current = v; list.setView(v); paintSide(); paintMode(); }, close: () => m.close() };
  return app.managerOpen;
}
