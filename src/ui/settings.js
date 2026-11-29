/* Settings center. Every control writes straight to storage and every open
   TaskBuddyLab page updates live. */
import { h, clear } from "./dom.js";
import { icon } from "./icons.js";
import { modal, toast, confirmDialog } from "./overlay.js";
import * as Store from "../core/store.js";
import { PRIORITIES, REMINDER_CHOICES, parseImport } from "../core/schema.js";
import { CAST, ROLES } from "../chars/cast.js";
import { characterSVG, applyExpression } from "../chars/svg.js";
import { DESIGNS, designOf } from "../looks/designs.js";
import { wallpaperOf } from "../looks/wallpapers.js";
import { MODE_INFO, editShortcut } from "../home/homewidgets.js";
import { fmtDuration, debounce, ago } from "../core/util.js";
import { layoutKeyFor } from "../modes/index.js";

const SECTIONS = [
  ["modes", "Modes & new tab", "home"],
  ["looks", "Styling", "image"],
  ["customize", "Customize layout", "wand"],
  ["homepage", "Homepage elements", "search"],
  ["characters", "Characters", "users"],
  ["creative", "Creative mode", "sparkle"],
  ["reminders", "Notifications & reminders", "bell"],
  ["motion", "Animation & performance", "bolt"],
  ["tasks", "Tasks", "check"],
  ["sync", "Sync & backup", "refresh"],
  ["privacy", "Privacy & data", "shield"],
  ["about", "About", "info"]
];
function backupLabel(reason) {
  const r = String(reason || "");
  if (r === "daily") return "Daily";
  if (r === "manual") return "Made by you";
  if (r.startsWith("before-update")) return "Before update" + (r.slice(13).trim() ? " from v" + r.slice(13).trim() : "");
  return { "before-import": "Before import", "before-restore": "Before restore", "before-first-sync": "Before first sync", "before-delete-all": "Before “Delete all data”" }[r] || "Automatic";
}
const getPath = (o, path) => path.split(".").reduce((a, k) => (a == null ? a : a[k]), o);
function patchFor(path, value) { const keys = path.split("."); const out = {}; let cur = out; keys.forEach((k, i) => { if (i === keys.length - 1) cur[k] = value; else cur = cur[k] = {}; }); return out; }

export function openSettings(app, section) {
  let current = SECTIONS.some((s) => s[0] === section) ? section : "modes";
  const nav = h("nav.st__nav", { "aria-label": "Settings sections" });
  const panel = h("div.st__panel");
  const root = h("div.st", null, h("aside.st__side", null, h("div.st__brand", null, h("img", { src: "../assets/icons/logo.svg", alt: "", width: "34", height: "34" }), h("div", null, h("b", { text: "Settings" }), h("span", { text: "TaskBuddyLab · By MRehan" }))), nav), panel);
  const m = modal({ cls: "st-modal", size: "full", body: root, onClose: () => off() });
  m.el.setAttribute("aria-label", "Settings");
  const save = (path, value) => Store.patchSettings(patchFor(path, value));
  const saveSoon = debounce(save, 350);
  const S = () => app.settings;
  const row = (label, desc, control, opt = {}) => h("div.st__row" + (opt.stack ? ".stack" : ""), null, h("div.st__rowtxt", null, h("div.st__rowlbl", { text: label }), desc ? h("div.st__rowdesc", { text: desc }) : null), control);
  const toggle = (path, onChange) => { const inp = h("input", { type: "checkbox", checked: !!getPath(S(), path), "aria-label": path }); inp.addEventListener("change", () => (onChange ? onChange(inp.checked, inp) : save(path, inp.checked))); return h("label.tb-switch", null, inp, h("span")); };
  const seg = (path, options) => { const box = h("div.tb-seg", { role: "radiogroup" }); options.forEach(([v, label]) => box.appendChild(h("button.tb-seg__btn", { type: "button", role: "radio", "aria-checked": String(getPath(S(), path) === v), text: label, onclick: () => save(path, v) }))); return box; };
  const select = (path, options, cast = (x) => x) => { const sel = h("select.tb-input"); options.forEach(([v, label]) => sel.appendChild(h("option", { value: String(v), text: label, selected: String(getPath(S(), path)) === String(v) }))); sel.addEventListener("change", () => save(path, cast(sel.value))); return sel; };
  const slider = (path, min, max, step, fmt) => {
    const v = getPath(S(), path), out = h("span.st__val", { text: fmt(v) });
    const r = h("input.tb-range", { type: "range", min, max, step, value: v, "aria-label": path });
    const paint = () => r.style.setProperty("--v", ((r.value - min) / (max - min)) * 100 + "%");
    paint();
    r.addEventListener("input", () => { out.textContent = fmt(Number(r.value)); paint(); saveSoon(path, Number(r.value)); });
    return h("div.st__slider", null, r, out);
  };
  const card = (title, ...kids) => h("section.st__card", null, title ? h("h3.st__cardt", { text: title }) : null, ...kids);
  const head = (title, sub) => h("div.st__head", null, h("h2", { text: title }), sub ? h("p", { text: sub }) : null);
  const permToggle = (path, perms, label) => toggle(path, async (on, inp) => {
    if (on) { let ok = false; try { ok = await chrome.permissions.request(perms); } catch (e) { ok = false; } if (!ok) { inp.checked = false; toast(label + " needs your permission to work."); return; } }
    save(path, on);
  });

  const R = {
    modes() {
      const cards = h("div.st__modes");
      Object.entries(MODE_INFO).forEach(([id, info]) => cards.appendChild(h("button.st__mode" + (S().mode === id ? ".on" : ""), { type: "button", "aria-pressed": String(S().mode === id), onclick: () => save("mode", id) },
        h("span.st__modeic", { html: icon(info.icon, 22) }), h("b", { text: info.label }), h("span", { text: info.sub }))));
      return [head("Modes & new tab", "Three ways to use your new tab. They all share the same tasks, reminders and settings — switching never changes your data."),
        card("New tab mode", cards),
        card(null,
          row("TaskBuddyLab is on", "Off pauses the new tab, reminders and the badge. Your tasks are kept.", toggle("power")),
          row("New tab shows", "Choose Chrome's own new tab if you only want reminders and the popup.", seg("newTab", [["taskbuddy", "TaskBuddyLab"], ["chrome", "Chrome default"]])),
          row("Dashboard in its own tab", "Opens Dashboard mode without changing your new tab.", h("button.tb-btn.sm.ghost", { type: "button", html: icon("layout", 15) + "<span>Open dashboard</span>", onclick: () => chrome.tabs.create({ url: chrome.runtime.getURL("pages/app.html") + "?surface=dash" }) })),
          row("Dialogs & dashboard colours", null, seg("scheme", [["auto", "Match system"], ["light", "Light"], ["dark", "Dark"]])))];
    },
    looks() {
      const L = S().looks.creative, wp = wallpaperOf(L.wallpaper);
      const rows = [
        row("Design Library", "Design: " + designOf(L.design).name + " · Wallpaper: " + (wp ? wp.name : "your image") + " — one look, shared by Creative & Dashboard",
          h("button.tb-btn.sm.ghost", { type: "button", html: icon("image", 15) + "<span>Change</span>", onclick: () => { m.close(); app.openLooks("creative"); } }))
      ];
      return [head("Styling", "Fifty complete UI designs, fifty original cinematic wallpapers — or your own image — plus fifty task-card styles and thirty toolbar popup styles, all in the look library."),
        card(null, ...rows),
        card(null,
          row("Theme color", "Pick ONE color — the whole extension takes its backgrounds, surfaces and highlights from it. Dark and light shades are worked out automatically.",
            h("input", { type: "color", value: S().appearance.accent, "aria-label": "Accent color", style: { width: "44px", height: "30px", border: "none", background: "none", padding: "0", cursor: "pointer" },
              oninput: (e) => saveSoon("appearance.accent", e.target.value) }))),
];
    },
    customize() {
      const keys = ["creative"].flatMap((mode) => DESIGNS.map((d) => [mode + "." + d.id, MODE_INFO[mode].label + " · " + d.name])).concat([["dashboard", "Dashboard"]]).filter(([k]) => app.layouts[k]);
      return [head("Customize layout", "Move, resize, restyle and hide parts of the page — right on the real thing. Layouts are remembered per mode and design."),
        card(null, h("div.st__cz", null, h("div.st__czart", { html: icon("wand", 40) }),
          h("div", null, h("h3", { text: "Customize “" + app.currentTemplate.name + "”" }), h("p", { text: "Click any part to select it. Drag to move, pull the handles to resize, and use the inspector for colours, spacing, fonts and layers. Done saves, Cancel restores your last saved layout." }),
            h("button.tb-btn.primary.lg", { type: "button", html: icon("wand", 18) + "<span>Customize</span>", onclick: () => { m.close(); app.startCustomize(); } })))),
        card("Saved layouts", keys.length ? h("div", null, ...keys.map(([k, label]) => row(label, "Customized", h("button.tb-btn.sm.ghost", { type: "button", text: "Restore original", onclick: async () => { if (await confirmDialog({ title: "Restore " + label + "?", message: "Your custom positions and styles for this layout will be removed.", ok: "Restore" })) { await Store.setLayout(k, null); toast(label + " restored"); } } })))) : h("p.st__note", { text: "No customized layouts yet." }))];
    },
    homepage() {
      const name = h("input.tb-input", { type: "text", value: S().widgets.userName, maxlength: "40", placeholder: "Your name (optional)" });
      name.addEventListener("input", () => saveSoon("widgets.userName", name.value.trim()));
      const list = h("div.st__shortcuts");
      S().shortcuts.forEach((s) => list.appendChild(h("div.st__sc", null, h("span", { text: s.title }), h("small", { text: s.url }), h("button.tb-iconbtn.sm", { type: "button", "aria-label": "Edit " + s.title, html: icon("edit", 14), onclick: () => editShortcut(app, s) }), h("button.tb-iconbtn.sm", { type: "button", "aria-label": "Remove " + s.title, html: icon("trash", 14), onclick: () => save("shortcuts", S().shortcuts.filter((x) => x.id !== s.id)) }))));
      list.appendChild(h("button.tb-btn.sm.ghost", { type: "button", html: icon("plus", 14) + "<span>Add shortcut</span>", onclick: () => editShortcut(app, null) }));
      return [head("Homepage elements", "The browser essentials on your Normal and Creative new tab."),
        card("Search",
          row("Search bar", "Searches with your default search engine (set in Chrome's settings), or opens an address you type.", toggle("widgets.search"))),
        card("Bookmarks & shortcuts",
          row("Bookmarks bar", "Your real Chrome bookmarks, with folders, right-click actions and drag & drop.", toggle("widgets.bookmarks")),
          row("Shortcut tiles", null, (() => { const i = h("input", { type: "checkbox", checked: S().widgets.shortcuts !== "off", "aria-label": "Shortcut tiles" }); i.addEventListener("change", () => save("widgets.shortcuts", i.checked ? "custom" : "off")); return h("label.tb-switch", null, i, h("span")); })()),
          row("Tiles show", "Most visited asks for permission to read your top sites.", seg("widgets.shortcuts", [["custom", "My shortcuts"], ["top", "Most visited"]])),
          row("Rows of tiles", null, seg("widgets.shortcutRows", [[1, "1 row"], [2, "2 rows"]])),
          row("My shortcuts", null, list, { stack: true }),
          row("Gmail & Images links", null, toggle("widgets.googleLinks")),
          row("Chrome pages menu", "Quick access to History, Downloads, Bookmarks, Extensions and Settings.", toggle("widgets.chromeMenu"))),
        card("Clock & greeting",
          row("Show clock", null, toggle("widgets.clock")), row("24-hour clock", null, toggle("widgets.clock24")), row("Show seconds", null, toggle("widgets.seconds")),
          row("Greeting", null, toggle("widgets.greeting")), row("Your name", "Shown in your greeting. Never sent anywhere except your own Chrome Sync.", name)),
        card("Tasks on the homepage",
          row("Tasks panel", null, toggle("widgets.tasksPanel")),
          row("Pinned sticky notes", "Pinned tasks appear as notes you can drag around in Creative mode.", toggle("widgets.notes")),
          row("Reminder pop-ups", "Cards with a live countdown when a deadline is near.", toggle("reminders.popups")))];
    },
    characters() {
      const c = S().characters;
      const cast = h("div.st__cast");
      CAST.forEach((ch) => {
        const conf = c.cast[ch.id];
        const av = h("div.st__castav"); av.innerHTML = characterSVG({ id: ch.id }); applyExpression(av.firstChild, conf.hidden ? "sleepy" : "happy");
        const name = h("input.tb-input", { type: "text", value: conf.name, maxlength: "24", "aria-label": "Name for " + ch.name });
        name.addEventListener("input", () => { if (name.value.trim()) saveSoon("characters.cast." + ch.id + ".name", name.value.trim()); });
        const role = h("select.tb-input", { "aria-label": "Personality for " + ch.name });
        Object.values(ROLES).forEach((r) => role.appendChild(h("option", { value: r.id, text: r.name, selected: conf.role === r.id })));
        role.addEventListener("change", () => save("characters.cast." + ch.id + ".role", role.value));
        const vis = h("input", { type: "checkbox", checked: !conf.hidden, "aria-label": "Show " + ch.name });
        vis.addEventListener("change", () => save("characters.cast." + ch.id + ".hidden", !vis.checked));
        cast.appendChild(h("div.st__castrow", null, av, h("div.st__castmain", null, h("div.st__castfields", null, name, role), h("p", { text: ch.bio })), h("label.tb-switch", { title: "Show on screen" }, vis, h("span"))));
      });
      return [head("Characters", "Every task brings its own buddy to the homepage. When you have no tasks, six buddies hang out and enjoy themselves until work arrives."),
        card("Where they appear",
          row("Show characters", null, toggle("characters.enabled")),
          row("Buddy in Normal mode", "One quiet buddy in the corner, for your most urgent task.", toggle("characters.normalBuddy")),
          row("Assistant in Dashboard mode", null, toggle("characters.dashBuddy"))),
        card("Behaviour",
          row("Quiet mode", "No speech bubbles, calm motion, no annoyance.", toggle("characters.quiet")),
          row("Activity level", "How often they cycle, fly, play, race and dance.", seg("characters.animation", [["calm", "Calm"], ["normal", "Normal"], ["lively", "Lively"]])),
          row("Dialogue", null, seg("characters.dialogue", [["off", "Off"], ["rare", "Rare"], ["normal", "Normal"], ["chatty", "Chatty"]])),
          row("Annoyance when you keep hovering", null, seg("characters.annoyance", [["off", "Off"], ["gentle", "Gentle"], ["playful", "Playful"], ["sassy", "Sassy"]])),
          row("Cursor reactions", "They look toward the pointer and react to hovering.", toggle("characters.cursor")),
          row("Name tags", null, seg("characters.names", [["always", "Always"], ["hover", "On hover"], ["never", "Never"]]))),
        card("The cast", h("p.st__note", { text: "Rename buddies and choose their default personality. A task can override it in the editor. With more tasks than buddies, colour variants join in." }), cast)];
    },
    creative() {
      return [head("Creative mode", "The cinematic homepage with lively buddies."),
        card(null,
          row("Animated wallpaper", "Drifting clouds, aurora, city lights, twinkling stars.", seg("stage.ambient", [["off", "Off"], ["low", "Low"], ["normal", "Normal"]])),
          row("Deadline signs", "A buddy walks in holding a sign with the task and Done / Snooze / Open buttons.", toggle("stage.billboards")),
          row("Show signs from", null, select("stage.billboardLead", [[15, "15 minutes before"], [30, "30 minutes before"], [60, "1 hour before"], [120, "2 hours before"], [240, "4 hours before"], [1440, "1 day before"]], Number)))];
    },
    reminders() {
      const r = S().reminders;
      const chips = h("div.st__chips");
      REMINDER_CHOICES.forEach((n) => { const on = r.offsets.includes(n); chips.appendChild(h("button.tb-chipbtn" + (on ? ".on" : ""), { type: "button", "aria-pressed": String(on), text: n === 0 ? "At deadline" : fmtDuration(n * 60000, true) + " before", onclick: () => save("reminders.offsets", on ? r.offsets.filter((x) => x !== n) : r.offsets.concat(n)) })); });
      const perm = h("span.st__perm", { text: "Checking…" });
      try { chrome.notifications.getPermissionLevel((lvl) => { perm.textContent = lvl === "granted" ? "Chrome allows TaskBuddyLab notifications." : "Notifications are blocked for TaskBuddyLab in Chrome or your OS settings."; perm.classList.toggle("bad", lvl !== "granted"); }); } catch (e) { perm.textContent = ""; }
      const qs = h("input.tb-input", { type: "time", value: r.quiet.start, "aria-label": "Quiet hours start" }), qe = h("input.tb-input", { type: "time", value: r.quiet.end, "aria-label": "Quiet hours end" });
      qs.addEventListener("change", () => save("reminders.quiet.start", qs.value)); qe.addEventListener("change", () => save("reminders.quiet.end", qe.value));
      return [head("Notifications & reminders", "Reminders work in every mode — even when no TaskBuddyLab tab is open — as long as Chrome is running and notifications are allowed."),
        card("Reminders",
          row("Reminder notifications", "Only tasks with a date and time get notifications.", toggle("reminders.enabled")),
          row("Default schedule", "Each reminder fires once, inside its own window. Tasks can use their own schedule.", chips, { stack: true }),
          row("Snooze length", null, select("reminders.snooze", [[5, "5 minutes"], [10, "10 minutes"], [15, "15 minutes"], [30, "30 minutes"], [60, "1 hour"]], Number)),
          row("Keep notifications on screen", null, toggle("reminders.sticky")),
          row("Notification sound", "Uses your system's notification sound.", toggle("reminders.sound")),
          row("Toolbar badge", null, seg("reminders.badge", [["due", "Due & overdue"], ["pending", "All active"], ["off", "Off"]])),
          row("Test", null, h("div.st__inline", null, perm, h("button.tb-btn.sm.ghost", { type: "button", html: icon("bell", 15) + "<span>Send test</span>", onclick: () => chrome.runtime.sendMessage({ type: "tb.testNotification" }, (res) => { void chrome.runtime.lastError; toast(res && res.ok ? "Test notification sent" : "Couldn't show a notification — check Chrome's settings"); }) })))),
        card("Quiet hours",
          row("Quiet hours", "Notifications in this window are held back; their windows are skipped.", toggle("reminders.quiet.enabled")),
          row("From – to", null, h("div.st__inline", null, qs, h("span", { text: "to" }), qe)),
          row("Let urgent tasks through", null, toggle("reminders.quiet.allowUrgent")))];
    },
    motion() {
      return [head("Animation & performance", "Everything pauses when the tab is hidden."),
        card(null,
          row("Reduced motion", "System follows your OS setting. On: no walking, flying or bouncing.", seg("motion.reduced", [["system", "System"], ["on", "On"], ["off", "Off"]])),
          row("Distraction-free", "Buddies stay still and quiet; tasks remain fully usable.", toggle("motion.focus")),
          row("Performance mode", "Low suits older computers.", seg("motion.performance", [["auto", "Auto"], ["low", "Low"], ["balanced", "Balanced"], ["high", "High"]])))];
    },
    tasks() {
      const cats = h("div.st__chips");
      S().tasks.categories.forEach((c) => cats.appendChild(h("span.tb-tag", null, c, h("button", { type: "button", "aria-label": "Remove " + c, html: icon("x", 11), onclick: () => save("tasks.categories", S().tasks.categories.filter((x) => x !== c)) }))));
      const add = h("input.tb-input", { type: "text", placeholder: "Add category…", maxlength: "40" });
      add.addEventListener("keydown", (e) => { if (e.key === "Enter" && add.value.trim()) { save("tasks.categories", S().tasks.categories.concat(add.value.trim())); add.value = ""; } });
      cats.appendChild(add);
      return [head("Tasks", null),
        card(null,
          row("Default priority", null, seg("tasks.defaultPriority", PRIORITIES.map((p) => [p.id, p.name]))),
          row("Sort lists by", null, select("tasks.sort", [["smart", "Smart (due & priority)"], ["manual", "My order (drag)"], ["due", "Deadline"], ["priority", "Priority"], ["created", "Newest first"], ["title", "Title A–Z"]])),
          row("Auto-clear completed tasks", null, select("tasks.autoClear", [["never", "Never"], ["3h", "After 3 hours"], ["1d", "After 1 day"], ["7d", "After 7 days"]])),
          row("Confirm before deleting", "Deleting always offers Undo either way.", toggle("tasks.confirmDelete"))),
        card("Categories", cats),
        card("Quick-add shortcuts", h("p.st__note", { html: "Type naturally: <b>tomorrow 5pm</b>, <b>fri 9am</b>, <b>in 2h</b>, <b>oct 21</b>, <b>!urgent</b> / <b>!high</b> / <b>!low</b>, <b>#tag</b>, <b>@Category</b>, <b>+Pip</b>. Keys: <kbd>N</kbd> new task · <kbd>/</kbd> search · <kbd>M</kbd> all tasks · <kbd>,</kbd> settings." }))];
    },
    sync() {
      const status = h("div.st__sync", { role: "status" });
      const list = h("div.st__baks");
      const sw = h("input", { type: "checkbox", "aria-label": "Chrome Sync" });
      sw.addEventListener("change", () => chrome.runtime.sendMessage({ type: "tb.syncEnable", enabled: sw.checked }, () => void chrome.runtime.lastError));
      const syncBtn = h("button.tb-btn.sm.ghost", { type: "button", html: icon("refresh", 15) + "<span>Sync now</span>", onclick: () => {
        syncBtn.disabled = true;
        chrome.runtime.sendMessage({ type: "tb.syncNow" }, (res) => { void chrome.runtime.lastError; syncBtn.disabled = false; toast(res && res.ok ? "Sync checked" : "Couldn't reach Chrome Sync right now"); });
      } });
      const paintSync = (st) => {
        st = st || {};
        sw.checked = st.enabled !== false;
        const when = st.lastOkAt ? ago(st.lastOkAt) : "not yet";
        const lines = {
          ok: ["ok", "Synced " + when + (st.total ? " · " + st.total + " task" + (st.total === 1 ? "" : "s") + " backed up to your Google account" : "")],
          partial: ["warn", "Synced " + when + " · " + st.synced + " of " + st.total + " tasks fit in Chrome Sync (newest and open tasks first). The rest stay safe on this device — export a file backup to keep them too."],
          waiting: ["wait", st.message || "Waiting for Chrome Sync…"],
          error: ["bad", st.message || "Sync paused."],
          unavailable: ["bad", st.message || "Chrome Sync isn't available."],
          off: ["off", "Sync is off — data stays only on this device."],
          idle: ["wait", "Starting…"]
        };
        const [tone, text] = lines[st.status] || lines.idle;
        status.className = "st__sync tone-" + tone;
        status.textContent = text;
      };
      const paintBaks = async () => {
        const baks = await Store.listBackups();
        clear(list);
        if (!baks.length) { list.appendChild(h("p.st__note", { text: "The first automatic backup is made within a minute of using TaskBuddyLab." })); return; }
        baks.forEach((b) => list.appendChild(h("div.st__bak", null,
          h("div", null, h("b", { text: new Date(b.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) }),
            h("small", { text: backupLabel(b.reason) + " · " + b.count + " task" + (b.count === 1 ? "" : "s") + (b.version ? " · v" + b.version : "") })),
          h("button.tb-btn.sm.ghost", { type: "button", text: "Restore", onclick: async () => {
            if (!(await confirmDialog({ title: "Restore this backup?", message: "Your tasks, settings and layouts go back to how they were on " + new Date(b.at).toLocaleString() + ". The current state is backed up first, so you can undo this.", ok: "Restore" }))) return;
            try { const n = await Store.restoreBackup(b.key); toast("Restored " + n + " tasks"); } catch (e) { toast(e.message || "Couldn't restore that backup."); }
          } }))));
      };
      const read = () => Store.rawGet(Store.KEYS.sync).then((r) => paintSync(r[Store.KEYS.sync]));
      const watch = (ch, area) => {
        if (!document.contains(status)) { chrome.storage.onChanged.removeListener(watch); return; }
        if (area !== "local") return;
        if (ch[Store.KEYS.sync]) paintSync(ch[Store.KEYS.sync].newValue);
        if (ch[Store.KEYS.backups]) paintBaks();
      };
      chrome.storage.onChanged.addListener(watch);
      read(); paintBaks();
      return [head("Sync & backup", "Your data is kept in three places: in this Chrome profile, in automatic snapshots inside this profile, and in your Google account through Chrome Sync. Updates to TaskBuddyLab never touch it."),
        card("Chrome Sync",
          row("Sync across devices", "Tasks, notes, reminders, settings and layouts stay the same on every Chrome signed in to this Google account — add, edit or delete on one and the others follow. If this profile is ever removed, sign in to Chrome anywhere and everything comes back.", h("label.tb-switch", null, sw, h("span"))),
          row("Status", null, h("div.st__inline", null, status, syncBtn), { stack: true }),
          h("p.st__note", { html: "Needs Chrome sync to be on with <b>Extensions</b> included (Chrome → Settings → You and Google → Sync). Wallpapers you uploaded yourself stay on the device that added them." })),
        card("Automatic backups on this device",
          h("p.st__note", { text: "A full copy is saved every day, before every TaskBuddyLab update, before imports and restores, and before “Delete all data”." }),
          list,
          h("div.st__inline", null,
            h("button.tb-btn.sm.ghost", { type: "button", html: icon("download", 15) + "<span>Back up now</span>", onclick: async () => { const b = await Store.snapshotNow("manual"); toast(b ? "Backup saved" : "Nothing to back up yet"); } }),
            h("button.tb-btn.sm.ghost", { type: "button", html: icon("download", 15) + "<span>Export to a file</span>", onclick: exportBackup }),
            h("button.tb-btn.sm.danger", { type: "button", text: "Delete local backups", onclick: async () => { if (await confirmDialog({ title: "Delete all automatic backups?", message: "Only the snapshots are removed — your current tasks stay.", ok: "Delete backups", danger: true })) { await Store.deleteBackups(); toast("Backups deleted"); } } })))];
    },
    privacy() {
      const file = h("input", { type: "file", accept: "application/json,.json", hidden: true });
      file.addEventListener("change", async () => {
        const f = file.files && file.files[0];
        if (!f) return;
        try {
          const parsed = parseImport(JSON.parse(await f.text()));
          const replace = await confirmDialog({ title: "Import " + parsed.tasks.length + " tasks", message: "Merge adds tasks you don't already have. Replace swaps your whole task list for the backup's.", ok: "Replace all", cancel: "Merge" });
          const r = await Store.importAll(parsed, replace ? "replace" : "merge");
          toast("Imported " + r.added + " tasks");
        } catch (e) { toast(e.message || "That file couldn't be imported."); }
        file.value = "";
      });
      return [head("Privacy & data", "TaskBuddyLab is local-first: your data lives in this browser, plus a private copy in your own Google account through Chrome Sync (you can turn that off). No TaskBuddyLab servers, no analytics, no tracking."),
        card("Your data",
          row("Export a backup", "A JSON file with tasks, settings, layouts and history.", h("button.tb-btn.sm.ghost", { type: "button", html: icon("download", 15) + "<span>Export</span>", onclick: exportBackup })),
          row("Import a backup", "A file exported from TaskBuddyLab.", h("div", null, file, h("button.tb-btn.sm.ghost", { type: "button", html: icon("upload", 15) + "<span>Import…</span>", onclick: () => file.click() }))),
          row("Clear completed tasks", null, h("button.tb-btn.sm.ghost", { type: "button", text: "Clear completed", onclick: () => app.actions.clearCompleted() })),
          row("Reset settings", "Keeps tasks and layouts.", h("button.tb-btn.sm.ghost", { type: "button", text: "Reset", onclick: async () => { if (await confirmDialog({ title: "Reset all settings?", message: "Tasks and layouts are kept.", ok: "Reset" })) { await Store.resetSettings({ onboarded: true }); toast("Settings reset"); } } })),
          row("Delete everything", "Removes all TaskBuddyLab tasks, settings and layouts — here and, with sync on, on your other devices too.", h("button.tb-btn.sm.danger", { type: "button", text: "Delete all data", onclick: async () => { if (await confirmDialog({ title: "Delete all TaskBuddyLab data?", message: "Your tasks, settings and layouts are removed on this device and on every device synced with it. One last automatic backup is kept under Sync & backup in case you change your mind.", ok: "Delete everything", danger: true })) { await Store.wipeAll(); location.reload(); } } }))),
        card("Permissions", h("ul.st__list", null,
          h("li", { html: "<b>Storage</b> — keeps your data on this device, and (with Chrome Sync on) a private copy in your own Google account." }),
          h("li", { html: "<b>Alarms & notifications</b> — deadline reminders." }),
          h("li", { html: "<b>Bookmarks & favicons</b> — show and manage your bookmarks bar and shortcut icons. Read locally, never sent anywhere." }),
          h("li", { html: "<b>Tab groups</b> — “Open in new tab group” from the bookmarks menu." }),
          h("li", { html: "<b>New tab page</b> — shows TaskBuddyLab when you open a tab (switchable)." }),
          h("li", { html: "<b>Optional:</b> most visited sites (shortcut tiles) — only requested if you turn them on." }),
          h("li", { html: "<b>Search</b> — the search box hands your query to Chrome, which searches with your own default search engine." })),
          h("a.tb-btn.sm.ghost", { href: "privacy.html", target: "_blank", html: icon("shield", 15) + "<span>Read the privacy policy</span>" }))];
    },
    about() {
      const v = chrome.runtime.getManifest();
      return [head("About", null),
        card(null, h("div.st__about", null, h("img", { src: "../assets/icons/logo.svg", alt: "", width: "84", height: "84" }),
          h("div", null, h("h3", { text: "TaskBuddyLab" }), h("p", { text: "Version " + v.version + " · By MRehan" }), h("p", { text: "A beautiful new tab with tasks, reminders, search, bookmarks and shortcuts — and a cast of animated buddies." }),
            h("div.st__inline", null, h("a.tb-btn.sm.ghost", { href: "about.html", target: "_blank", text: "About TaskBuddyLab" }), h("a.tb-btn.sm.ghost", { href: "privacy.html", target: "_blank", text: "Privacy policy" }),
              h("button.tb-btn.sm.ghost", { type: "button", text: "Replay welcome tour", onclick: () => { m.close(); import("./onboarding.js").then((x) => x.openOnboarding(app, {})); } })))))];
    }
  };
  async function exportBackup() {
    const data = await Store.exportAll();
    const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })), download: "taskbuddylab-backup-" + new Date().toISOString().slice(0, 10) + ".json" });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast("Backup downloaded");
  }
  function paintNav() { clear(nav); SECTIONS.forEach(([id, label, ic]) => nav.appendChild(h("button.st__navbtn" + (id === current ? ".on" : ""), { type: "button", "aria-current": id === current ? "page" : null, onclick: () => { current = id; paintNav(); paint(); } }, h("span", { html: icon(ic, 17) }), h("span", { text: label })))); }
  function paint() { const sc = panel.scrollTop; clear(panel); R[current]().forEach((n) => panel.appendChild(n)); panel.scrollTop = sc; }
  const off = app.on("change", (ch) => {
    if (!ch.settings && !ch.layouts) return;
    const a = document.activeElement;
    if (a && panel.contains(a) && a.tagName === "INPUT" && /text|time|range/.test(a.type)) return;
    paint();
  });
  paintNav(); paint();
  // the dialog focuses its first button; move focus to the section actually open
  setTimeout(() => { const on = nav.querySelector(".st__navbtn.on"); if (on) on.focus({ preventScroll: true }); }, 80);
  void layoutKeyFor;
  return { close: () => m.close() };
}
