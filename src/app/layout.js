/* Layout engine. Every template places its top-level blocks as absolutely
   positioned "customizable elements" ([data-cz]) inside the workspace, using
   percentage geometry so layouts adapt to any window size. Defaults come from
   the template; Customize writes overrides to storage (layouts[tpl].elements). */
import { rgba, validHex, inkFor, clamp } from "../core/util.js";

export function geomOf(def, saved) {
  const s = saved || {};
  return s.x != null ? { x: s.x, y: s.y, w: s.w, h: s.h } : Object.assign({}, def.def);
}
export function applyLayout(ws, tpl, layout) {
  const L = layout || { elements: {} };
  (tpl.elements || []).forEach((def) => {
    const el = ws.querySelector(`[data-cz="${def.id}"]`);
    if (!el) return;
    const s = L.elements[def.id] || {};
    const g = geomOf(def, s);
    el.style.left = g.x + "%";
    el.style.top = g.y + "%";
    el.style.width = g.w + "%";
    const auto = def.autoH && !s.hSet;
    el.style.height = auto ? "" : g.h + "%";
    el.style.maxHeight = auto ? (100 - g.y - 1) + "%" : "";
    el.style.zIndex = String(10 + (s.z != null ? s.z : def.z != null ? def.z : 1));
    el.hidden = !!s.hidden && def.hideable !== false;
    el.style.opacity = s.opacity != null ? String(s.opacity) : "";
    applyElStyle(el, s.style || {});
    el.dataset.czLabel = def.label;
  });
}
export function applyElStyle(el, st) {
  const set = (k, v) => { if (v == null) el.style.removeProperty(k); else el.style.setProperty(k, v); };
  const bg = validHex(st.bg);
  set("--el-bg", bg ? rgba(bg, st.bgA != null ? st.bgA : 0.9) : (st.bgA != null ? `color-mix(in srgb, var(--panel-base) ${Math.round(st.bgA * 100)}%, transparent)` : null));
  set("--el-ink", validHex(st.color) || (bg ? inkFor(bg) : null));
  set("--el-radius", st.radius != null ? st.radius + "px" : null);
  set("--el-pad", st.pad != null ? st.pad + "px" : null);
  set("--el-fs", st.fontScale != null ? String(st.fontScale) : null);
  el.style.textAlign = st.align || "";
  el.classList.toggle("cz-noshadow", st.shadow === false);
  el.classList.toggle("cz-noblur", st.blur === false);
}
/* Keep at least part of an element reachable inside the workspace. */
export function clampGeom(g, minW = 4, minH = 3) {
  const w = clamp(g.w, minW, 100), h = clamp(g.h, minH, 100);
  return { x: clamp(g.x, -w + 6, 94), y: clamp(g.y, 0, 96), w, h };
}
