/* Overlays: toasts, popover menus, modal dialogs, confirm prompts. */
import { h, trapFocus } from "./dom.js";
import { icon } from "./icons.js";

let layer = null;
export function overlayRoot() {
  if (!layer) { layer = h("div.tb-overlays", { id: "tfOverlays" }); document.body.appendChild(layer); }
  return layer;
}

/* ---------- toasts ---------- */
let toastBox = null;
export function toast(msg, opt = {}) {
  if (!toastBox) { toastBox = h("div.tb-toasts", { role: "status", "aria-live": "polite" }); overlayRoot().appendChild(toastBox); }
  const t = h("div.tb-toast" + (opt.tone ? ".tone-" + opt.tone : ""));
  if (opt.avatar) t.appendChild(h("span.tb-toast__av", { html: opt.avatar }));
  t.appendChild(h("span.tb-toast__msg", { text: msg }));
  let timer;
  const close = () => { clearTimeout(timer); t.classList.remove("show"); setTimeout(() => t.remove(), 260); };
  if (opt.action) t.appendChild(h("button.tb-toast__act", { type: "button", text: opt.action, onclick: () => { close(); opt.onAction && opt.onAction(); } }));
  t.appendChild(h("button.tb-toast__x", { type: "button", "aria-label": "Dismiss", html: icon("x", 14), onclick: close }));
  toastBox.appendChild(t);
  while (toastBox.children.length > 4) toastBox.firstChild.remove();
  requestAnimationFrame(() => t.classList.add("show"));
  timer = setTimeout(close, opt.ms || (opt.action ? 7000 : 3200));
  return close;
}

/* ---------- popover + menu ---------- */
let openPop = null;
export function closePopover() { if (openPop) openPop(); }
export function popover(anchor, content, opt = {}) {
  closePopover();
  const pop = h("div.tb-pop" + (opt.cls ? "." + opt.cls : ""), { role: opt.role || "dialog" });
  pop.appendChild(content);
  overlayRoot().appendChild(pop);
  const place = () => {
    const r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y, width: 0, height: 0 };
    const pw = pop.offsetWidth, ph = pop.offsetHeight, vw = innerWidth, vh = innerHeight;
    let x = opt.align === "right" ? r.right - pw : opt.align === "center" ? r.left + r.width / 2 - pw / 2 : r.left;
    let y = r.bottom + 6;
    if (y + ph > vh - 8) y = Math.max(8, r.top - ph - 6);
    x = Math.max(8, Math.min(x, vw - pw - 8));
    pop.style.left = x + "px"; pop.style.top = y + "px";
  };
  place();
  requestAnimationFrame(() => pop.classList.add("show"));
  const onDown = (e) => { if (!pop.contains(e.target) && !(anchor.contains && anchor.contains(e.target))) close(); };
  const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); if (anchor.focus) anchor.focus(); } };
  setTimeout(() => { document.addEventListener("pointerdown", onDown, true); }, 0);
  document.addEventListener("keydown", onKey, true);
  window.addEventListener("resize", close);
  function close() {
    if (openPop !== close) return;
    openPop = null;
    document.removeEventListener("pointerdown", onDown, true);
    document.removeEventListener("keydown", onKey, true);
    window.removeEventListener("resize", close);
    pop.classList.remove("show");
    setTimeout(() => pop.remove(), 160);
    opt.onClose && opt.onClose();
  }
  openPop = close;
  return { el: pop, close, place };
}
/* items: [{label, icon, onClick, danger, checked, disabled, hint}] or "sep" */
export function menu(anchor, items, opt = {}) {
  const box = h("div.tb-menu", { role: "menu" });
  let pop;
  items.forEach((it) => {
    if (it === "sep") { box.appendChild(h("div.tb-menu__sep", { role: "separator" })); return; }
    if (it.heading) { box.appendChild(h("div.tb-menu__head", { text: it.heading })); return; }
    const b = h("button.tb-menu__item" + (it.danger ? ".danger" : "") + (it.checked ? ".checked" : ""), { type: "button", role: it.checked != null ? "menuitemradio" : "menuitem", "aria-checked": it.checked != null ? String(!!it.checked) : null, disabled: it.disabled });
    if (it.icon) b.appendChild(h("span.tb-menu__ic", { html: icon(it.icon, 16) }));
    else if (it.swatch) b.appendChild(h("span.tb-menu__sw", { style: { background: it.swatch } }));
    else if (it.avatar) b.appendChild(h("span.tb-menu__av", { html: it.avatar }));
    b.appendChild(h("span.tb-menu__label", { text: it.label }));
    if (it.hint) b.appendChild(h("span.tb-menu__hint", { text: it.hint }));
    if (it.checked) b.appendChild(h("span.tb-menu__check", { html: icon("check", 15) }));
    b.addEventListener("click", () => { pop.close(); it.onClick && it.onClick(); });
    box.appendChild(b);
  });
  box.addEventListener("keydown", (e) => {
    const list = [...box.querySelectorAll(".tb-menu__item:not([disabled])")];
    const i = list.indexOf(document.activeElement);
    if (e.key === "ArrowDown") { e.preventDefault(); (list[i + 1] || list[0]).focus(); }
    if (e.key === "ArrowUp") { e.preventDefault(); (list[i - 1] || list[list.length - 1]).focus(); }
  });
  pop = popover(anchor, box, Object.assign({ role: "presentation" }, opt));
  const first = box.querySelector(".tb-menu__item:not([disabled])");
  if (first && opt.focus !== false) setTimeout(() => first.focus(), 20);
  return pop;
}

/* ---------- modal ---------- */
export function modal(opt) {
  const back = h("div.tb-modal-back" + (opt.cls ? "." + opt.cls + "-back" : ""));
  const box = h("div.tb-modal" + (opt.size ? ".size-" + opt.size : "") + (opt.cls ? "." + opt.cls : ""), { role: "dialog", "aria-modal": "true", "aria-label": opt.title || "Dialog" });
  if (opt.title) {
    const head = h("div.tb-modal__head", null, h("h2.tb-modal__title", { text: opt.title }));
    if (opt.subtitle) head.appendChild(h("p.tb-modal__sub", { text: opt.subtitle }));
    if (opt.closable !== false) head.appendChild(h("button.tb-iconbtn.tb-modal__x", { type: "button", "aria-label": "Close", html: icon("x", 18), onclick: () => close() }));
    box.appendChild(head);
  }
  const body = h("div.tb-modal__body");
  if (opt.body) body.appendChild(opt.body);
  box.appendChild(body);
  if (opt.actions && opt.actions.length) {
    const foot = h("div.tb-modal__foot");
    opt.actions.forEach((a) => {
      if (a === "spacer") { foot.appendChild(h("span.tb-spacer")); return; }
      foot.appendChild(h("button.tb-btn" + (a.primary ? ".primary" : a.danger ? ".danger" : ".ghost"), { type: "button", text: a.label, onclick: () => { const r = a.onClick ? a.onClick() : undefined; if (r !== false) close(a.value); } }));
    });
    box.appendChild(foot);
  }
  back.appendChild(box);
  overlayRoot().appendChild(back);
  const release = trapFocus(box);
  requestAnimationFrame(() => back.classList.add("show"));
  let downOnBack = false;
  back.addEventListener("pointerdown", (e) => { downOnBack = e.target === back; });
  back.addEventListener("click", (e) => { if (e.target === back && downOnBack && opt.closable !== false) close(); });
  const onKey = (e) => { if (e.key === "Escape" && opt.closable !== false && !e.defaultPrevented) { e.preventDefault(); close(); } };
  box.addEventListener("keydown", onKey);
  let closed = false;
  function close(value) {
    if (closed) return;
    closed = true;
    release();
    back.classList.remove("show");
    setTimeout(() => back.remove(), 220);
    opt.onClose && opt.onClose(value);
  }
  setTimeout(() => { const f = box.querySelector("[autofocus]") || box.querySelector("input, textarea, select, .tb-btn.primary, button"); if (f) f.focus(); }, 40);
  return { el: box, body, close };
}
export function confirmDialog({ title, message, ok = "OK", cancel = "Cancel", danger = false }) {
  return new Promise((resolve) => {
    let result = false;
    modal({
      title, size: "sm", body: h("p.tb-modal__msg", { text: message }),
      actions: [{ label: cancel, onClick: () => { result = false; } }, { label: ok, primary: !danger, danger, onClick: () => { result = true; } }],
      onClose: () => resolve(result)
    });
  });
}
