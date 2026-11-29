/* Customize mode — edits the REAL dashboard in place.
   • Click any part of the workspace to select it (normal clicks are suspended).
   • Drag to move (4 px threshold, so a click never becomes a drag); pull any of the
     8 handles to resize; guides snap to other elements and the workspace centre
     (hold Alt to disable snapping); arrow keys nudge (Shift = bigger steps).
   • Inspector: position/size, layer order, visibility, opacity, colours, radius,
     spacing, text size, alignment, shadow/blur — plus workspace-wide theme:
     accent, font, roundness, panel colour/opacity, glass blur, background
     (template, colour, gradient or your own image).
   • Characters in scenes can be dragged to set where they hang out.
   • Undo / redo, reset element, reset whole layout. Done saves; Cancel restores. */
import { h, clear } from "../ui/dom.js";
import { icon } from "../ui/icons.js";
import { toast, confirmDialog } from "../ui/overlay.js";
import * as Store from "../core/store.js";
import { normalizeLayout, FONTS } from "../core/schema.js";
import { geomOf, applyLayout, clampGeom } from "../app/layout.js";

import { deepClone, clamp, validHex } from "../core/util.js";

const SNAP = 6;   // px
const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

export function startCustomize(app) {
  if (app.customizing) return;
  const ws = app.workspace;
  if (innerWidth < 860 || innerHeight < 520) { toast("Make the window a little bigger to customize the layout."); return; }
  const mounted = app.mounted();
  if (!mounted) return;
  const tpl = mounted.tpl;
  if (app.previewLook) { toast("Choose “Use this look” first, then customize it."); return; }
  app.customizing = true;
  app.syncPause && app.syncPause();
  document.documentElement.classList.add("tb-customizing");
  ws.classList.add("is-customizing");

  const saved = normalizeLayout(deepClone(app.layoutFor(tpl.id)));
  let L = normalizeLayout(deepClone(saved));
  const undo = [], redo = [];
  let sel = null;            // { kind: "el", id, el, def } | { kind: "actor", key, actor }
  let tab = "element";

  /* ---------- chrome: toolbar, selection box, guides, inspector ---------- */
  const layer = h("div.cz", { role: "application", "aria-label": "Customize mode" });
  const bar = h("div.cz-bar", { role: "toolbar", "aria-label": "Customize toolbar" });
  const undoBtn = h("button.cz-bar__btn", { type: "button", title: "Undo (Ctrl+Z)", "aria-label": "Undo", html: icon("undo", 17) });
  const redoBtn = h("button.cz-bar__btn", { type: "button", title: "Redo (Ctrl+Shift+Z)", "aria-label": "Redo", html: icon("redo", 17) });
  bar.append(h("span.cz-bar__title", null, h("span", { html: icon("wand", 16) }), "Customizing ", h("b", { text: tpl.name })),
    undoBtn, redoBtn,
    h("button.cz-bar__btn.txt", { type: "button", html: icon("reset", 16) + "<span>Reset layout</span>", onclick: resetAll }),
    h("span.cz-bar__sep"),
    h("button.tb-btn.sm.ghost.cz-cancel", { type: "button", text: "Cancel", onclick: () => exit(false) }),
    h("button.tb-btn.sm.primary", { type: "button", html: icon("check", 15) + "<span>Done</span>", onclick: () => exit(true) }));
  const box = h("div.cz-sel", { hidden: true }, h("div.cz-sel__tag"));
  HANDLES.forEach((d) => box.appendChild(h("div.cz-h.cz-h--" + d, { dataset: { h: d } })));
  const gV = h("div.cz-guide.v", { hidden: true }), gH = h("div.cz-guide.h", { hidden: true });
  const hover = h("div.cz-hover", { hidden: true });
  const insp = h("aside.cz-insp", { "aria-label": "Inspector" });
  const hint = h("div.cz-hint", { html: "Click anything to select it · drag to move · handles resize · <kbd>Alt</kbd> disables snapping · arrows nudge" });
  layer.append(hover, box, gV, gH, bar, insp, hint);
  document.body.appendChild(layer);

  const wsRect = () => ws.getBoundingClientRect();
  const defOf = (id) => tpl.elements.find((d) => d.id === id);
  const elOf = (id) => ws.querySelector(`[data-cz="${id}"]`);
  const entry = (id) => (L.elements[id] = L.elements[id] || {});

  /* ---------- history ---------- */
  function snapshot() { undo.push(JSON.stringify(L)); if (undo.length > 80) undo.shift(); redo.length = 0; paintBar(); }
  function restore(json) { L = normalizeLayout(JSON.parse(json)); live(true); refreshSel(); paintInspector(); }
  function doUndo() { if (!undo.length) return; redo.push(JSON.stringify(L)); restore(undo.pop()); paintBar(); }
  function doRedo() { if (!redo.length) return; undo.push(JSON.stringify(L)); restore(redo.pop()); paintBar(); }
  function paintBar() { undoBtn.disabled = !undo.length; redoBtn.disabled = !redo.length; }
  undoBtn.addEventListener("click", doUndo); redoBtn.addEventListener("click", doRedo);
  paintBar();

  function live(theme) {
    applyLayout(ws, tpl, L);
    if (theme) app.retheme(L.theme);
    // optional widgets keep following Settings
    tpl.elements.forEach((d) => { if (d.needs) { const el = elOf(d.id); if (el && !app.settings.widgets[d.needs]) el.hidden = true; } });
    placeActors();
  }
  function placeActors() {
    const st = mounted.inst.stage;
    if (!st || !tpl.stageCustom) return;
    st.list().forEach((a) => {
      const p = a.taskId && L.actors[a.taskId];
      if (p) { a.x = p.x; a.y = p.y; a.home = { x: p.x, y: p.y }; st.place(a); }
    });
  }

  /* ---------- geometry helpers (px <-> %) ---------- */
  function rectOf(el) {
    const r = el.getBoundingClientRect(), w = wsRect();
    return { x: r.left - w.left, y: r.top - w.top, w: r.width, h: r.height };
  }
  function toPct(r) { const w = wsRect(); return { x: (r.x / w.width) * 100, y: (r.y / w.height) * 100, w: (r.w / w.width) * 100, h: (r.h / w.height) * 100 }; }
  function commitGeom(id, px, setH) {
    const g = clampGeom(toPct(px));
    const e = entry(id);
    Object.assign(e, g);
    if (setH) e.hSet = true;
    else if (defOf(id).autoH && !e.hSet) e.h = g.h;
  }

  /* ---------- selection ---------- */
  function select(s) {
    sel = s;
    ws.querySelectorAll(".cz-selected").forEach((x) => x.classList.remove("cz-selected"));
    if (s && s.kind === "el") s.el.classList.add("cz-selected");
    if (s && s.kind === "actor") s.actor.el.classList.add("is-selected");
    refreshSel();
    if (s) tab = s.kind === "el" && s.def.fixed ? "theme" : tab === "layers" || tab === "theme" ? "element" : tab;
    paintInspector();
  }
  function refreshSel() {
    if (!sel) { box.hidden = true; return; }
    const el = sel.kind === "el" ? sel.el : sel.actor.el;
    if (!el.isConnected || el.hidden) { box.hidden = true; return; }
    const r = el.getBoundingClientRect();
    box.hidden = false;
    Object.assign(box.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
    const fixed = sel.kind === "actor" || (sel.def && sel.def.fixed);
    box.classList.toggle("no-resize", fixed || (sel.def && sel.def.resizable === false));
    box.classList.toggle("is-fixed", !!(sel.def && sel.def.fixed));
    const p = sel.kind === "el" ? toPct(rectOf(el)) : null;
    box.firstChild.textContent = sel.kind === "actor" ? sel.actor.name + " — drag to move" : sel.def.label + (sel.def.fixed ? " (background)" : " · " + Math.round(p.w) + "% × " + Math.round(p.h) + "%");
  }

  /* ---------- pointer: select / move / resize ---------- */
  const block = (e) => { if (!layer.contains(e.target)) { e.preventDefault(); e.stopPropagation(); } };
  ["click", "dblclick", "contextmenu", "submit", "keydown", "focusin", "wheel"].forEach((ev) => ws.addEventListener(ev, ev === "wheel" ? (() => {}) : block, true));
  ws.addEventListener("pointerover", onHover, true);
  ws.addEventListener("pointerdown", onDown, true);
  box.addEventListener("pointerdown", onHandleDown);
  function onHover(e) {
    const el = e.target.closest && e.target.closest("[data-cz]");
    if (!el || (sel && sel.el === el)) { hover.hidden = true; return; }
    const r = el.getBoundingClientRect();
    hover.hidden = false;
    Object.assign(hover.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
    hover.dataset.label = el.dataset.czLabel || "";
  }
  function onDown(e) {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const actorEl = tpl.stageCustom && e.target.closest(".tfa");
    if (actorEl && mounted.inst.stage) {
      const actor = mounted.inst.stage.get(actorEl.dataset.key);
      if (actor && actor.taskId) { select({ kind: "actor", key: actor.key, actor }); dragActor(e, actor); return; }
    }
    const el = e.target.closest("[data-cz]");
    if (!el) { select(null); return; }
    const def = defOf(el.dataset.cz);
    if (!def) return;
    select({ kind: "el", id: def.id, el, def });
    if (def.fixed) return;
    dragMove(e, el, def);
  }
  function onHandleDown(e) {
    const hd = e.target.dataset && e.target.dataset.h;
    if (!hd || !sel || sel.kind !== "el" || sel.def.fixed) {
      if (sel && sel.kind === "el" && !sel.def.fixed && e.target === box) dragMove(e, sel.el, sel.def);
      return;
    }
    e.preventDefault(); e.stopPropagation();
    resize(e, sel.el, sel.def, hd);
  }
  function guidesFor(el) {
    const w = wsRect();
    const v = [0, w.width / 2, w.width], hz = [0, w.height / 2, w.height];
    tpl.elements.forEach((d) => {
      const o = elOf(d.id);
      if (!o || o === el || o.hidden || d.fixed) return;
      const r = rectOf(o);
      v.push(r.x, r.x + r.w / 2, r.x + r.w); hz.push(r.y, r.y + r.h / 2, r.y + r.h);
    });
    return { v, hz };
  }
  function snap(val, size, lines, guide, axis) {
    let best = null;
    [[0, val], [size / 2, val + size / 2], [size, val + size]].forEach(([off, p]) => lines.forEach((l) => { const d = Math.abs(l - p); if (d <= SNAP && (!best || d < best.d)) best = { d, v: l - off, l }; }));
    if (best) { guide.hidden = false; const w = wsRect(); if (axis === "x") guide.style.left = w.left + best.l + "px"; else guide.style.top = w.top + best.l + "px"; return best.v; }
    guide.hidden = true;
    return val;
  }
  function dragMove(e, el, def) {
    const sx = e.clientX, sy = e.clientY, start = rectOf(el);
    let moved = false;
    const lines = guidesFor(el);
    const move = (ev) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      if (!moved) { moved = true; snapshot(); el.classList.add("cz-dragging"); }
      let x = start.x + dx, y = start.y + dy;
      if (!ev.altKey) { x = snap(x, start.w, lines.v, gV, "x"); y = snap(y, start.h, lines.hz, gH, "y"); } else { gV.hidden = gH.hidden = true; }
      const w = wsRect();
      x = clamp(x, -start.w + 40, w.width - 40); y = clamp(y, 0, w.height - 30);
      el.style.left = (x / w.width) * 100 + "%"; el.style.top = (y / w.height) * 100 + "%";
      refreshSel();
    };
    const up = () => {
      document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up); document.removeEventListener("pointercancel", up);
      gV.hidden = gH.hidden = true;
      el.classList.remove("cz-dragging");
      if (!moved) return;
      commitGeom(def.id, rectOf(el), false);
      live(false); refreshSel(); paintInspector();
    };
    document.addEventListener("pointermove", move); document.addEventListener("pointerup", up); document.addEventListener("pointercancel", up);
  }
  function resize(e, el, def, hd) {
    const sx = e.clientX, sy = e.clientY, s = rectOf(el), w = wsRect();
    const minW = ((def.minW || 8) / 100) * w.width, minH = ((def.minH || 4) / 100) * w.height;
    const lines = guidesFor(el);
    snapshot();
    const move = (ev) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      let { x, y, w: rw, h: rh } = s;
      if (hd.includes("e")) rw = Math.max(minW, s.w + dx);
      if (hd.includes("s")) rh = Math.max(minH, s.h + dy);
      if (hd.includes("w")) { rw = Math.max(minW, s.w - dx); x = s.x + s.w - rw; }
      if (hd.includes("n")) { rh = Math.max(minH, s.h - dy); y = s.y + s.h - rh; }
      if (ev.shiftKey && hd.length === 2) { const k = s.w / s.h; if (rw / rh > k) rw = rh * k; else rh = rw / k; if (hd.includes("w")) x = s.x + s.w - rw; if (hd.includes("n")) y = s.y + s.h - rh; }
      if (!ev.altKey) {
        if (hd.includes("e")) { const r = snap(x + rw, 0, lines.v, gV, "x"); rw = Math.max(minW, r - x); }
        if (hd.includes("s")) { const b = snap(y + rh, 0, lines.hz, gH, "y"); rh = Math.max(minH, b - y); }
      }
      Object.assign(el.style, { left: (x / w.width) * 100 + "%", top: (y / w.height) * 100 + "%", width: (rw / w.width) * 100 + "%", height: (rh / w.height) * 100 + "%", maxHeight: "" });
      refreshSel();
    };
    const up = () => {
      document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up); document.removeEventListener("pointercancel", up);
      gV.hidden = gH.hidden = true;
      commitGeom(def.id, rectOf(el), hd.includes("n") || hd.includes("s"));
      live(false); refreshSel(); paintInspector();
    };
    document.addEventListener("pointermove", move); document.addEventListener("pointerup", up); document.addEventListener("pointercancel", up);
  }
  function dragActor(e, actor) {
    const st = mounted.inst.stage;
    const sx = e.clientX, sy = e.clientY;
    let moved = false;
    const move = (ev) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
      if (!moved) { moved = true; snapshot(); }
      const r = st.el.getBoundingClientRect();
      const b = st.o.bounds;
      actor.x = clamp(((ev.clientX - r.left) / r.width) * 100, 0, 100);
      actor.y = clamp(((ev.clientY - r.top) / r.height) * 100, b.y0, b.y1);
      st.place(actor);
      refreshSel();
    };
    const up = () => {
      document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up);
      if (!moved) return;
      L.actors[actor.taskId] = { x: +actor.x.toFixed(2), y: +actor.y.toFixed(2) };
      actor.home = { x: actor.x, y: actor.y };
      paintInspector();
    };
    document.addEventListener("pointermove", move); document.addEventListener("pointerup", up);
  }

  /* ---------- keyboard ---------- */
  function onKey(e) {
    const inInsp = insp.contains(document.activeElement) && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !inInsp) { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y" && !inInsp) { e.preventDefault(); doRedo(); return; }
    if (inInsp) return;
    if (e.key === "Escape") { e.preventDefault(); if (sel) select(null); return; }
    if (!sel || sel.kind !== "el" || sel.def.fixed) return;
    const step = e.shiftKey ? 2 : 0.5;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (d) {
      e.preventDefault(); snapshot();
      const g = clampGeom(Object.assign(geomOf(sel.def, L.elements[sel.id]), {}));
      g.x += d[0]; g.y += d[1];
      if (sel.def.autoH && !(L.elements[sel.id] || {}).hSet) g.h = toPct(rectOf(sel.el)).h;
      Object.assign(entry(sel.id), clampGeom(g));
      live(false); refreshSel(); paintInspector();
    } else if ((e.key === "Delete" || e.key === "Backspace") && sel.def.hideable !== false) { e.preventDefault(); setHidden(sel.id, true); }
  }
  document.addEventListener("keydown", onKey, true);
  const onResize = () => refreshSel();
  window.addEventListener("resize", onResize);

  /* ---------- actions ---------- */
  function setHidden(id, v) { snapshot(); entry(id).hidden = v; if (v && sel && sel.id === id) select(null); live(false); paintInspector(); }
  function setZ(id, mode) {
    snapshot();
    const zs = tpl.elements.filter((d) => !d.fixed).map((d) => ({ id: d.id, z: (L.elements[d.id] && L.elements[d.id].z != null) ? L.elements[d.id].z : d.z || 1 }));
    const me = zs.find((x) => x.id === id);
    const max = Math.max(...zs.map((x) => x.z)), min = Math.min(...zs.map((x) => x.z));
    entry(id).z = clamp(mode === "front" ? max + 1 : mode === "back" ? Math.max(1, min - 1) : mode === "up" ? me.z + 1 : Math.max(1, me.z - 1), 1, 50);
    live(false); paintInspector();
  }
  function resetEl(id) { snapshot(); delete L.elements[id]; live(false); refreshSel(); paintInspector(); }
  async function resetAll() {
    if (!(await confirmDialog({ title: "Reset this layout?", message: "Every element, style and the background go back to the original " + tpl.name + " design. You can still Cancel afterwards.", ok: "Reset" }))) return;
    snapshot(); L = normalizeLayout({}); live(true); select(null);
  }
  function setStyle(id, k, v, commit = true) {
    if (commit) snapshot();
    const e = entry(id);
    e.style = Object.assign({}, e.style || {});
    if (v == null) delete e.style[k]; else e.style[k] = v;
    live(false);
  }
  function setTheme(k, v, commit = true) {
    if (commit) snapshot();
    L.theme = Object.assign({}, L.theme);
    if (v == null) delete L.theme[k]; else L.theme[k] = v;
    live(true);
  }

  /* ---------- inspector ---------- */
  let inspDrag = null;
  function paintInspector() {
    clear(insp);
    const head = h("div.cz-insp__head", null, h("span.cz-insp__grip", { html: icon("drag", 16), title: "Drag to move the inspector" }));
    const tabs = h("div.tb-seg.sm.cz-tabs");
    [["element", "Element"], ["theme", "Workspace"], ["layers", "Layers"]].forEach(([id, l]) => tabs.appendChild(h("button.tb-seg__btn", { type: "button", role: "radio", "aria-checked": String(tab === id), text: l, onclick: () => { tab = id; paintInspector(); } })));
    head.appendChild(tabs);
    insp.appendChild(head);
    const body = h("div.cz-insp__body");
    insp.appendChild(body);
    head.firstChild.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      const r = insp.getBoundingClientRect(); inspDrag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      const mv = (ev) => { insp.style.left = clamp(ev.clientX - inspDrag.dx, 8, innerWidth - r.width - 8) + "px"; insp.style.top = clamp(ev.clientY - inspDrag.dy, 60, innerHeight - 80) + "px"; insp.style.right = "auto"; };
      const up = () => { document.removeEventListener("pointermove", mv); document.removeEventListener("pointerup", up); };
      document.addEventListener("pointermove", mv); document.addEventListener("pointerup", up);
    });
    if (tab === "layers") return paintLayers(body);
    if (tab === "theme") return paintTheme(body);
    if (!sel) { body.appendChild(h("div.cz-empty", null, h("div", { html: icon("layout", 30) }), h("p", { text: "Select a part of the dashboard to edit it, or open Workspace for colours, fonts and the background." }))); return; }
    if (sel.kind === "actor") {
      const a = sel.actor;
      body.append(h("h4.cz-insp__t", { text: a.name }), h("p.cz-note", { text: "Drag this character to choose where it hangs out in the scene. It will still walk to the Town Board when its deadline is close." }),
        h("button.tb-btn.sm.ghost", { type: "button", html: icon("reset", 14) + "<span>Let it pick its own spot</span>", onclick: () => { snapshot(); delete L.actors[a.taskId]; a.home = null; select(null); toast("Spot reset — it'll wander back after you finish"); } }));
      return;
    }
    const { id, def } = sel;
    const e = L.elements[id] || {};
    const st = e.style || {};
    body.appendChild(h("h4.cz-insp__t", { text: def.label }));
    if (!def.fixed) {
      const g = geomOf(def, e);
      const num = (k, label) => {
        const inp = h("input.tb-input.cz-num", { type: "number", step: "0.5", value: (k === "h" && def.autoH && !e.hSet ? toPct(rectOf(sel.el)).h : g[k]).toFixed(1), "aria-label": label });
        inp.addEventListener("change", () => { snapshot(); const ng = Object.assign({}, geomOf(def, L.elements[id])); if (def.autoH && !(L.elements[id] || {}).hSet) ng.h = toPct(rectOf(sel.el)).h; ng[k] = Number(inp.value); Object.assign(entry(id), clampGeom(ng)); if (k === "h") entry(id).hSet = true; live(false); refreshSel(); });
        return h("label.cz-numwrap", null, h("span", { text: label }), inp);
      };
      body.appendChild(group("Position & size (%)", h("div.cz-grid4", null, num("x", "X"), num("y", "Y"), num("w", "W"), num("h", "H"))));
      body.appendChild(group("Layer", h("div.cz-row", null,
        ibtn("back", "Send to back", () => setZ(id, "back")), ibtn("chevDown", "Send backward", () => setZ(id, "down")),
        ibtn("chevUp", "Bring forward", () => setZ(id, "up")), ibtn("front", "Bring to front", () => setZ(id, "front")),
        h("span.cz-z", { text: "z " + (e.z != null ? e.z : def.z || 1) }))));
    }
    body.appendChild(group("Appearance",
      colorRow("Background", st.bg, (v, c) => setStyle(id, "bg", v, c)),
      rangeRow("Background opacity", st.bgA != null ? st.bgA : 0.85, 0, 1, 0.05, (v, c) => setStyle(id, "bgA", v, c), (v) => Math.round(v * 100) + "%"),
      colorRow("Text colour", st.color, (v, c) => setStyle(id, "color", v, c)),
      rangeRow("Corner radius", st.radius != null ? st.radius : 20, 0, 48, 1, (v, c) => setStyle(id, "radius", v, c), (v) => v + "px"),
      rangeRow("Inner spacing", st.pad != null ? st.pad : 16, 0, 48, 1, (v, c) => setStyle(id, "pad", v, c), (v) => v + "px"),
      rangeRow("Text size", st.fontScale || 1, 0.7, 1.8, 0.05, (v, c) => setStyle(id, "fontScale", v, c), (v) => Math.round(v * 100) + "%"),
      rangeRow("Element opacity", e.opacity != null ? e.opacity : 1, 0.15, 1, 0.05, (v, c) => { if (c) snapshot(); entry(id).opacity = v; live(false); }, (v) => Math.round(v * 100) + "%"),
      h("div.cz-row", null, h("span.cz-lbl", { text: "Align" }), seg([["left", "alignL"], ["center", "alignC"], ["right", "alignR"]], st.align, (v) => setStyle(id, "align", st.align === v ? null : v))),
      h("div.cz-row", null, check("Shadow", st.shadow !== false, (v) => setStyle(id, "shadow", v ? null : false)), check("Glass blur", st.blur !== false, (v) => setStyle(id, "blur", v ? null : false)))));
    const acts = h("div.cz-row.wrap");
    if (def.hideable !== false && !def.fixed) acts.appendChild(h("button.tb-btn.sm.ghost", { type: "button", html: icon("eyeOff", 14) + "<span>Hide</span>", onclick: () => setHidden(id, true) }));
    acts.appendChild(h("button.tb-btn.sm.ghost", { type: "button", html: icon("reset", 14) + "<span>Reset element</span>", onclick: () => resetEl(id) }));
    body.appendChild(acts);
  }
  function paintLayers(body) {
    body.appendChild(h("p.cz-note", { text: "Every part of this template. Hidden parts can be brought back here." }));
    const list = h("div.cz-layers");
    tpl.elements.slice().sort((a, b) => ((L.elements[b.id] || {}).z ?? b.z ?? 1) - ((L.elements[a.id] || {}).z ?? a.z ?? 1)).forEach((d) => {
      const e = L.elements[d.id] || {};
      const needsOff = d.needs && !app.settings.widgets[d.needs];
      const row = h("div.cz-layer" + (sel && sel.id === d.id ? ".on" : "") + (e.hidden ? ".off" : ""), null,
        h("button.cz-layer__name", { type: "button", disabled: !!e.hidden || needsOff, onclick: () => { const el = elOf(d.id); if (el) { select({ kind: "el", id: d.id, el, def: d }); tab = "element"; paintInspector(); } } },
          h("span", { text: d.label }), needsOff ? h("small", { text: "turned off in Settings" }) : d.fixed ? h("small", { text: "background" }) : null),
        d.hideable === false || d.fixed ? h("span.cz-layer__lock", { html: icon("lock", 14), title: "Always visible" })
          : h("button.cz-layer__eye", { type: "button", title: e.hidden ? "Show" : "Hide", "aria-label": (e.hidden ? "Show " : "Hide ") + d.label, html: icon(e.hidden ? "eyeOff" : "eye", 16), onclick: () => setHidden(d.id, !e.hidden) }));
      list.appendChild(row);
    });
    body.appendChild(list);
  }
  function paintTheme(body) {
    const t = L.theme || {};
    const fontSel = h("select.tb-input");
    Object.entries(FONTS).forEach(([k, f]) => fontSel.appendChild(h("option", { value: k, text: f.name, selected: (t.font || "default") === k })));
    fontSel.addEventListener("change", () => setTheme("font", fontSel.value === "default" ? null : fontSel.value));
    body.appendChild(h("h4.cz-insp__t", { text: "Workspace style" }));
    body.appendChild(group("Colour & type",
      colorRow("Accent colour", t.accent, (v, c) => setTheme("accent", v, c)),
      h("div.cz-row", null, h("span.cz-lbl", { text: "Font" }), fontSel),
      rangeRow("Text size", t.fontScale || 1, 0.8, 1.4, 0.05, (v, c) => setTheme("fontScale", v, c), (v) => Math.round(v * 100) + "%"),
      rangeRow("Roundness", t.radius != null ? t.radius : 14, 0, 32, 1, (v, c) => setTheme("radius", v, c), (v) => v + "px")));
    body.appendChild(group("Panels",
      colorRow("Panel colour", t.panel, (v, c) => setTheme("panel", v, c)),
      rangeRow("Panel opacity", t.panelA != null ? t.panelA : 0.85, 0.2, 1, 0.05, (v, c) => setTheme("panelA", v, c), (v) => Math.round(v * 100) + "%"),
      rangeRow("Glass blur", t.blur != null ? t.blur : 14, 0, 40, 1, (v, c) => setTheme("blur", v, c), (v) => v + "px"),
      rangeRow("Shadow strength", t.shadow != null ? t.shadow : 1, 0, 1, 0.05, (v, c) => setTheme("shadow", v, c), (v) => Math.round(v * 100) + "%")));
    body.appendChild(group("Wallpaper", h("p.cz-note", { text: "Wallpapers and designs are chosen per mode in the look library." }),
      h("button.tb-btn.sm.ghost", { type: "button", html: icon("image", 14) + "<span>Change wallpaper or design…</span>", onclick: () => { exit(false).then(() => app.openLooks()); } })));
    body.appendChild(h("div.cz-row", null, h("button.tb-btn.sm.ghost", { type: "button", html: icon("reset", 14) + "<span>Reset workspace style</span>", onclick: () => { snapshot(); L.theme = {}; live(true); paintInspector(); } })));
  }

  /* ---------- tiny control factories ---------- */
  function group(title, ...kids) { return h("div.cz-group", null, h("div.cz-group__t", { text: title }), ...kids.filter(Boolean)); }
  function ibtn(ic, title, fn) { return h("button.cz-ib", { type: "button", title, "aria-label": title, html: icon(ic, 15), onclick: fn }); }
  function check(label, on, fn) { const i = h("input", { type: "checkbox", checked: on }); i.addEventListener("change", () => fn(i.checked)); return h("label.cz-check", null, i, h("span", { text: label })); }
  function seg(opts, cur, fn) { const b = h("div.tb-seg.sm"); opts.forEach(([v, ic]) => b.appendChild(h("button.tb-seg__btn", { type: "button", role: "radio", "aria-checked": String(cur === v), "aria-label": v, html: icon(ic, 14), onclick: () => fn(v) }))); return b; }
  function colorRow(label, value, fn) {
    const inp = h("input.cz-color", { type: "color", value: validHex(value) || "#ffffff", "aria-label": label });
    let started = false;
    inp.addEventListener("input", () => { fn(inp.value, !started); started = true; });
    inp.addEventListener("change", () => { started = false; refreshSel(); });
    return h("div.cz-row", null, h("span.cz-lbl", { text: label }), inp, value ? h("button.cz-ib", { type: "button", title: "Use default", "aria-label": "Use default " + label, html: icon("x", 13), onclick: () => { fn(null, true); paintInspector(); } }) : h("span.cz-def", { text: "default" }));
  }
  function rangeRow(label, value, min, max, step, fn, fmt) {
    const out = h("span.cz-val", { text: fmt(value) });
    const r = h("input.tb-range", { type: "range", min, max, step, value, "aria-label": label });
    const paint = () => r.style.setProperty("--v", ((r.value - min) / (max - min)) * 100 + "%");
    paint();
    let started = false;
    r.addEventListener("input", () => { out.textContent = fmt(Number(r.value)); paint(); fn(Number(r.value), !started); started = true; refreshSel(); });
    r.addEventListener("change", () => { started = false; });
    return h("div.cz-range", null, h("div.cz-range__top", null, h("span.cz-lbl", { text: label }), out), r);
  }

  /* ---------- exit ---------- */
  async function exit(save) {
    document.removeEventListener("keydown", onKey, true);
    window.removeEventListener("resize", onResize);
    ["click", "dblclick", "contextmenu", "submit", "keydown", "focusin"].forEach((ev) => ws.removeEventListener(ev, block, true));
    ws.removeEventListener("pointerover", onHover, true);
    ws.removeEventListener("pointerdown", onDown, true);
    ws.querySelectorAll(".cz-selected").forEach((x) => x.classList.remove("cz-selected"));
    if (mounted.inst.stage) mounted.inst.stage.list().forEach((a) => a.el.classList.remove("is-selected"));
    layer.remove();
    ws.classList.remove("is-customizing");
    document.documentElement.classList.remove("tb-customizing");
    if (save) {
      const empty = !Object.keys(L.elements).length && !Object.keys(L.actors).length && !Object.keys(L.items).length && !Object.keys(L.theme).length;
      await Store.setLayout(tpl.id, empty ? null : L);
      app.layouts[tpl.id] = empty ? undefined : normalizeLayout(L);
      if (empty) delete app.layouts[tpl.id];
      toast("Layout saved");
    } else {
      applyLayout(ws, tpl, saved);
      app.retheme(saved.theme);
      if (mounted.inst.stage) mounted.inst.stage.list().forEach((a) => { const p = a.taskId && saved.actors[a.taskId]; if (p) { a.x = p.x; a.y = p.y; } a.home = p || a.home; mounted.inst.stage.place(a); });
      toast("Changes discarded");
    }
    app.customizing = false;
    app.syncPause ? app.syncPause() : app.director.setPaused(document.hidden);
    app.relayout();
    const refs = Object.values(app.layouts).map((x) => x && x.theme && x.theme.bg && x.theme.bg.type === "image" ? x.theme.bg.value : null).filter(Boolean);
    Store.pruneMedia(refs).catch(() => {});
    app.director.refresh(app.tasks, { silent: true });
  }

  live(false);
  paintInspector();
  toast("Customize mode — your tasks are paused while you edit the layout", { ms: 3500 });
}

/* Downscale large images so backgrounds stay light in storage. */
function shrinkImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 2560, k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.86));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("bad image")); };
    img.src = url;
  });
}
