/* Looks library — choose a UI design and a wallpaper for each mode.
   Designs can be previewed live on the real homepage before keeping them. */
import { h, clear } from "./dom.js";
import { icon } from "./icons.js";
import { modal, toast, confirmDialog } from "./overlay.js";
import * as Store from "../core/store.js";
import { DESIGNS, designOf, allDesigns, isCustomId } from "../looks/designs.js";
import { FONTS } from "../core/schema.js";
import { WALLPAPERS, wallpaperOf, wallpaperArt } from "../looks/wallpapers.js";
import { CARD_STYLES } from "./cardstyles.js";
import { POPUP_STYLES } from "./popupstyles.js";
import { debounce } from "../core/util.js";

export function openLooks(app, mode = "creative") {
  // One shared look for Creative and Dashboard — a single design, wallpaper
  // and card style apply everywhere. ("creative" is the shared storage key.)
  const current = "creative";
  const body = h("div.lk");
  const m = modal({ cls: "lk-modal", size: "full", title: "Designs & wallpapers", subtitle: "One look, everywhere — the design, wallpaper and task-card style you pick here apply to both Creative mode and the Dashboard.", body: h("div", null, body) });
  const look = () => app.settings.looks[current];
  const save = (patch) => Store.patchSettings({ looks: { [current]: patch } });
  const saveDim = debounce((v) => save({ dim: v }), 250);

  function paint() {
    clear(body);
    const L = look();
    const customs = app.settings.designs || [];
    const designs = allDesigns(customs);
    {
      body.appendChild(h("h3.lk-h", { text: "Design" }));
      const grid = h("div.lk-designs");
      designs.forEach((d) => {
        const on = L.design === d.id;
        const wp = wallpaperOf(L.wallpaper) || WALLPAPERS[0];
        const mini = h("div.lk-mini.mode-home.ds-" + (d.custom ? d.baseId : d.id), { dataset: { tone: wp.tone }, style: { "--wp-accent": wp.accent } });
        mini.innerHTML = wallpaperArt(wp.id);
        mini.appendChild(h("div.lk-mini__ui", null, h("div.hc.hc--" + d.clock, null, h("div.hc__time", null, h("span.hc__hm", { text: "10:42" })), h("div.hc__date", { text: "Monday, June 8" })), h("div.hs", null, h("span.hs__g", { html: icon("search", 10) }), h("span.lk-mini__ph", { text: "Search" }))));
        const acts = h("div.lk-card__acts", null,
          h("button.tb-btn.sm.ghost", { type: "button", text: "Live preview", onclick: () => { m.close(); app.previewLookStart(current, { design: d.id }); } }),
          h("button.tb-btn.sm" + (on ? "" : ".primary"), { type: "button", disabled: on, text: on ? "In use" : "Use", onclick: async () => { await save({ design: d.id }); paint(); } }));
        if (d.custom) acts.appendChild(h("button.tb-btn.sm.ghost.danger", { type: "button", text: "Delete", onclick: async () => {
          if (!await confirmDialog({ title: "Delete this design?", message: "“" + d.name + "” will be removed. Modes using it fall back to " + designOf(d.baseId).name + ".", ok: "Delete" })) return;
          const next = customs.filter((c) => c.id !== d.id);
          const fix = {};
          ["normal", "creative"].forEach((mm) => { if ((app.settings.looks[mm] || {}).design === d.id) fix[mm] = { design: d.baseId }; });
          await Store.patchSettings(Object.assign({ designs: next }, Object.keys(fix).length ? { looks: fix } : {}));
          toast("Design deleted"); paint();
        } }));
        grid.appendChild(h("div.lk-card" + (on ? ".on" : ""), null, mini,
          h("div.lk-card__info", null, h("b", { text: d.name }), h("p", { text: d.mood })), acts));
      });
      grid.appendChild(h("button.lk-card.lk-new", { type: "button", onclick: () => openDesignCreator(app, customs, () => paint()) },
        h("span", { html: icon("plus", 22) }), h("b", { text: "Create your own" }), h("p", { text: "Pick a layout, then make it yours with colours, font and corners." })));
      body.appendChild(grid);
    }
    body.appendChild(h("h3.lk-h", { text: "Wallpaper" }));
    const wgrid = h("div.lk-walls");
    WALLPAPERS.forEach((w) => {
      const on = L.wallpaper === w.id;
      const b = h("button.lk-wall" + (on ? ".on" : ""), { type: "button", "aria-pressed": String(on), title: w.name + " — " + w.cat, onclick: async () => { await save({ wallpaper: w.id }); paint(); } });
      b.innerHTML = wallpaperArt(w.id);
      b.appendChild(h("span.lk-wall__name", null, h("b", { text: w.name }), h("small", { text: w.cat })));
      if (on) b.appendChild(h("span.lk-wall__on", { html: icon("check", 14) }));
      wgrid.appendChild(b);
    });
    const file = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp", hidden: true });
    file.addEventListener("change", async () => {
      const f = file.files && file.files[0];
      if (!f) return;
      if (f.size > 25 * 1024 * 1024) { toast("Please choose an image under 25 MB."); return; }
      try {
        const url = await shrink(f);
        const ref = await Store.putMedia(url);
        await save({ wallpaper: ref });
        const refs = Object.values(app.settings.looks).map((x) => x.wallpaper).filter((x) => /^media:/.test(x));
        Store.pruneMedia(refs.concat(ref)).catch(() => {});
        toast("Your wallpaper is set");
        paint();
      } catch (e) { toast("That image couldn't be used."); }
      file.value = "";
    });
    const custom = !wallpaperOf(L.wallpaper);
    wgrid.appendChild(h("button.lk-wall.lk-upload" + (custom ? ".on" : ""), { type: "button", onclick: () => file.click() }, h("span", { html: icon("upload", 22) }), h("b", { text: custom ? "Your image (change…)" : "Upload your own" }), file));
    body.appendChild(wgrid);
    // Floating task popup styles — third section, underneath wallpapers & themes.
    body.appendChild(h("h3.lk-h", { text: "Floating task popup styles" }));
    body.appendChild(h("p.lk-sub", { text: "The look of task cards floating on your Creative screen. Each style is a different layout — pick the one that feels right. Your cards keep their own colours; the preview uses blue." }));
    const pgrid = h("div.lk-pops");
    const curCard = (app.settings.appearance && app.settings.appearance.cardStyle) || "glass";
    CARD_STYLES.forEach((st) => {
      const on = curCard === st.id;
      const card = h("button.lk-pop", { type: "button", "aria-pressed": String(on), title: st.name + " — " + st.desc });
      const prev = h("span.lk-pop__prev.hfc__card.hcs-" + st.id, { style: { position: "relative", width: "100%", "max-width": "none", "--bg": "#bcd4ff", "--edge": "#3d7bff", "--cink": "#1e1b2e" } },
        h("span.hfc__head", null, h("span.hfc__grip", { html: "⋮⋮" }), h("span.hfc__due", { text: "Tomorrow" })),
        h("span.hfc__body", null,
          h("span.hfc__check"),
          h("span.hfc__main", null,
            h("span.hfc__title", { text: "Call Sam at 4pm" }),
            h("span.tb-pri.pri-high", { text: "HIGH" }))));
      card.appendChild(prev);
      card.appendChild(h("span.lk-pop__name", null, h("b", { text: st.name }), on ? h("span.lk-pop__on", { html: icon("check", 12) }) : null));
      card.appendChild(h("span.lk-pop__desc", { text: st.desc }));
      card.addEventListener("click", async () => { await Store.patchSettings({ appearance: { cardStyle: st.id } }); paint(); toast(st.name + " card style"); });
      pgrid.appendChild(card);
    });
    body.appendChild(pgrid);
    // Toolbar popup styles — their single home is this library.
    body.appendChild(h("h3.lk-h", { text: "Toolbar popup styles" }));
    body.appendChild(h("p.lk-sub", { text: "The look of the small popup that opens when you click the TaskBuddyLab toolbar icon. Each tile is a live miniature of that popup." }));
    const tgrid = h("div.lk-ptiles");
    const curPop = (app.settings.popup && app.settings.popup.style) || "midnight";
    POPUP_STYLES.forEach((st) => {
      const on = curPop === st.id;
      const tile = h("button.lk-ptile.pp-" + st.id + (on ? ".on" : ""), { type: "button", "aria-pressed": String(on), title: st.name + " — " + st.desc },
        h("span.lk-ptile__brand", null, h("span.lk-ptile__dot"), "TaskBuddyLab"),
        h("span.lk-ptile__task", null, h("i"), "Call Sam at 4pm", h("small", { text: "Today" })),
        h("span.lk-ptile__btn", { text: "+ New task" }),
        h("span.lk-ptile__meta", null, h("span", null, h("b", { text: st.name }), on ? h("span.lk-ptile__on", { text: " ✓" }) : null), h("span", { text: st.desc })));
      tile.addEventListener("click", async () => { await Store.patchSettings({ popup: { style: st.id } }); paint(); toast(st.name + " popup style"); });
      tgrid.appendChild(tile);
    });
    body.appendChild(tgrid);
    const r = h("input.tb-range", { type: "range", min: "0", max: "0.8", step: "0.02", value: String(L.dim), "aria-label": "Readability overlay" });
    const paintR = () => r.style.setProperty("--v", (r.value / 0.8) * 100 + "%");
    paintR();
    r.addEventListener("input", () => { paintR(); saveDim(Number(r.value)); });
    body.appendChild(h("div.lk-dim", null, h("div", null, h("b", { text: "Readability overlay" }), h("p", { text: "Softens the wallpaper behind the clock, search and panels." })), r));
  }
  paint();
  return m;
}
function shrink(file) {
  return new Promise((resolve, reject) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, 2560 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.88));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("bad image")); };
    img.src = url;
  });
}
export { designOf };

/* ---------- custom design creator ---------- */
export function openDesignCreator(app, customs, onDone) {
  const rec = { base: "lumen", accent: "#7c5cff", font: "default", radius: 16, name: "" };
  const nameIn = h("input.tb-input", { type: "text", maxlength: "32", placeholder: "My design", "aria-label": "Design name" });
  const baseSel = h("select.tb-input", { "aria-label": "Base layout" });
  DESIGNS.forEach((d) => baseSel.appendChild(h("option", { value: d.id, text: d.name + " — " + d.mood.slice(0, 42) + "…" })));
  const accentIn = h("input", { type: "color", value: rec.accent, "aria-label": "Accent colour", style: { width: "44px", height: "34px", padding: "2px", border: "1px solid var(--line)", borderRadius: "8px", background: "var(--surface-2)" } });
  const fontSel = h("select.tb-input", { "aria-label": "Font" });
  Object.entries(FONTS).forEach(([id, f]) => fontSel.appendChild(h("option", { value: id, text: f.name })));
  const radIn = h("input.tb-range", { type: "range", min: "0", max: "28", step: "2", value: String(rec.radius), "aria-label": "Corner radius" });
  const radLab = h("span", { text: rec.radius + "px" });
  const prev = h("div.lk-mini.mode-home", { style: { "--wp-accent": rec.accent, minHeight: "120px" } });
  const paintPrev = () => {
    prev.className = "lk-mini mode-home ds-" + rec.base + " ds-custom";
    prev.style.setProperty("--h-acc", rec.accent);
    const f = FONTS[rec.font];
    prev.style.setProperty("--h-font", f && f.css ? f.css : "");
    prev.style.setProperty("--h-display", f && f.css ? f.css : "");
    prev.style.setProperty("--el-radius", rec.radius + "px");
    clear(prev);
    prev.appendChild(h("div.lk-mini__ui", null, h("div.hc", null, h("div.hc__time", null, h("span.hc__hm", { text: "10:42" })), h("div.hc__date", { text: "Monday, June 8" })), h("div.hs", null, h("span.hs__g", { html: icon("search", 10) }), h("span.lk-mini__ph", { text: "Search" }))));
  };
  [baseSel, accentIn, fontSel, radIn].forEach((el) => el.addEventListener("input", () => {
    rec.base = baseSel.value; rec.accent = accentIn.value; rec.font = fontSel.value; rec.radius = Number(radIn.value);
    radLab.textContent = rec.radius + "px"; paintPrev();
  }));
  paintPrev();
  const m = modal({
    title: "Create your own design", size: "md",
    body: h("div.lk-create", null,
      h("div.lk-create__row", null, h("label", null, h("span", { text: "Name" }), nameIn)),
      h("div.lk-create__row", null, h("label", null, h("span", { text: "Layout & style" }), baseSel)),
      h("div.lk-create__row", null, h("label", null, h("span", { text: "Accent colour" }), accentIn)),
      h("div.lk-create__row", null, h("label", null, h("span", { text: "Font" }), fontSel)),
      h("div.lk-create__row", null, h("label", null, h("span", { text: "Corners" }), h("span.lk-create__rad", null, radIn, radLab))),
      h("div.lk-create__prev", null, h("span.lk-create__cap", { text: "Preview" }), prev)),
    actions: [
      { label: "Cancel" },
      { label: "Save design", primary: true, onClick: async () => {
        const id = "custom-" + Date.now().toString(36);
        const next = (customs || []).concat([{ id, name: nameIn.value.trim() || "My design", base: rec.base, accent: rec.accent, font: rec.font, radius: rec.radius }]);
        await Store.patchSettings({ designs: next });
        toast("Design saved"); m.close(); onDone && onDone();
      } }
    ]
  });
  return m;
}
