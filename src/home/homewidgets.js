/* Homepage widgets: web search, clock, shortcut tiles, toolbar + mode switch. */
import { h, clear } from "../ui/dom.js";
import { icon } from "../ui/icons.js";
import { modal, menu, toast, popover } from "../ui/overlay.js";
import * as Store from "../core/store.js";
import { fmtTime, timeStr, pad2, uid } from "../core/util.js";
import { counts } from "../app/app.js";
import { hostOf } from "../core/schema.js";

/* ---------- web search ----------
   Chrome Web Store policy: a new tab page's search box must respect the user's own
   search settings. Searches therefore go through chrome.search.query(), which uses
   whatever default search engine the user picked in Chrome. Typed web addresses are
   simply opened. No suggestion service is contacted. */
export function webSearch(app, opt = {}) {
  const form = h("form.hs" + (opt.cls ? "." + opt.cls : ""), { role: "search", autocomplete: "off" });
  const input = h("input.hs__input", { type: "search", name: "q", placeholder: "Search or type a URL", "aria-label": "Search or type a URL", spellcheck: "false", autocomplete: "off" });
  form.append(h("span.hs__g", { html: icon("search", 19) }), input, h("button.hs__go", { type: "submit", "aria-label": "Search", title: "Search", html: icon("chevRight", 18) }));
  function go(q) {
    q = q.trim(); if (!q) return;
    const isUrl = /^https?:\/\//i.test(q) || (/^[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/.test(q) && !/\s/.test(q)) || /^localhost(:\d+)?(\/|$)/.test(q);
    if (isUrl) { location.href = /^https?:/i.test(q) ? q : (q.startsWith("localhost") ? "http://" : "https://") + q; return; }
    chrome.search.query({ text: q, disposition: "CURRENT_TAB" });
  }
  form.addEventListener("submit", (e) => { e.preventDefault(); go(input.value); });
  return { el: form, input, focus: () => input.focus(), destroy() {} };
}

/* ---------- clock + date + greeting ---------- */
export function homeClock(app, opt = {}) {
  const el = h("div.hc.hc--" + (opt.style || "clean"));
  const time = h("div.hc__time"), date = h("div.hc__date"), hello = h("div.hc__hello"), line = h("div.hc__line");
  el.append(time, date, hello, line);
  const paint = () => {
    const d = new Date(), s = app.settings.widgets;
    time.hidden = !s.clock;
    let t = s.clock24 ? pad2(d.getHours()) + ":" + pad2(d.getMinutes()) : fmtTime(timeStr(d));
    if (s.seconds) t = t.replace(/(\d+:\d+)/, "$1:" + pad2(d.getSeconds()));
    const m = /^(.*?)(\s?[AaPp]\.?[Mm]\.?)$/.exec(t);
    clear(time);
    if (m && !s.clock24) time.append(h("span.hc__hm", { text: m[1] }), h("span.hc__ap", { text: m[2].trim() }));
    else time.append(h("span.hc__hm", { text: t }));
    date.textContent = d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
    const hr = d.getHours();
    const part = hr < 5 ? "Good night" : hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening";
    hello.hidden = !s.greeting;
    hello.textContent = part + (s.userName ? ", " + s.userName : "");
    const c = counts(app.tasks);
    line.hidden = !opt.summary;
    line.textContent = c.overdue ? `${c.overdue} overdue · ${c.dueToday} due today` : c.dueToday ? `${c.dueToday} due today` : c.active ? `${c.active} active task${c.active === 1 ? "" : "s"}` : "Nothing due — enjoy your day";
  };
  paint();
  const tick = setInterval(() => { if (!document.hidden) paint(); }, 1000);
  const off = app.on("change", paint);
  return { el, destroy() { clearInterval(tick); off(); } };
}

/* ---------- shortcut tiles (your own, or Chrome's most visited) ---------- */
function faviconUrl(url, size = 64) { return chrome.runtime.getURL("/_favicon/") + "?pageUrl=" + encodeURIComponent(url) + "&size=" + size; }
export function shortcutsGrid(app, opt = {}) {
  const el = h("nav.hsc.hsc--" + (opt.style || "circle"), { "aria-label": "Shortcuts" });
  const tile = (s, editable) => {
    const a = h("a.hsc__tile", { href: s.url, title: s.title + "\n" + s.url },
      h("span.hsc__icon", null, h("img", { src: faviconUrl(s.url), alt: "", width: "28", height: "28", loading: "lazy", onerror: (e) => { e.target.replaceWith(h("b.hsc__letter", { text: (s.title || hostOf(s.url)).charAt(0).toUpperCase() })); } })),
      h("span.hsc__label", { text: s.title }));
    if (editable) {
      const more = h("button.hsc__more", { type: "button", "aria-label": "Edit shortcut " + s.title, title: "Edit or remove", html: icon("more", 14) });
      more.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); menu(more, [{ label: "Edit shortcut", icon: "edit", onClick: () => editShortcut(app, s) }, { label: "Remove", icon: "trash", danger: true, onClick: () => saveShortcuts(app, app.settings.shortcuts.filter((x) => x.id !== s.id), true) }]); });
      a.appendChild(more);
    }
    return a;
  };
  async function render() {
    clear(el);
    const mode = app.settings.widgets.shortcuts;
    el.hidden = mode === "off";
    if (mode === "off") return;
    const max = app.settings.widgets.shortcutRows * 8;
    if (mode === "top") {
      let ok = false;
      try { ok = await chrome.permissions.contains({ permissions: ["topSites"] }); } catch (e) {}
      if (!ok || !chrome.topSites) {
        el.appendChild(h("button.hsc__grant", { type: "button", text: "Show your most visited sites", onclick: async () => { try { if (await chrome.permissions.request({ permissions: ["topSites"] })) location.reload(); } catch (e) { toast("Permission was not granted."); } } }));
        return;
      }
      const top = await chrome.topSites.get();
      top.slice(0, max).forEach((s) => el.appendChild(tile({ title: s.title || hostOf(s.url), url: s.url }, false)));
      return;
    }
    app.settings.shortcuts.slice(0, max).forEach((s) => el.appendChild(tile(s, true)));
    if (app.settings.shortcuts.length < 20) el.appendChild(h("button.hsc__tile.hsc__add", { type: "button", title: "Add shortcut", onclick: () => editShortcut(app, null) }, h("span.hsc__icon", { html: icon("plus", 22) }), h("span.hsc__label", { text: "Add shortcut" })));
  }
  render();
  const off = app.on("change", (ch) => { if (ch.settings) render(); });
  return { el, destroy: off };
}
function saveShortcuts(app, list, announce) {
  app.actions.patchSettings({ shortcuts: list });
  if (announce) toast("Shortcut removed", { action: "Undo", onAction: () => app.actions.patchSettings({ shortcuts: app.settings.shortcuts }) });
}
export function editShortcut(app, s) {
  const name = h("input.tb-input", { type: "text", value: s ? s.title : "", maxlength: "40", placeholder: "Name" });
  const url = h("input.tb-input", { type: "text", value: s ? s.url : "", placeholder: "https://example.com" });
  const err = h("div.bmb__err");
  const body = h("form.bmb__form", null, h("label.bmb__field", null, h("span", { text: "Name" }), name), h("label.bmb__field", null, h("span", { text: "URL" }), url), err);
  const m = modal({ title: s ? "Edit shortcut" : "Add shortcut", size: "sm", body, actions: [{ label: "Cancel" }, { label: "Done", primary: true, onClick: () => save() }] });
  function save() {
    let u = url.value.trim();
    if (u && !/^https?:\/\//i.test(u)) u = "https://" + u;
    try { new URL(u); } catch (e) { err.textContent = "Please enter a valid URL."; return false; }
    const item = { id: s ? s.id : uid().slice(-8), title: name.value.trim() || hostOf(u), url: u };
    const list = app.settings.shortcuts.slice();
    const i = list.findIndex((x) => s && x.id === s.id);
    if (i >= 0) list[i] = item; else list.push(item);
    saveShortcuts(app, list, false);
    return true;
  }
  body.addEventListener("submit", (e) => { e.preventDefault(); if (save()) m.close(); });
  setTimeout(() => (s ? url : name).focus(), 50);
}

/* ---------- mode switch (Normal / Creative / Dashboard + ON/OFF) ---------- */
export const MODE_INFO = {
  normal: { label: "Normal", sub: "Chrome's native new tab — no TaskBuddyLab visuals", icon: "home" },
  creative: { label: "Creative", sub: "Cinematic wallpaper with lively buddies", icon: "sparkle" },
  dashboard: { label: "Dashboard", sub: "Pinned tasks, deadlines & reminders", icon: "layout" }
};
export function modeSwitch(app, opt = {}) {
  const btn = h("button.msw" + (opt.cls ? "." + opt.cls : ""), { type: "button", "aria-haspopup": "menu", title: "Switch mode" });
  const paint = () => {
    const m = MODE_INFO[app.modeId] || MODE_INFO.normal;
    clear(btn);
    btn.classList.toggle("is-off", !app.settings.power);
    btn.append(h("span.msw__dot"), h("span.msw__ic", { html: icon(m.icon, 15) }), h("span.msw__label", { text: m.label }), h("span.msw__caret", { html: icon("chevDown", 13) }));
  };
  btn.addEventListener("click", () => {
    const items = [{ heading: "Mode" }];
    Object.entries(MODE_INFO).forEach(([id, m]) => items.push({ label: m.label, hint: m.sub, icon: m.icon, checked: app.modeId === id, onClick: () => app.switchMode(id) }));
    items.push("sep", { label: app.settings.power ? "TaskBuddyLab is ON" : "TaskBuddyLab is OFF", hint: app.settings.power ? "Reminders & badge active" : "Everything paused", icon: "power", checked: app.settings.power, onClick: () => app.actions.patchSettings({ power: !app.settings.power }) });
    items.push({ label: app.settings.newTab === "chrome" ? "New tab: Chrome default" : "New tab: TaskBuddyLab", hint: "Change in Settings → Modes", icon: "globe", onClick: () => app.openSettings("modes") });
    menu(btn, items, { align: "right", cls: "msw-pop" });
  });
  paint();
  const off = app.on("change", paint);
  const off2 = app.on("mode", paint);
  return { el: btn, destroy() { off(); off2(); } };
}

/* ---------- toolbar: Google links, Chrome pages, tasks, customize, settings ---------- */
const CHROME_PAGES = [["History", "chrome://history", "history"], ["Downloads", "chrome://downloads", "download"], ["Bookmarks", "chrome://bookmarks", "bookmark"], ["Extensions", "chrome://extensions", "layers"], ["Chrome settings", "chrome://settings", "gear"], ["New incognito window", "incognito", "eyeOff"]];
export function homeToolbar(app, opt = {}) {
  const el = h("div.htb" + (opt.cls ? "." + opt.cls : ""), { role: "toolbar", "aria-label": "TaskBuddyLab toolbar" });
  const links = h("div.htb__links");
  const ms = modeSwitch(app);
  const add = h("button.htb__btn.htb__add", { type: "button", title: "New task (N)", "aria-label": "New task", html: icon("plus", 17) + "<span>New task</span>", onclick: () => app.openEditor(null) });
  const all = h("button.htb__btn", { type: "button", title: "All tasks (M)", "aria-label": "All tasks", html: icon("list", 17), onclick: () => app.openManager() });
  const look = h("button.htb__btn", { type: "button", title: "Designs & wallpapers", "aria-label": "Designs and wallpapers", html: icon("image", 17), onclick: () => app.openLooks() });
  const cz = h("button.htb__btn", { type: "button", title: "Customize this page", "aria-label": "Customize", html: icon("wand", 17), onclick: () => app.startCustomize() });
  const apps = h("button.htb__btn", { type: "button", title: "Chrome pages", "aria-label": "Chrome pages", html: icon("grid", 17) });
  apps.addEventListener("click", () => {
    const box = h("div.htb__apps");
    CHROME_PAGES.forEach(([label, url, ic]) => box.appendChild(h("button.htb__app", { type: "button", onclick: () => { pop.close(); if (url === "incognito") chrome.windows.create({ incognito: true }).catch(() => toast("Allow TaskBuddyLab in Incognito at chrome://extensions to use this.")); else chrome.tabs.update({ url }); } }, h("span", { html: icon(ic, 20) }), h("span", { text: label }))));
    const pop = popover(apps, box, { align: "right" });
  });
  const set = h("button.htb__btn", { type: "button", title: "Settings (,)", "aria-label": "Settings", html: icon("gear", 17), onclick: () => app.openSettings() });
  el.append(links, ms.el, add, all, look, cz, apps, set);
  const paint = () => {
    clear(links);
    links.hidden = !app.settings.widgets.googleLinks;
    links.append(h("a.htb__link", { href: "https://mail.google.com/", text: "Gmail" }), h("a.htb__link", { href: "https://www.google.com/imghp", text: "Images" }));
    apps.hidden = !app.settings.widgets.chromeMenu;
  };
  paint();
  const off = app.on("change", (ch) => { if (ch.settings) paint(); });
  return { el, destroy() { off(); ms.destroy(); } };
}
