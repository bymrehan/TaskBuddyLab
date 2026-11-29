/* Main page (the new tab, and the dashboard tab). Boots data, mounts the current
   mode (Normal / Creative / Dashboard) and wires the shared overlays. */
import * as Store from "../core/store.js";
import { createApp, applyAppearance, applyTheme, reducedMotion } from "./app.js";
import { applyLayout } from "./layout.js";
import { modeOf, layoutKeyFor } from "../modes/index.js";
import { MODE_INFO } from "../home/homewidgets.js";
import { designOf } from "../looks/designs.js";
import { taskList } from "../ui/tasklist.js";
import { greeting, stats, quickAdd, navBar, viewTabs, brandMark, ring } from "../ui/widgets.js";
import { nudges, characterCard } from "../ui/billboard.js";
import { openEditor } from "../ui/editor.js";
import { openManager } from "../ui/manager.js";
import { openSettings } from "../ui/settings.js";
import { openLooks } from "../ui/looks.js";
import { openOnboarding } from "../ui/onboarding.js";
import { startCustomize } from "../customize/customize.js";
import { Stage } from "../chars/stage.js";
import { h } from "../ui/dom.js";
import { toast, closePopover } from "../ui/overlay.js";
import { icon } from "../ui/icons.js";

const params = new URLSearchParams(location.search);
const surface = params.get("surface") === "dash" ? "dash" : "newtab";

async function boot() {
  await Store.ensureMigrated().catch((e) => console.warn("[TaskBuddyLab] init", e));
  const data = await Store.loadAll();
  const app = createApp(data, { surface });
  window.__tbApp = app;
  const ws = document.getElementById("workspace");
  let mounted = null;
  const stages = new Set(), choreos = new Set();
  const kit = { taskList, greeting, stats, quickAdd, navBar, viewTabs, brandMark, ring, nudges, Stage, h, icon,
    registerStage: (s) => stages.add(s), registerChoreo: (c) => choreos.add(c) };

  // the dashboard tab always shows Dashboard; the new tab shows the chosen mode
  const forced = params.get("mode") || (surface === "dash" ? "dashboard" : null);
  app.modeOverride = ["normal", "creative", "dashboard"].includes(forced) ? forced : null;
  app.previewLook = null;     // { mode, design, wallpaper } while previewing
  Object.defineProperty(app, "modeId", { get() { return app.modeOverride || app.settings.mode; } });
  Object.defineProperty(app, "layoutKey", { get() { return layoutKeyFor(app, app.modeId); } });

  /* ---------- mounting ---------- */
  app.mountMode = async () => {
    // Normal mode has no custom UI — hand the tab to Chrome's native New Tab.
    if (app.modeId === "normal" && surface !== "dash") {
      try {
        const tab = await new Promise((res) => chrome.tabs.getCurrent((t) => res(t)));
        if (tab && tab.id != null) { chrome.tabs.update(tab.id, { url: "chrome://new-tab-page" }, () => void chrome.runtime.lastError); return; }
      } catch (e) { /* fall through to minimal fallback */ }
      // Fallback if tab API unavailable: clear page and show a redirect notice.
      ws.innerHTML = "";
      document.title = "TaskBuddyLab";
      ws.appendChild(h("div", { style: { display: "grid", placeItems: "center", height: "100vh", background: "#0a0e1e", color: "#d6e0ff", fontFamily: "system-ui" } }, "Opening Chrome's new tab…"));
      setTimeout(() => { try { location.href = "chrome://new-tab-page"; } catch (e) {} }, 800);
      return;
    }
    if (mounted) { try { mounted.inst.destroy(); } catch (e) { console.error(e); } }
    stages.clear(); choreos.clear();
    ws.innerHTML = "";
    ws.className = "tpl-ws";
    ws.removeAttribute("style");
    ["tone", "tint"].forEach((k) => delete ws.dataset[k]);
    const id = app.modeId, def = modeOf(id);
    const key = layoutKeyFor(app, id);
    const elements = def.elementsFor(app);
    const design = id === "dashboard" ? null : designOf(app.settings.looks[id].design);
    app.currentTemplate = { id: key, name: MODE_INFO[id].label + (design ? " · " + design.name : ""), elements, scheme: def.scheme || "any", stageCustom: false };
    applyAppearance(app);
    let inst;
    try { inst = def.mount(ws, app, kit) || {}; }
    catch (e) { console.error("[TaskBuddyLab] mode failed", e); if (id !== "creative") { app.modeOverride = "creative"; return app.mountMode(); } throw e; }
    mounted = { tpl: app.currentTemplate, inst, key };
    applyAppearance(app); // re-assert the theme color on the freshly mounted mode surface
    if (inst.stage) stages.add(inst.stage);
    app.relayout();
    await applyTheme(app, ws, app.layoutFor(key).theme);
    applyOptional();
    app.director.refresh(app.tasks, { silent: true });
    app.emit("mode", id);
  };
  app.relayout = (layout) => { if (mounted) { applyLayout(ws, mounted.tpl, layout || app.layoutFor(mounted.key)); applyOptional(); } };
  app.retheme = (theme) => mounted && applyTheme(app, ws, theme || app.layoutFor(mounted.key).theme);
  app.workspace = ws;
  app.mounted = () => mounted;
  function applyOptional() {
    if (!mounted) return;
    const L = app.layoutFor(mounted.key);
    mounted.tpl.elements.forEach((d) => {
      if (!d.needs) return;
      const el = ws.querySelector(`[data-cz="${d.id}"]`);
      if (!el) return;
      const on = (typeof d.needs === "function" ? d.needs(app.settings) : !!app.settings.widgets[d.needs]) && !(L.elements[d.id] && L.elements[d.id].hidden);
      el.hidden = !on;
    });
  }
  app.switchMode = async (id) => {
    const onDash = surface === "dash";
    if (id === "dashboard") {
      // Dashboard always opens as its own extension tab — never replaces the new tab.
      // If already viewing the dashboard, do nothing (no duplicate tabs).
      if (!onDash) chrome.tabs.create({ url: chrome.runtime.getURL("pages/app.html") + "?surface=dash" });
      else toast("Already viewing the dashboard");
      return;
    }
    // Normal / Creative are the two New Tab modes. Persist first.
    if (id === app.modeId && !app.modeOverride && !onDash) return;
    await Store.patchSettings({ mode: id });
    if (onDash) {
      // From the dashboard: open a new tab with the requested New Tab experience; dashboard stays open.
      const url = id === "normal" ? "chrome://new-tab-page" : chrome.runtime.getURL("pages/app.html");
      chrome.tabs.create({ url });
      toast(MODE_INFO[id].label + " opened in a new tab");
      return;
    }
    if (id === "normal") {
      // Normal mode = Chrome's native New Tab. Hand this tab back.
      toast("Normal mode — Chrome's own new tab");
      try {
        const tab = await new Promise((res) => chrome.tabs.getCurrent((t) => res(t)));
        if (tab && tab.id != null) chrome.tabs.update(tab.id, { url: "chrome://new-tab-page" }, () => void chrome.runtime.lastError);
      } catch (e) { /* stay */ }
      return;
    }
    // Creative: this tab becomes the creative homepage (boot.js will not redirect since mode is creative).
    if (app.modeOverride) app.modeOverride = id;
    await app.mountMode();
    toast(MODE_INFO[id].label + " mode");
  };

  /* ---------- live preview of a design / wallpaper ---------- */
  let previewBar = null, savedLooks = null;
  app.previewLookStart = async (mode, look) => {
    if (!savedLooks) savedLooks = JSON.parse(JSON.stringify(app.settings.looks));
    app.previewLook = { mode, look };
    app.settings.looks[mode] = Object.assign({}, app.settings.looks[mode], look);
    if (app.modeId !== mode) app.modeOverride = mode;
    await app.mountMode();
    if (previewBar) previewBar.remove();
    const d = designOf(app.settings.looks[mode].design);
    previewBar = h("div.tb-preview-bar", { role: "status" },
      h("span", { text: "Previewing " + d.name + " in " + MODE_INFO[mode].label + " mode" }),
      h("button.tb-btn.ghost.sm", { type: "button", text: "Back", onclick: () => app.previewLookEnd(false) }),
      h("button.tb-btn.primary.sm", { type: "button", text: "Use this look", onclick: () => app.previewLookEnd(true) }));
    document.body.appendChild(previewBar);
  };
  app.previewLookEnd = async (keep) => {
    const p = app.previewLook;
    app.previewLook = null;
    if (previewBar) { previewBar.remove(); previewBar = null; }
    const looks = app.settings.looks;
    app.settings.looks = savedLooks || looks;
    savedLooks = null;
    if (surface !== "dash") app.modeOverride = null;
    if (keep && p) { await Store.patchSettings({ looks: { [p.mode]: looks[p.mode] }, mode: surface === "dash" ? app.settings.mode : p.mode }); toast("Look saved"); }
    else await app.mountMode();
  };

  /* ---------- overlays ---------- */
  app.openEditor = (id, o) => { closePopover(); return openEditor(app, id, o); };
  app.openManager = (view) => { closePopover(); if (app.managerOpen) { app.managerOpen.setView(view || "active"); return app.managerOpen; } return openManager(app, view); };
  app.openSettings = (section) => { closePopover(); return openSettings(app, section); };
  app.openLooks = (mode) => { closePopover(); return openLooks(app, mode || (app.modeId === "dashboard" ? "creative" : app.modeId)); };
  app.openGallery = app.openLooks;
  app.startCustomize = () => { closePopover(); if (app.managerOpen) app.managerOpen.close(); return startCustomize(app); };
  app.openCharacter = (taskId, anchor) => { const t = app.tasks.find((x) => x.id === taskId); if (t) characterCard(app, t, anchor); };
  app.director.on("actorClick", ({ actor, task }) => { if (!app.customizing) characterCard(app, task, actor.el); });

  /* ---------- live data ---------- */
  let lastKey = layoutKeyFor(app, app.modeId) + "|" + JSON.stringify(app.settings.looks) + app.settings.characters.enabled + app.settings.characters.normalBuddy + app.settings.characters.dashBuddy;
  app.on("change", (ch) => {
    if (ch.settings) {
      const k = layoutKeyFor(app, app.modeId) + "|" + JSON.stringify(app.settings.looks) + app.settings.characters.enabled + app.settings.characters.normalBuddy + app.settings.characters.dashBuddy;
      if (k !== lastKey && !app.previewLook && !app.customizing) { lastKey = k; app.mountMode(); }
      else applyOptional();
      if (!ch.settings.power && surface === "newtab") showPowerOff();
    }
    if (ch.layouts && mounted && !app.customizing) { app.relayout(); app.retheme(); }
  });

  /* ---------- visibility: pause everything that moves ---------- */
  const syncPause = () => {
    const hidden = document.hidden;
    document.documentElement.classList.toggle("tb-paused", hidden);
    app.director.setPaused(hidden || app.customizing);
    choreos.forEach((c) => (hidden || app.customizing ? c.stop() : c.start()));
    if (!hidden) app.director.refresh(app.tasks);
  };
  app.syncPause = syncPause;
  document.addEventListener("visibilitychange", syncPause);
  setInterval(() => { if (!document.hidden) app.director.refresh(app.tasks); }, 15000);

  /* ---------- pointer: buddies look at the cursor ---------- */
  let px = 0, py = 0, pending = false;
  window.addEventListener("pointermove", (e) => {
    px = e.clientX; py = e.clientY;
    if (pending || !app.settings.characters.cursor || reducedMotion(app) || app.settings.motion.focus) return;
    pending = true;
    let done = false;
    const run = () => { if (done) return; done = true; pending = false; stages.forEach((s) => s.onPointer(px, py)); };
    requestAnimationFrame(run);
    setTimeout(run, 40);
  }, { passive: true });
  document.addEventListener("pointerleave", () => stages.forEach((s) => s.resetLook()));

  /* ---------- keyboard ---------- */
  document.addEventListener("keydown", (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const a = document.activeElement, tag = (a && a.tagName) || "";
    if (/INPUT|TEXTAREA|SELECT/.test(tag) || (a && a.isContentEditable)) return;
    if (document.querySelector(".tb-modal-back") || app.customizing) return;
    if (e.key === "n" || e.key === "N") { e.preventDefault(); app.openEditor(null); }
    else if (e.key === "/") { const q = ws.querySelector(".hs__input"); if (q) { e.preventDefault(); q.focus(); } }
    else if (e.key === "m" || e.key === "M") { e.preventDefault(); app.openManager(); }
    else if (e.key === ",") { e.preventDefault(); app.openSettings(); }
  });

  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || msg.type !== "tb.open") return;
    if (msg.task) app.openEditor(msg.task);
    else if (msg.view === "settings") app.openSettings();
    else app.openManager(msg.view || "active");
  });

  function showPowerOff() {
    if (document.querySelector(".tb-off")) return;
    document.body.appendChild(h("div.tb-off", null, h("div.tb-off__card", null,
      h("img", { src: "../assets/icons/logo.svg", alt: "", width: "56", height: "56" }),
      h("h1", { text: "TaskBuddyLab is switched off" }),
      h("p", { text: "Reminders, the badge and this page are paused. Your tasks are kept safe." }),
      h("button.tb-btn.primary", { type: "button", text: "Turn TaskBuddyLab on", onclick: async () => { await Store.patchSettings({ power: true }); location.reload(); } }))));
  }

  /* ---------- go ---------- */
  await app.mountMode();
  document.documentElement.classList.remove("booting");
  const lastOpened = data.meta.lastOpenedAt || 0;
  Store.touchMeta({ lastOpenedAt: Date.now() });
  if (!app.settings.power && surface === "newtab") showPowerOff();
  if (!app.settings.onboarded || params.get("welcome") === "1") openOnboarding(app, {});
  else app.director.welcome(lastOpened);
  if (params.get("task")) app.openEditor(params.get("task"));
  else if (params.get("view") === "settings") app.openSettings(params.get("section"));
  else if (params.get("view") === "customize") app.startCustomize();
  else if (params.get("view") === "looks") app.openLooks();
  else if (params.get("view") && params.get("view") !== "dashboard") app.openManager(params.get("view"));
  if (params.has("task") || params.has("view")) history.replaceState(null, "", location.pathname + (surface === "dash" ? "?surface=dash" : ""));
}

boot().catch((e) => {
  console.error("[TaskBuddyLab] boot failed", e);
  document.documentElement.classList.remove("booting");
  document.body.innerHTML = "";
  const box = document.createElement("div");
  box.className = "tb-fatal";
  box.textContent = "TaskBuddyLab couldn't start: " + (e && e.message ? e.message : e) + ". Your data is safe in local storage — try reloading the page.";
  document.body.appendChild(box);
});
