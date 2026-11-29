/* Task editor — title, rich notes, deadline, priority, category, tags, character,
   reminders and colour. Autosaves (debounced); a new task is
   created on its first real content.

   The rich-text engine keeps
   careful list behaviour: Chrome's <p><ul> nesting bug repair
   (normalizeLists), malformed indent repair (normalizeNesting), markdown
   shortcuts ("- ", "1. ", "a. "), Tab / Shift+Tab nesting, Enter on an empty item
   to step out a level, Shift+Enter line break, and a 30-step undo with caret restore. */
import { h, clear } from "./dom.js";
import { icon } from "./icons.js";
import { modal, popover, confirmDialog, toast } from "./overlay.js";
import { sanitize, toText } from "./richtext.js";
import * as Store from "../core/store.js";
import { PRIORITIES, COLORS, REMINDER_CHOICES, colorOf, nextAutoColor } from "../core/schema.js";
import { CAST, ROLES, VARIANTS, autoAssign } from "../chars/cast.js";
import { characterSVG, applyExpression } from "../chars/svg.js";
import { todayStr, addDays, isValidDate, isValidTime, fmtDuration, validHex } from "../core/util.js";

const TEXT_COLORS = ["#231c33", "#6b6480", "#e5484d", "#f08c1a", "#d4a300", "#2f9e5b", "#1597b8", "#3d7bff", "#8b6cf6", "#d6457f"];
const BLOCKS = [["p", "Paragraph"], ["h1", "Heading 1"], ["h2", "Heading 2"], ["h3", "Heading 3"]];
const SIZES = [12, 14, 16, 18, 22, 28];
const UNDO_MAX = 30;

/* ----- caret save / restore for undo ----- */
function selOffsets(root) {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return null;
  const range = sel.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer)) return null;
  const a = range.cloneRange(); a.selectNodeContents(root); a.setEnd(range.startContainer, range.startOffset);
  const b = range.cloneRange(); b.selectNodeContents(root); b.setEnd(range.endContainer, range.endOffset);
  return { start: a.toString().length, end: b.toString().length };
}
function findTextPos(root, target) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let count = 0, node, last = null;
  while ((node = walker.nextNode())) {
    last = node;
    const len = node.nodeValue.length;
    if (count + len >= target) return { node, offset: Math.max(0, target - count) };
    count += len;
  }
  if (last) return { node: last, offset: last.nodeValue.length };
  return { node: root, offset: 0 };
}
function setSelOffsets(root, off) {
  if (!off) return;
  const s = findTextPos(root, Math.max(0, off.start)), e = findTextPos(root, Math.max(0, off.end));
  const range = document.createRange();
  try {
    range.setStart(s.node, Math.min(s.offset, s.node.nodeValue != null ? s.node.nodeValue.length : 0));
    range.setEnd(e.node, Math.min(e.offset, e.node.nodeValue != null ? e.node.nodeValue.length : 0));
  } catch (_) { range.selectNodeContents(root); range.collapse(false); }
  const sel = window.getSelection();
  sel.removeAllRanges(); sel.addRange(range);
}
function createUndoManager(getHTML, setHTML, root) {
  let undo = [], redo = [];
  const snap = () => ({ html: getHTML(), sel: selOffsets(root) });
  const restore = (s) => { setHTML(s.html); setSelOffsets(root, s.sel); };
  return {
    push() { undo.push(snap()); if (undo.length > UNDO_MAX) undo.shift(); redo.length = 0; },
    canUndo: () => undo.length > 0, canRedo: () => redo.length > 0,
    undo() { if (!undo.length) return false; redo.push(snap()); if (redo.length > UNDO_MAX) redo.shift(); restore(undo.pop()); return true; },
    redo() { if (!redo.length) return false; undo.push(snap()); if (undo.length > UNDO_MAX) undo.shift(); restore(redo.pop()); return true; }
  };
}
function caretLi(body) {
  const sel = window.getSelection();
  if (!sel.rangeCount) return null;
  let n = sel.anchorNode;
  if (n && n.nodeType === 3) n = n.parentElement;
  const li = n && n.closest ? n.closest("li") : null;
  return li && body.contains(li) ? li : null;
}
function caretBlock(body) {
  const sel = window.getSelection();
  if (!sel.rangeCount || !sel.isCollapsed) return null;
  let n = sel.anchorNode;
  if (n && n.nodeType === 3) n = n.parentElement;
  while (n && n !== body) {
    if (/^(P|DIV|H1|H2|H3|H4|H5|H6)$/.test(n.tagName) && n.parentElement === body) return n;
    n = n.parentElement;
  }
  return null;
}
function removeCharsFromStart(block, n) {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  let node;
  while (n > 0 && (node = walker.nextNode())) {
    const len = node.nodeValue.length;
    if (len <= n) { n -= len; node.nodeValue = ""; } else { node.nodeValue = node.nodeValue.slice(n); n = 0; }
  }
}
function exitListLevel(li) {
  const list = li.parentElement;
  const parentLi = list.parentElement && list.parentElement.tagName === "LI" ? list.parentElement : null;
  if (parentLi) { parentLi.after(li); if (!list.children.length) list.remove(); return li; }
  const p = document.createElement("p");
  p.appendChild(document.createElement("br"));
  if (list.children.length === 1) list.replaceWith(p); else { list.after(p); li.remove(); }
  return p;
}

export function openEditor(app, taskId, opt = {}) {
  let task = taskId ? app.tasks.find((t) => t.id === taskId) : null;
  if (taskId && !task) { toast("That task no longer exists."); return null; }
  const draft = opt.draft || {};
  const st = {
    title: task ? task.title : draft.title || "",
    done: task ? task.done : false,
    pinned: task ? task.pinned : !!draft.pinned,
    priority: task ? task.priority : draft.priority || app.settings.tasks.defaultPriority,
    dueDate: task ? task.dueDate : draft.dueDate || null,
    dueTime: task ? task.dueTime : draft.dueTime || null,
    category: task ? task.category : draft.category || "",
    tags: task ? task.tags.slice() : (draft.tags || []).slice(),
    color: task ? task.color : null,
    colorAuto: !task,
    characterId: task ? task.characterId : draft.characterId || autoAssign(app.tasks),
    characterRole: task ? task.characterRole : null,
    reminders: task ? task.reminders : null
  };
  let closed = false, saveTimer = null, queue = Promise.resolve(), savedRange = null;

  /* ---------- layout ---------- */
  const titleIn = h("input.ed__title", { type: "text", maxlength: "300", placeholder: "What needs doing?", value: st.title, "aria-label": "Task title" });
  const pinBtn = h("button.tb-iconbtn.ed__pin", { type: "button", "aria-pressed": String(st.pinned), title: "Pin to top", html: icon("pin", 18) });
  const doneBtn = h("button.ed__donebtn", { type: "button", "aria-pressed": String(st.done) });
  const toolbar = h("div.ed__toolbar", { role: "toolbar", "aria-label": "Formatting" });
  const body = h("div.ed__body.rt", { contenteditable: "true", spellcheck: "true", role: "textbox", "aria-multiline": "true", "aria-label": "Notes" });
  const ph = h("div.ed__ph", { text: "Notes, links, checklists… type “- ” for a list, Tab to nest." });
  const status = h("span.ed__status", { "aria-live": "polite", text: task ? "All changes saved" : "New task" });
  const side = h("div.ed__side");
  const delBtn = h("button.tb-btn.ghost.danger-text", { type: "button", html: icon("trash", 16) + "<span>Delete</span>" });
  const dupBtn = h("button.tb-btn.ghost", { type: "button", html: icon("copy", 16) + "<span>Duplicate</span>" });
  const closeBtn = h("button.tb-btn.primary", { type: "button", text: task ? "Done" : "Create task" });

  const root = h("div.ed", null,
    h("div.ed__head", null, doneBtn, titleIn, pinBtn, h("button.tb-iconbtn.ed__x", { type: "button", "aria-label": "Close", html: icon("x", 20), onclick: () => close() })),
    h("div.ed__cols", null,
      h("div.ed__main", null, toolbar, h("div.ed__sheet", null, ph, body)),
      side),
    h("div.ed__foot", null, status, h("span.tb-spacer"), delBtn, dupBtn, closeBtn));

  const m = modal({ cls: "ed-modal", size: "xl", body: root, closable: true, onClose: () => finish() });
  m.el.setAttribute("aria-label", task ? "Edit task" : "New task");

  /* ---------- details side panel ---------- */
  const section = (label, ...kids) => h("div.ed__sec", null, h("div.ed__lbl", { text: label }), ...kids);
  // deadline
  const dateIn = h("input.tb-input", { type: "date", value: st.dueDate || "", "aria-label": "Due date" });
  const timeIn = h("input.tb-input", { type: "time", value: st.dueTime || "", "aria-label": "Due time" });
  const quick = h("div.ed__quick");
  [["Today", 0], ["Tomorrow", 1], ["Next week", 7]].forEach(([l, n]) => quick.appendChild(h("button.tb-chipbtn", { type: "button", text: l, onclick: () => { dateIn.value = addDays(todayStr(), n); syncDue(); } })));
  quick.appendChild(h("button.tb-chipbtn", { type: "button", text: "Clear", onclick: () => { dateIn.value = ""; timeIn.value = ""; syncDue(); } }));
  const dueSec = section("Deadline", h("div.ed__row", null, dateIn, timeIn), quick);
  const syncDue = () => {
    st.dueDate = isValidDate(dateIn.value) ? dateIn.value : null;
    st.dueTime = st.dueDate && isValidTime(timeIn.value) ? timeIn.value : null;
    if (!st.dueDate) timeIn.value = "";
    paintReminders();
    schedule();
  };
  dateIn.addEventListener("change", syncDue); timeIn.addEventListener("change", syncDue);
  // priority
  const priSeg = h("div.tb-seg.ed__pri", { role: "radiogroup", "aria-label": "Priority" });
  PRIORITIES.forEach((p) => priSeg.appendChild(h("button.tb-seg__btn.p-" + p.id, { type: "button", role: "radio", "aria-checked": String(st.priority === p.id), dataset: { v: p.id }, style: { "--pc": p.color } }, h("span.dot"), p.name)));
  priSeg.addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (!b) return; st.priority = b.dataset.v; priSeg.querySelectorAll("[data-v]").forEach((x) => x.setAttribute("aria-checked", String(x === b))); schedule(); });
  // category
  const catSel = h("select.tb-input", { "aria-label": "Category" });
  const paintCats = () => {
    clear(catSel);
    catSel.appendChild(h("option", { value: "", text: "No category" }));
    const cats = [...new Set(app.settings.tasks.categories.concat(st.category ? [st.category] : []))];
    cats.forEach((c) => catSel.appendChild(h("option", { value: c, text: c, selected: c === st.category })));
    catSel.appendChild(h("option", { value: "__new", text: "New category…" }));
  };
  paintCats();
  catSel.addEventListener("change", async () => {
    if (catSel.value === "__new") {
      const name = (prompt("New category name") || "").trim().slice(0, 40);
      if (name) { st.category = name; if (!app.settings.tasks.categories.includes(name)) await Store.patchSettings({ tasks: { categories: app.settings.tasks.categories.concat(name) } }); }
      paintCats(); catSel.value = st.category;
    } else st.category = catSel.value;
    schedule();
  });
  // tags
  const tagBox = h("div.ed__tags");
  const tagIn = h("input.ed__tagin", { type: "text", placeholder: "Add tag…", maxlength: "32", "aria-label": "Add tag" });
  const paintTags = () => {
    clear(tagBox);
    st.tags.forEach((t) => tagBox.appendChild(h("span.tb-tag", null, "#" + t, h("button", { type: "button", "aria-label": "Remove tag " + t, html: icon("x", 11), onclick: () => { st.tags = st.tags.filter((x) => x !== t); paintTags(); schedule(); } }))));
    tagBox.appendChild(tagIn);
  };
  tagIn.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === "," || e.key === " ") && tagIn.value.trim()) {
      e.preventDefault();
      const v = tagIn.value.trim().replace(/^#/, "").slice(0, 32);
      if (v && !st.tags.includes(v) && st.tags.length < 12) st.tags.push(v);
      tagIn.value = ""; paintTags(); tagIn.focus(); schedule();
    } else if (e.key === "Backspace" && !tagIn.value && st.tags.length) { st.tags.pop(); paintTags(); tagIn.focus(); schedule(); }
  });
  paintTags();
  // character
  const charGrid = h("div.ed__chars", { role: "radiogroup", "aria-label": "Character" });
  const roleSel = h("select.tb-input.ed__role", { "aria-label": "Personality" });
  roleSel.appendChild(h("option", { value: "", text: "Default personality" }));
  Object.values(ROLES).forEach((r) => roleSel.appendChild(h("option", { value: r.id, text: r.name, selected: st.characterRole === r.id })));
  const charInfo = h("div.ed__charinfo");
  const paintChars = () => {
    clear(charGrid);
    CAST.forEach((c) => {
      const conf = app.settings.characters.cast[c.id] || {};
      const b = h("button.ed__char" + (st.characterId === c.id ? ".on" : ""), { type: "button", role: "radio", "aria-checked": String(st.characterId === c.id), title: (conf.name || c.name) + " — " + ROLES[conf.role || c.role].name, dataset: { c: c.id } });
      b.innerHTML = characterSVG({ id: c.id });
      applyExpression(b.firstChild, st.characterId === c.id ? "excited" : "neutral");
      b.appendChild(h("span.ed__charname", { text: conf.name || c.name }));
      charGrid.appendChild(b);
    });
    const c = CAST.find((x) => x.id === st.characterId) || CAST[0];
    const conf = app.settings.characters.cast[c.id] || {};
    const role = ROLES[st.characterRole || conf.role || c.role];
    charInfo.textContent = (conf.name || c.name) + " · " + role.name + " — " + role.blurb;
  };
  charGrid.addEventListener("click", (e) => { const b = e.target.closest("[data-c]"); if (!b) return; st.characterId = b.dataset.c; paintChars(); schedule(); });
  roleSel.addEventListener("change", () => { st.characterRole = roleSel.value || null; paintChars(); schedule(); });
  const autoBtn = h("button.tb-chipbtn", { type: "button", text: "Auto-assign", onclick: () => { st.characterId = autoAssign(app.tasks.filter((t) => !task || t.id !== task.id)); paintChars(); schedule(); } });
  paintChars();
  const charSec = section("Character", charGrid, h("div.ed__row", null, roleSel, autoBtn), charInfo);
  // reminders
  const remBox = h("div.ed__rem");
  const paintReminders = () => {
    clear(remBox);
    const custom = Array.isArray(st.reminders);
    const offs = custom ? st.reminders : app.settings.reminders.offsets;
    if (!st.dueDate || !st.dueTime) { remBox.appendChild(h("p.ed__hint", { text: st.dueDate ? "Add a time to get reminder notifications." : "Set a deadline with a time to get reminders." })); return; }
    const mode = h("div.tb-seg.sm", null,
      h("button.tb-seg__btn", { type: "button", "aria-checked": String(!custom), role: "radio", text: "Default", onclick: () => { st.reminders = null; paintReminders(); schedule(); } }),
      h("button.tb-seg__btn", { type: "button", "aria-checked": String(custom), role: "radio", text: "Custom", onclick: () => { st.reminders = app.settings.reminders.offsets.slice(); paintReminders(); schedule(); } }),
      h("button.tb-seg__btn", { type: "button", "aria-checked": String(custom && !st.reminders.length), role: "radio", text: "Off", onclick: () => { st.reminders = []; paintReminders(); schedule(); } }));
    remBox.appendChild(mode);
    const chips = h("div.ed__remchips");
    REMINDER_CHOICES.forEach((n) => {
      const on = offs.includes(n);
      chips.appendChild(h("button.tb-chipbtn" + (on ? ".on" : ""), { type: "button", disabled: !custom, "aria-pressed": String(on), text: n === 0 ? "At deadline" : fmtDuration(n * 60000, true) + " before",
        onclick: () => { st.reminders = on ? st.reminders.filter((x) => x !== n) : st.reminders.concat(n).sort((a, b) => b - a); paintReminders(); schedule(); } }));
    });
    remBox.appendChild(chips);
  };
  paintReminders();
  // card background colour: presets, a custom picker, or Auto rotation
  const colors = h("div.ed__colors", { role: "radiogroup", "aria-label": "Card background colour" });
  const customIn = h("input", { type: "color", value: "#f0619a", "aria-label": "Custom background colour" });
  const customWrap = h("label.ed__customwrap", { title: "Custom colour — pick any background" }, customIn);
  const colorAutoBtn = h("button.tb-btn.sm.ghost", { type: "button", text: "Auto-assign" });
  const paintColors = () => {
    clear(colors);
    COLORS.forEach((c) => colors.appendChild(h("button.ed__sw" + (!st.colorAuto && st.color === c.id ? ".on" : ""), { type: "button", role: "radio", "aria-checked": String(!st.colorAuto && st.color === c.id), title: c.name, dataset: { c: c.id }, style: { "--sw": c.bg, "--swe": c.edge } })));
    const isCustom = !st.colorAuto && typeof st.color === "string" && st.color.startsWith("#");
    customWrap.classList.toggle("on", isCustom);
    customWrap.style.background = isCustom ? st.color : "";
    if (isCustom) customIn.value = st.color;
    colorAutoBtn.classList.toggle("on", !!st.colorAuto);
    colorAutoBtn.setAttribute("aria-pressed", String(!!st.colorAuto));
  };
  colors.addEventListener("click", (e) => { const b = e.target.closest("[data-c]"); if (!b) return; st.colorAuto = false; st.color = b.dataset.c; paintColors(); schedule(); });
  customIn.addEventListener("input", () => { st.colorAuto = false; st.color = customIn.value; paintColors(); schedule(); });
  colorAutoBtn.addEventListener("click", () => {
    if (task) { st.colorAuto = false; st.color = nextAutoColor(app.tasks.filter((t) => t.id !== task.id)); }
    else { st.colorAuto = true; st.color = null; }
    paintColors(); schedule();
  });
  paintColors();
  const colorBox = h("div", null, colors,
    h("div.ed__colorrow", null, customWrap, h("span.ed__colorlbl", { text: "Custom colour" }), h("span.tb-spacer"), colorAutoBtn),
    h("p.ed__hint", { text: "Auto gives every card a different colour in turn. The card's text colour adjusts itself for contrast." }));

  side.append(dueSec, section("Priority", priSeg), section("Category & tags", catSel, tagBox), charSec, section("Card background", colorBox), section("Reminders", remBox));

  /* ---------- header buttons ---------- */
  const paintDone = () => { doneBtn.setAttribute("aria-pressed", String(st.done)); doneBtn.innerHTML = icon("check", 16); doneBtn.title = st.done ? "Completed — click to reopen" : "Mark complete"; doneBtn.setAttribute("aria-label", doneBtn.title); root.classList.toggle("is-done", st.done); };
  paintDone();
  doneBtn.addEventListener("click", () => { st.done = !st.done; paintDone(); flush(); });
  pinBtn.addEventListener("click", () => { st.pinned = !st.pinned; pinBtn.setAttribute("aria-pressed", String(st.pinned)); schedule(); });
  titleIn.addEventListener("input", schedule);
  titleIn.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); body.focus(); } });

  /* ---------- rich text ---------- */
  try { document.execCommand("defaultParagraphSeparator", false, "p"); } catch (e) {}
  body.innerHTML = (task && sanitize(task.notes)) || "<p><br></p>";
  const undoMgr = createUndoManager(() => body.innerHTML, (x) => { body.innerHTML = x; }, body);
  let undoTimer = null, pendingSize = null;
  const tb = (act, ic, title, extra) => h("button.ed__tb", Object.assign({ type: "button", title, "aria-label": title, dataset: act, html: ic }, extra || {}));
  toolbar.append(
    h("div.ed__tbg", null, tb({ act: "undo" }, icon("undo", 16), "Undo (Ctrl+Z)"), tb({ act: "redo" }, icon("redo", 16), "Redo (Ctrl+Shift+Z)")),
    h("div.ed__tbg", null, tb({ menu: "block" }, '<span class="ed__tbl" data-label="block">Paragraph</span>' + icon("chevDown", 12), "Text style"), tb({ menu: "size" }, '<span class="ed__tbl" data-label="size">16</span>' + icon("chevDown", 12), "Font size")),
    h("div.ed__tbg", null, tb({ cmd: "bold" }, "<b>B</b>", "Bold (Ctrl+B)"), tb({ cmd: "italic" }, "<i>I</i>", "Italic (Ctrl+I)"), tb({ cmd: "underline" }, "<u>U</u>", "Underline (Ctrl+U)"), tb({ cmd: "strikeThrough" }, "<s>S</s>", "Strikethrough"), tb({ menu: "color" }, '<span class="ed__A">A</span>', "Text colour")),
    h("div.ed__tbg", null, tb({ cmd: "insertUnorderedList" }, icon("list", 16), "Bulleted list (or type “- ”)"), tb({ cmd: "insertOrderedList" }, '<span class="ed__tbl">1.</span>', "Numbered list (or type “1. ”)"), tb({ cmd: "outdent" }, icon("chevLeft", 16), "Decrease indent (Shift+Tab)"), tb({ cmd: "indent" }, icon("chevRight", 16), "Increase indent (Tab)")),
    h("div.ed__tbg", null, tb({ cmd: "justifyLeft" }, icon("alignL", 16), "Align left"), tb({ cmd: "justifyCenter" }, icon("alignC", 16), "Align centre"), tb({ cmd: "justifyRight" }, icon("alignR", 16), "Align right"), tb({ act: "link" }, icon("link", 16), "Insert link")),
    h("div.ed__tbg", null, tb({ act: "clear" }, '<span class="ed__tbl">Clear</span>', "Clear all notes")));

  const updateUndoButtons = () => {
    toolbar.querySelector('[data-act="undo"]').disabled = !undoMgr.canUndo();
    toolbar.querySelector('[data-act="redo"]').disabled = !undoMgr.canRedo();
  };
  const queueUndoPush = () => { clearTimeout(undoTimer); undoTimer = setTimeout(() => { undoTimer = null; undoMgr.push(); updateUndoButtons(); }, 700); };
  const flushUndoPush = () => { if (undoTimer) { clearTimeout(undoTimer); undoTimer = null; undoMgr.push(); updateUndoButtons(); } };
  const doUndo = () => { flushUndoPush(); if (undoMgr.undo()) afterEdit(); updateUndoButtons(); };
  const doRedo = () => { flushUndoPush(); if (undoMgr.redo()) afterEdit(); updateUndoButtons(); };
  const updatePlaceholder = () => { ph.hidden = !!toText(body.innerHTML).trim() || /<li[\s>]/i.test(body.innerHTML); };
  const onSelChange = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount && body.contains(sel.anchorNode)) { savedRange = sel.getRangeAt(0).cloneRange(); updateToolbar(); }
  };
  document.addEventListener("selectionchange", onSelChange);
  const restoreSel = () => { body.focus(); if (savedRange) { const s = window.getSelection(); s.removeAllRanges(); s.addRange(savedRange); } };
  function normalizeLists() {
    let list;
    while ((list = body.querySelector("p > ul, p > ol"))) {
      const p = list.parentElement;
      if (!p || p.tagName !== "P") break;
      const frag = document.createDocumentFragment();
      let cur = null;
      const flushP = () => { if (!cur) return; if (cur.textContent.trim() !== "") frag.appendChild(cur); cur = null; };
      Array.from(p.childNodes).forEach((n) => {
        if (n.nodeType === 1 && (n.tagName === "UL" || n.tagName === "OL")) { flushP(); frag.appendChild(n); }
        else { if (!cur) cur = document.createElement("p"); cur.appendChild(n); }
      });
      flushP();
      p.replaceWith(frag);
    }
  }
  function normalizeNesting() {
    let sib;
    while ((sib = body.querySelector("ul > ul, ul > ol, ol > ul, ol > ol"))) {
      const prev = sib.previousElementSibling;
      if (prev && prev.tagName === "LI") prev.appendChild(sib);
      else { const outer = sib.parentElement; while (sib.firstChild) outer.insertBefore(sib.firstChild, sib); sib.remove(); }
    }
  }
  function fixFonts() {
    body.querySelectorAll('font[size="7"]').forEach((f) => { f.removeAttribute("size"); f.style.fontSize = (pendingSize || 16) + "px"; f.querySelectorAll("[style]").forEach((e) => e.style.removeProperty("font-size")); });
    body.querySelectorAll("font[size]").forEach((f) => { const map = { 1: 10, 2: 13, 3: 16, 4: 18, 5: 24, 6: 32 }; if (map[f.getAttribute("size")]) f.style.fontSize = map[f.getAttribute("size")] + "px"; f.removeAttribute("size"); });
  }
  normalizeLists();
  function exec(cmd, val) {
    undoMgr.push(); restoreSel();
    document.execCommand(cmd, false, val);
    if (cmd === "insertUnorderedList" || cmd === "insertOrderedList") normalizeLists();
    if (cmd === "indent" || cmd === "outdent") normalizeNesting();
    afterEdit();
  }
  function afterEdit() { fixFonts(); updatePlaceholder(); updateToolbar(); updateUndoButtons(); schedule(); }
  function updateToolbar() {
    toolbar.querySelectorAll("[data-cmd]").forEach((b) => { let on = false; try { on = document.queryCommandState(b.dataset.cmd); } catch (e) {} b.classList.toggle("on", !!on); });
    let blk = "p";
    try { blk = String(document.queryCommandValue("formatBlock") || "p").toLowerCase(); } catch (e) {}
    const f = BLOCKS.find((b) => b[0] === blk);
    toolbar.querySelector('[data-label="block"]').textContent = f ? f[1] : "Paragraph";
    const sel = window.getSelection();
    if (sel && sel.anchorNode && body.contains(sel.anchorNode)) {
      const el = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
      if (el) toolbar.querySelector('[data-label="size"]').textContent = Math.round(parseFloat(getComputedStyle(el).fontSize)) || 16;
    }
  }
  function convertToList(block, markerLen, kind, alphaChar) {
    undoMgr.push();
    removeCharsFromStart(block, markerLen);
    body.focus();
    const sel = window.getSelection();
    if (kind === "alpha") {
      const ol = document.createElement("ol");
      ol.setAttribute("type", alphaChar === alphaChar.toUpperCase() ? "A" : "a");
      ol.setAttribute("start", String(alphaChar.toUpperCase().charCodeAt(0) - 64));
      const li = document.createElement("li");
      while (block.firstChild) li.appendChild(block.firstChild);
      ol.appendChild(li);
      block.replaceWith(ol);
      const r = document.createRange(); r.setStart(li, 0); r.collapse(true);
      sel.removeAllRanges(); sel.addRange(r);
    } else {
      const r = document.createRange(); r.selectNodeContents(block); r.collapse(true);
      sel.removeAllRanges(); sel.addRange(r);
      document.execCommand(kind === "ul" ? "insertUnorderedList" : "insertOrderedList");
      normalizeLists();
    }
    afterEdit();
  }
  body.addEventListener("keydown", (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) { e.preventDefault(); doUndo(); return; }
      if ((k === "z" && e.shiftKey) || k === "y") { e.preventDefault(); doRedo(); return; }
    }
    if (e.key === "Enter") {
      const li = caretLi(body);
      if (!li) return;
      if (e.shiftKey) { e.preventDefault(); undoMgr.push(); document.execCommand("insertLineBreak"); afterEdit(); return; }
      const sel = window.getSelection();
      if (sel.isCollapsed && li.textContent.trim() === "") {
        e.preventDefault(); undoMgr.push();
        const target = exitListLevel(li);
        const r = document.createRange(); r.selectNodeContents(target); r.collapse(true);
        sel.removeAllRanges(); sel.addRange(r);
        afterEdit();
      }
    } else if (e.key === " ") {
      const sel = window.getSelection();
      if (!sel.isCollapsed || !sel.rangeCount || caretLi(body)) return;
      const block = caretBlock(body);
      if (!block) return;
      const range = sel.getRangeAt(0), pre = range.cloneRange();
      pre.selectNodeContents(block); pre.setEnd(range.startContainer, range.startOffset);
      const before = pre.toString();
      let mm;
      if ((mm = /^(-|\*)$/.exec(before))) { e.preventDefault(); convertToList(block, mm[0].length, "ul"); }
      else if ((mm = /^(\d+)[.)]$/.exec(before))) { e.preventDefault(); convertToList(block, mm[0].length, "ol"); }
      else if ((mm = /^([A-Za-z])[.)]$/.exec(before))) { e.preventDefault(); convertToList(block, mm[0].length, "alpha", mm[1]); }
    } else if (e.key === "Tab") {
      if (!caretLi(body)) return;
      e.preventDefault(); undoMgr.push();
      document.execCommand(e.shiftKey ? "outdent" : "indent");
      normalizeNesting(); afterEdit();
    }
  });
  body.addEventListener("input", () => { fixFonts(); pendingSize = null; updatePlaceholder(); queueUndoPush(); schedule(); });
  body.addEventListener("paste", (e) => {
    e.preventDefault();
    const cd = e.clipboardData;
    if (!cd) return;
    undoMgr.push();
    const html = sanitize(cd.getData("text/html"), { keepColor: false, keepSize: false });
    if (html && toText(html).trim()) document.execCommand("insertHTML", false, html);
    else document.execCommand("insertText", false, cd.getData("text/plain"));
    afterEdit();
  });
  body.addEventListener("drop", (e) => { if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) e.preventDefault(); });
  toolbar.addEventListener("mousedown", (e) => { if (e.target.closest("button")) e.preventDefault(); });
  toolbar.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.act === "undo") doUndo();
    else if (d.act === "redo") doRedo();
    else if (d.act === "clear") { undoMgr.push(); body.innerHTML = "<p><br></p>"; body.focus(); afterEdit(); }
    else if (d.act === "link") {
      const url = (prompt("Link address (https://…)") || "").trim();
      if (/^https?:\/\/\S+$/i.test(url)) exec("createLink", url);
      else if (url) toast("Links must start with https:// or http://");
    } else if (d.cmd) exec(d.cmd);
    else if (d.menu) openMenu(d.menu, b);
  });
  function openMenu(kind, btn) {
    const box = h("div.tb-menu");
    const opt = (label, fn, cls) => { const x = h("button.tb-menu__item" + (cls ? "." + cls : ""), { type: "button" }, h("span.tb-menu__label", { text: label })); x.addEventListener("mousedown", (ev) => ev.preventDefault()); x.addEventListener("click", () => { pop.close(); fn(); }); box.appendChild(x); };
    if (kind === "block") BLOCKS.forEach(([tag, label]) => opt(label, () => exec("formatBlock", "<" + tag + ">"), "rt-" + tag));
    else if (kind === "size") SIZES.forEach((px) => opt(px + "px" + (px === 16 ? " · normal" : ""), () => { pendingSize = px; exec("fontSize", "7"); }));
    else if (kind === "color") {
      box.className = "tb-menu ed__colorpop";
      TEXT_COLORS.forEach((c) => { const x = h("button.ed__tc", { type: "button", style: { background: c }, title: c, "aria-label": "Text colour " + c }); x.addEventListener("mousedown", (ev) => ev.preventDefault()); x.addEventListener("click", () => { pop.close(); restoreSel(); undoMgr.push(); document.execCommand("styleWithCSS", false, true); document.execCommand("foreColor", false, c); document.execCommand("styleWithCSS", false, false); afterEdit(); }); box.appendChild(x); });
    }
    const pop = popover(btn, box);
  }
  updatePlaceholder();
  undoMgr.push();
  updateUndoButtons();

  /* ---------- saving ---------- */
  function collect() {
    const raw = sanitize(body.innerHTML);
    const notes = toText(raw).trim() || /<li[\s>]/i.test(raw) ? raw : "";
    let title = titleIn.value.trim();
    if (!title) { const first = toText(notes).split("\n").find((l) => l.trim()); title = first ? first.trim().slice(0, 80) : ""; }
    return {
      title: title || "Untitled task", notes, done: st.done, pinned: st.pinned, priority: st.priority, dueDate: st.dueDate, dueTime: st.dueTime,
      category: st.category, tags: st.tags.slice(), color: st.colorAuto ? null : st.color, characterId: st.characterId, characterRole: st.characterRole, reminders: st.reminders
    };
  }
  const hasContent = () => !!(titleIn.value.trim() || toText(sanitize(body.innerHTML)).trim());
  async function doFlush() {
    if (!task && !hasContent()) return;
    const patch = collect();
    try {
      const wasNew = !task;
      const saved = task ? await Store.Tasks.update(task.id, patch) : await Store.Tasks.add(patch);
      if (saved) { task = saved; closeBtn.textContent = "Done"; delBtn.hidden = dupBtn.hidden = false;
        if (wasNew && st.colorAuto) { st.color = saved.color; st.colorAuto = false; paintColors(); } }
      status.textContent = "All changes saved";
    } catch (e) { status.textContent = "Couldn’t save — storage error"; }
  }
  function flush() { clearTimeout(saveTimer); queue = queue.then(doFlush); return queue; }
  function schedule() { if (closed) return; status.textContent = "Saving…"; clearTimeout(saveTimer); saveTimer = setTimeout(flush, 450); }
  delBtn.hidden = dupBtn.hidden = !task;
  delBtn.addEventListener("click", async () => {
    if (!task) return;
    if (app.settings.tasks.confirmDelete && !(await confirmDialog({ title: "Delete task?", message: "“" + task.title + "” will be deleted.", ok: "Delete", danger: true }))) return;
    await flush();
    const id = task.id;
    task = null; closed = true;
    m.close();
    app.actions.remove(id);
  });
  dupBtn.addEventListener("click", async () => { if (!task) return; await flush(); await app.actions.duplicate(task.id); m.close(); });
  closeBtn.addEventListener("click", () => m.close());
  m.el.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); flush(); } });

  async function finish() {
    if (!closed) { closed = true; await flush(); }
    document.removeEventListener("selectionchange", onSelChange);
    offChange();
  }
  function close() { m.close(); }
  const offChange = app.on("change", (ch) => {
    if (ch.tasks && task && !ch.tasks.some((t) => t.id === task.id) && !closed) { closed = true; clearTimeout(saveTimer); m.close(); toast("This task was deleted elsewhere."); }
  });

  setTimeout(() => {
    if (opt.focus === "due") dateIn.focus();
    else if (opt.focus === "character") charGrid.querySelector(".on") && charGrid.querySelector(".on").focus();
    else if (task) body.focus(); else titleIn.focus();
  }, 60);
  if (!task && draft.title) schedule();
  return { close };
}
