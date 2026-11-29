/* Toolbar popup: quick add, what's up next, power and new-tab mode. */
import * as Store from "./core/store.js";
import { createApp, applyAppearance, counts, sortTasks } from "./app/app.js";
import { quickAdd } from "./ui/widgets.js";
import { avatarEl } from "./ui/tasklist.js";
import { h, clear } from "./ui/dom.js";
import { icon } from "./ui/icons.js";
import { fmtDue } from "./core/util.js";
import { urgencyOf } from "./core/reminders.js";
import { priorityBadge } from "./home/taskwidgets.js";

const dash = (q) => chrome.tabs.create({ url: chrome.runtime.getURL("pages/app.html") + "?surface=dash" + (q || "") }).then(() => window.close());

(async function () {
  await Store.ensureMigrated().catch(() => {});
  const app = createApp(await Store.loadAll(), { surface: "popup" });
  app.currentTemplate = { scheme: "any" };
  applyAppearance(app);
  // popup visual style
  document.body.classList.add("pp-" + (app.settings.popup && app.settings.popup.style || "midnight"));
  // The popup follows the ONE theme color picked in Settings: its accent is
  // the color itself, and the active style's background palette is hue-shifted
  // onto that color (each style keeps its own light/dark character).
  const accHex = app.settings.appearance && app.settings.appearance.accent;
  if (accHex && /^#[0-9a-f]{6}$/i.test(accHex)) {
    document.body.style.setProperty("--acc", accHex);
    const parse = (str) => {
      str = (str || "").trim();
      let r, g, b, a = 1;
      if (str[0] === "#") { const n = parseInt(str.slice(1), 16); r = n >> 16 & 255; g = n >> 8 & 255; b = n & 255; }
      else { const m = str.match(/rgba?\(([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)(?:[,/ ]+([\d.]+))?\)/); if (!m) return null; [r, g, b] = [+m[1], +m[2], +m[3]]; a = m[4] === undefined ? 1 : +m[4]; }
      r /= 255; g /= 255; b /= 255;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
      const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
      let hue = 0;
      if (d) hue = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      hue = Math.round(hue * 60); if (hue < 0) hue += 360;
      return { h: hue, s: Math.round(sat * 100), l: Math.round(l * 100), a };
    };
    const acc = parse(accHex);
    const cs = getComputedStyle(document.body);
    ["--bg", "--surface", "--line"].forEach((v) => {
      const c = parse(cs.getPropertyValue(v));
      if (c && acc) document.body.style.setProperty(v, `hsla(${acc.h} ${Math.max(c.s, 18)}% ${c.l}% / ${c.a})`);
    });
  }
  app.openEditor = (id, o) => dash(id ? "&task=" + encodeURIComponent(id) : "&view=manage");
  app.openManager = (v) => dash("&view=" + (v || "active"));
  app.director.refresh(app.tasks, { silent: true });
  const root = document.getElementById("popup");

  const power = h("input", { type: "checkbox", "aria-label": "TaskBuddyLab on or off" });
  power.addEventListener("change", () => Store.patchSettings({ power: power.checked }));
  const head = h("header.pp__head", null, h("img", { src: "../assets/icons/logo.svg", alt: "", width: "30", height: "30" }),
    h("div.pp__brand", null, h("b", { text: "TaskBuddyLab" }), h("span.pp__state")), h("span.tb-spacer"), h("label.tb-switch", { title: "Turn TaskBuddyLab on or off" }, power, h("span")));
  const qa = quickAdd(app, { placeholder: "Add a task — “Call Sam fri 4pm !high”", cls: "pp__qa" });
  const upHead = h("div.pp__sec", null, h("span", { text: "Up next" }), h("span.pp__count"));
  const up = h("div.pp__list");
  const mode = h("div.tb-seg.sm.pp__mode", { role: "radiogroup", "aria-label": "New tab mode" });
  const foot = h("footer.pp__foot", null,
    h("button.tb-btn.sm.primary", { type: "button", html: icon("list", 15) + "<span>Open dashboard</span>", onclick: () => dash("") }),
    h("button.tb-iconbtn.sm", { type: "button", title: "Settings", "aria-label": "Settings", html: icon("gear", 17), onclick: () => dash("&view=settings") }));
  root.append(head, qa.el, upHead, up, h("div.pp__row", null, h("span", { text: "Mode" }), mode), foot);

  function paint() {
    const s = app.settings;
    power.checked = s.power;
    document.body.classList.toggle("is-off", !s.power);
    head.querySelector(".pp__state").textContent = s.power ? "Reminders on" + (s.reminders.enabled ? "" : " (notifications off)") : "Switched off — no reminders";
    clear(mode);
    // Mode buttons: Normal/Creative control the New Tab experience; Dashboard opens its own tab.
    // Dashboard is never stored as the New Tab mode.
    [["normal", "Normal"], ["creative", "Creative"], ["dashboard", "Dashboard"]].forEach(([v, l]) => mode.appendChild(h("button.tb-seg__btn", { type: "button", role: "radio", "aria-checked": String(s.newTab !== "chrome" && s.mode === v), title: v === "dashboard" ? "Open the TaskBuddyLab dashboard" : "New tab shows " + l, text: l, onclick: async () => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true }).catch(() => [null]);
      const url = (tab && tab.url) || "";
      const appUrl = chrome.runtime.getURL("pages/app.html");
      const isDash = /[?&]surface=dash/.test(url);
      const isNative = url.startsWith("chrome://new-tab-page");
      const isCreative = url.startsWith(appUrl) && !isDash;
      if (v === "dashboard") {
        if (isDash) { window.close(); return; }  // already viewing dashboard — no duplicate
        dash("");
        return;
      }
      // Normal / Creative: persist as the New Tab mode, then move the current tab appropriately.
      await Store.patchSettings({ mode: v, newTab: "taskbuddy", power: true });
      if (v === "normal") {
        if (!isNative && tab && tab.id != null) chrome.tabs.update(tab.id, { url: "chrome://new-tab-page" }).catch(() => {});
      } else {
        if (isDash) chrome.tabs.create({ url: appUrl });  // dashboard stays open; creative in a new tab
        else if (!isCreative && tab && tab.id != null) chrome.tabs.update(tab.id, { url: appUrl }).catch(() => {});
      }
      window.close();
    } })));
    const c = counts(app.tasks);
    upHead.querySelector(".pp__count").textContent = c.active + " active" + (c.overdue ? " · " + c.overdue + " overdue" : "");
    clear(up);
    const next = sortTasks(app.tasks.filter((t) => !t.done), "smart").slice(0, 5);
    if (!next.length) up.appendChild(h("div.pp__empty", { text: "Nothing to do — enjoy the calm!" }));
    next.forEach((t) => {
      const u = urgencyOf(t, Date.now(), s.stage.billboardLead);
      up.appendChild(h("div.pp__item.u-" + u.level, null,
        h("button.tl-check", { type: "button", "aria-label": "Complete " + t.title, html: icon("check", 13), onclick: (e) => { e.currentTarget.closest(".pp__item").classList.add("is-done"); setTimeout(() => app.actions.setDone(t.id, true), 260); } }),
        s.characters.enabled ? avatarEl(app, t, 26) : null,
        h("button.pp__txt", { type: "button", onclick: () => app.openEditor(t.id) }, h("span.pp__title", { text: t.title }), h("span.pp__sub", null, priorityBadge(t), t.dueDate ? h("span.pp__due", { text: (u.level === "overdue" ? "Overdue · " : "") + fmtDue(t) }) : null)),
        t.dueDate && ["soon", "imminent", "overdue"].includes(u.level) ? h("button.tb-iconbtn.sm", { type: "button", title: "Snooze " + s.reminders.snooze + " min", "aria-label": "Snooze", html: icon("snooze", 15), onclick: () => app.actions.snooze(t.id) }) : null));
    });
  }
  paint();
  app.on("change", paint);
  setTimeout(() => qa.focus(), 50);
})();
