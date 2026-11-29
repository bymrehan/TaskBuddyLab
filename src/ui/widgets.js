/* Shared widgets that templates compose: greeting/clock, stats, quick add, nav,
   web search, bookmarks strip, roster. Each returns { el, destroy }. */
import { h, clear } from "./dom.js";
import { icon } from "./icons.js";
import { menu, popover, toast } from "./overlay.js";
import { parseQuick } from "../app/parse.js";
import { counts, VIEWS } from "../app/app.js";
import { fmtDue, fmtTime, timeStr, escapeHtml } from "../core/util.js";
import { priorityOf } from "../core/schema.js";
import { autoAssign, castOf } from "../chars/cast.js";
import { characterSVG, applyExpression } from "../chars/svg.js";
import { avatarEl } from "./tasklist.js";

/* ---------- greeting + clock ---------- */
export function greeting(app, opt = {}) {
  const el = h("div.w-greet" + (opt.cls ? "." + opt.cls : ""));
  const date = h("div.w-greet__date"), hello = h("div.w-greet__hello"), clock = h("div.w-greet__clock"), line = h("div.w-greet__line");
  el.append(date, hello);
  if (opt.clock !== false) el.append(clock);
  if (opt.summary !== false) el.append(line);
  const paint = () => {
    const d = new Date(), hr = d.getHours();
    const part = hr < 5 ? "Good night" : hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening";
    const name = app.settings.widgets.userName;
    hello.textContent = app.settings.widgets.greeting ? part + (name ? ", " + name : "") : (opt.title || "TaskBuddyLab");
    date.textContent = d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
    clock.textContent = fmtTime(timeStr(d));
    const c = counts(app.tasks);
    line.textContent = !app.tasks.length ? "Your crew is ready for its first task."
      : c.overdue ? `${c.overdue} overdue · ${c.dueToday} due today · ${c.active} active`
      : c.dueToday ? `${c.dueToday} due today · ${c.active} active` : c.active ? `${c.active} active task${c.active === 1 ? "" : "s"} · nothing due today` : "All clear — everything's done!";
  };
  paint();
  const t = setInterval(() => { if (!document.hidden) paint(); }, 15000);
  const off = app.on("change", paint);
  return { el, destroy() { clearInterval(t); off(); } };
}

/* ---------- stats + progress ring ---------- */
export function ring(p, size = 64, stroke = 7) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return `<svg class="w-ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--ring-track, var(--line))" stroke-width="${stroke}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--ring, var(--accent))" stroke-width="${stroke}" stroke-linecap="round"
      stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${(c * (1 - p)).toFixed(2)}" transform="rotate(-90 ${size / 2} ${size / 2})" style="transition:stroke-dashoffset .6s var(--ease-out)"/></svg>`;
}
export function stats(app, opt = {}) {
  const el = h("div.w-stats" + (opt.cls ? "." + opt.cls : ""));
  const paint = () => {
    const c = counts(app.tasks);
    clear(el);
    if (opt.ring !== false) {
      el.appendChild(h("div.w-stats__ring", { html: ring(c.progress, opt.ringSize || 64, opt.ringStroke || 7) }, h("span.w-stats__pct", { text: Math.round(c.progress * 100) + "%" })));
    }
    const grid = h("div.w-stats__grid");
    [["active", "Active", c.active], ["today", "Due today", c.dueToday], ["overdue", "Overdue", c.overdue], ["done", "Done today", c.doneToday]].forEach(([k, label, n]) => {
      grid.appendChild(h("button.w-stat.k-" + k, { type: "button", title: "Show " + label.toLowerCase(), onclick: () => app.openManager(k === "done" ? "done" : k === "today" ? "today" : k) },
        h("span.w-stat__n", { text: String(n) }), h("span.w-stat__l", { text: label })));
    });
    el.appendChild(grid);
  };
  paint();
  const off = app.on("change", (ch) => { if (ch.tasks) paint(); });
  return { el, destroy: off };
}

/* ---------- quick add ---------- */
export function quickAdd(app, opt = {}) {
  const form = h("form.w-qa" + (opt.cls ? "." + opt.cls : ""), { autocomplete: "off" });
  const av = h("span.w-qa__av", { title: "This character will look after it" });
  const input = h("input.w-qa__input", { type: "text", maxlength: "300", placeholder: opt.placeholder || "Add a task — try “Call mom tomorrow 5pm !high #family”", "aria-label": "New task" });
  const chips = h("div.w-qa__chips", { "aria-live": "polite" });
  const btn = h("button.tb-btn.primary.w-qa__go", { type: "submit", html: icon("plus", 16) + "<span>Add</span>" });
  const more = h("button.tb-iconbtn.w-qa__more", { type: "button", title: "Open full editor", "aria-label": "Open full editor", html: icon("edit", 16) });
  form.append(av, h("div.w-qa__field", null, input, chips), more, btn);
  let lastChar = null;
  const paintAv = (cid) => {
    if (!app.settings.characters.enabled) { av.hidden = true; return; }
    av.hidden = false;
    if (cid === lastChar) return;
    lastChar = cid;
    av.innerHTML = characterSVG({ id: cid });
    applyExpression(av.firstChild, input.value ? "excited" : "happy");
  };
  const preview = () => {
    const p = parseQuick(input.value, { categories: app.settings.tasks.categories, cast: app.castList() });
    clear(chips);
    const add = (cls, html) => chips.appendChild(h("span.w-qa__chip." + cls, { html }));
    if (p.dueDate) add("due", icon("clock", 12) + escapeHtml(fmtDue(p)));
    if (p.priority) add("pri", escapeHtml(priorityOf(p.priority).name));
    if (p.category) add("cat", escapeHtml(p.category));
    p.tags.forEach((t) => add("tag", "#" + escapeHtml(t)));
    if (p.characterId) add("chr", escapeHtml((app.castList().find((c) => c.id === p.characterId) || {}).name || ""));
    form.classList.toggle("has-chips", chips.childNodes.length > 0);
    const cid = p.characterId || autoAssign(app.tasks);
    paintAv(cid);
    if (av.firstChild) applyExpression(av.firstChild, input.value ? "excited" : "happy");
    return p;
  };
  input.addEventListener("input", preview);
  input.addEventListener("keydown", (e) => { if (e.key === "Escape") { input.value = ""; preview(); } });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const raw = input.value.trim();
    if (!raw) { input.focus(); return; }
    const p = preview();
    const partial = { title: p.title || raw };
    ["dueDate", "dueTime", "priority", "category", "characterId"].forEach((k) => { if (p[k]) partial[k] = p[k]; });
    if (p.tags.length) partial.tags = p.tags;
    if (opt.defaults) { const d = opt.defaults(); Object.keys(d).forEach((k) => { if (partial[k] == null) partial[k] = d[k]; }); }
    input.value = "";
    preview();
    await app.actions.add(partial);
    input.focus();
  });
  more.addEventListener("click", () => {
    const p = parseQuick(input.value, { categories: app.settings.tasks.categories, cast: app.castList() });
    const draft = input.value.trim() ? { title: p.title, dueDate: p.dueDate, dueTime: p.dueTime, priority: p.priority || undefined, category: p.category, tags: p.tags, characterId: p.characterId || undefined } : null;
    input.value = ""; preview();
    app.openEditor(null, { draft });
  });
  preview();
  const off = app.on("change", (ch) => { if (ch.tasks || ch.settings) { lastChar = null; preview(); } });
  return { el: form, input, focus: () => input.focus(), destroy: off };
}

/* ---------- navigation ---------- */
export const NAV_ITEMS = [
  { id: "add", label: "New task", icon: "plus", run: (app) => app.openEditor(null) },
  { id: "manage", label: "All tasks", icon: "list", run: (app) => app.openManager() },
  { id: "designs", label: "Designs", icon: "grid", run: (app) => app.openGallery() },
  { id: "customize", label: "Customize", icon: "wand", run: (app) => app.startCustomize() },
  { id: "settings", label: "Settings", icon: "gear", run: (app) => app.openSettings() }
];
export function navBar(app, opt = {}) {
  const el = h("nav.w-nav" + (opt.cls ? "." + opt.cls : ""), { "aria-label": "TaskBuddyLab" });
  const ids = opt.items || ["add", "manage", "designs", "customize", "settings"];
  ids.forEach((id) => {
    const it = NAV_ITEMS.find((x) => x.id === id);
    if (!it) return;
    const b = h("button.w-nav__btn.n-" + id, { type: "button", title: it.label, "aria-label": it.label, onclick: () => it.run(app) },
      h("span.w-nav__ic", { html: icon(it.icon, opt.iconSize || 18) }), opt.labels === false ? null : h("span.w-nav__label", { text: it.label }));
    el.appendChild(b);
  });
  return { el, destroy() {} };
}
export function brandMark(opt = {}) {
  return h("div.w-brand" + (opt.cls ? "." + opt.cls : ""), { title: "TaskBuddyLab By MRehan" },
    h("img.w-brand__logo", { src: "../assets/icons/logo.svg", alt: "", width: "28", height: "28" }),
    h("span.w-brand__name", { text: "TaskBuddyLab" }));
}

/* ---------- view tabs (Active / Today / ...) ---------- */
export function viewTabs(onPick, views = ["active", "today", "upcoming", "overdue", "done"], current = "active", app) {
  const el = h("div.w-tabs", { role: "tablist" });
  const paint = (cur) => {
    clear(el);
    views.forEach((v) => {
      const n = app ? app.tasks.filter(VIEWS[v].fn).length : null;
      el.appendChild(h("button.w-tab" + (v === cur ? ".on" : ""), { type: "button", role: "tab", "aria-selected": String(v === cur), onclick: () => { current = v; paint(v); onPick(v); } },
        VIEWS[v].label, n != null ? h("span.w-tab__n", { text: String(n) }) : null));
    });
  };
  paint(current);
  const off = app ? app.on("change", (ch) => { if (ch.tasks) paint(current); }) : () => {};
  return { el, set: (v) => { current = v; paint(v); }, destroy: off };
}

/* ---------- bookmarks strip (optional permission) ---------- */
export function bookmarks(app, opt = {}) {
  const el = h("nav.w-bm" + (opt.cls ? "." + opt.cls : ""), { "aria-label": "Bookmarks" });
  let alive = true;
  const fav = (url) => {
    const img = h("img.w-bm__fav", { alt: "", width: "16", height: "16" });
    img.src = chrome.runtime.getURL("/_favicon/") + "?pageUrl=" + encodeURIComponent(url) + "&size=16";
    img.addEventListener("error", () => { img.style.visibility = "hidden"; });
    return img;
  };
  const openable = (n) => n.url && !/^javascript:/i.test(n.url);
  const folderMenu = (node, anchor) => {
    const items = [];
    (node.children || []).forEach((c) => {
      if (c.children) items.push({ label: c.title || "Folder", icon: "folder", onClick: () => setTimeout(() => folderMenu(c, anchor), 30) });
      else if (openable(c)) items.push({ label: c.title || c.url, icon: "link", onClick: () => { location.href = c.url; } });
    });
    if (!items.length) items.push({ label: "(empty folder)", disabled: true });
    menu(anchor, items.slice(0, 60));
  };
  const render = async () => {
    clear(el);
    const s = app.settings.widgets;
    if (!s.bookmarks) { el.hidden = true; return; }
    let ok = false;
    try { ok = await chrome.permissions.contains({ permissions: ["bookmarks", "favicon"] }); } catch (e) {}
    if (!alive) return;
    if (!ok || !chrome.bookmarks) {
      el.hidden = false;
      el.appendChild(h("button.w-bm__grant", { type: "button", text: "Allow TaskBuddyLab to show your bookmarks", onclick: async () => { try { if (await chrome.permissions.request({ permissions: ["bookmarks", "favicon"] })) location.reload(); } catch (e) { toast("Permission was not granted."); } } }));
      return;
    }
    el.hidden = false;
    const tree = await chrome.bookmarks.getTree();
    const roots = (tree[0] && tree[0].children) || [];
    const bar = roots.find((n) => n.id === "1") || roots[0];
    const other = roots.find((n) => n.id === "2");
    el.appendChild(h("button.w-bm__item.w-bm__all", { type: "button", html: icon("bookmark", 14) + "<span>All</span>", onclick: (e) => folderMenu(tree[0], e.currentTarget) }));
    ((bar && bar.children) || []).forEach((n) => {
      if (n.children) el.appendChild(h("button.w-bm__item", { type: "button", html: icon("folder", 14), onclick: (e) => folderMenu(n, e.currentTarget) }, h("span", { text: n.title || "Folder" })));
      else if (openable(n)) el.appendChild(h("a.w-bm__item", { href: n.url, title: n.title || n.url }, fav(n.url), h("span", { text: n.title || n.url })));
    });
    if (other && other.children && other.children.length) el.appendChild(h("button.w-bm__item", { type: "button", html: icon("folder", 14), onclick: (e) => folderMenu(other, e.currentTarget) }, h("span", { text: other.title || "Other" })));
  };
  render();
  const off = app.on("change", (ch) => { if (ch.settings) render(); });
  if (chrome.bookmarks && chrome.bookmarks.onChanged) {
    const re = () => alive && render();
    ["onCreated", "onRemoved", "onChanged", "onMoved"].forEach((ev) => chrome.bookmarks[ev] && chrome.bookmarks[ev].addListener(re));
  }
  el.addEventListener("wheel", (e) => { if (e.deltaY) { el.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  return { el, destroy() { alive = false; off(); } };
}

/* ---------- roster: everyone in the crew, incl. those not on stage ---------- */
export function rosterButton(app, opt = {}) {
  const b = h("button.w-roster" + (opt.cls ? "." + opt.cls : ""), { type: "button", title: "Your crew" });
  const paint = () => {
    const live = app.tasks.filter((t) => !t.done);
    clear(b);
    b.hidden = !app.settings.characters.enabled;
    const faces = h("span.w-roster__faces");
    live.slice(0, 4).forEach((t) => faces.appendChild(avatarEl(app, t, 22)));
    b.append(faces, h("span.w-roster__label", { text: live.length ? live.length + " in your crew" : "Meet the crew" }));
  };
  b.addEventListener("click", () => openRoster(app, b));
  paint();
  const off = app.on("change", (ch) => { if (ch.tasks || ch.settings) paint(); });
  return { el: b, destroy: off };
}
export function openRoster(app, anchor) {
  const live = app.tasks.filter((t) => !t.done);
  const box = h("div.w-rosterpop");
  box.appendChild(h("div.w-rosterpop__head", null, h("b", { text: "Your crew" }), h("span", { text: live.length + " active · each looks after one task" })));
  const list = h("div.w-rosterpop__list");
  if (!live.length) list.appendChild(h("div.w-rosterpop__empty", { text: "Add a task and a character joins the crew." }));
  live.slice(0, 80).forEach((t) => {
    const id = app.director.identity(t);
    list.appendChild(h("button.w-rosterpop__row", { type: "button", onclick: () => { pop.close(); app.openEditor(t.id); } },
      avatarEl(app, t, 30),
      h("span.w-rosterpop__txt", null, h("b", { text: id.name }), h("span", { text: t.title + (t.dueDate ? " · " + fmtDue(t) : "") }))));
  });
  box.appendChild(list);
  const pop = popover(anchor, box, { align: "left" });
}
