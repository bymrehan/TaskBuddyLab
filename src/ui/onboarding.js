/* First-run welcome: meet the buddies (a real animated stage), pick a mode,
   a design and wallpaper, how lively the buddies are, and what the new tab shows. */
import { h, clear } from "./dom.js";
import { icon } from "./icons.js";
import { modal } from "./overlay.js";
import { Stage } from "../chars/stage.js";
import { CAST } from "../chars/cast.js";
import { DESIGNS } from "../looks/designs.js";
import { WALLPAPERS, wallpaperArt } from "../looks/wallpapers.js";
import { MODE_INFO } from "../home/homewidgets.js";
import * as Store from "../core/store.js";

const VIBES = {
  lively: { label: "Lively", text: "Chatty buddies who cycle, fly and play a lot.", c: { dialogue: "chatty", animation: "lively", annoyance: "sassy", quiet: false } },
  balanced: { label: "Balanced", text: "Friendly and fun without getting in the way. Recommended.", c: { dialogue: "normal", animation: "normal", annoyance: "playful", quiet: false } },
  quiet: { label: "Quiet", text: "Gentle moods only — no speech bubbles.", c: { dialogue: "off", animation: "calm", annoyance: "off", quiet: true } }
};

export function openOnboarding(app, opt = {}) {
  let step = 0;
  const s0 = app.settings;
  const choice = { mode: s0.mode, design: s0.looks.creative.design, wallpaper: s0.looks.creative.wallpaper, vibe: "balanced", newTab: s0.newTab, name: s0.widgets.userName };
  const stageEl = h("div.ob__stage", null, h("div.ob__ground"));
  const body = h("div.ob__body");
  const dots = h("div.ob__dots");
  const back = h("button.tb-btn.ghost", { type: "button", text: "Back" });
  const next = h("button.tb-btn.primary", { type: "button" });
  const root = h("div.ob", null, stageEl, body, h("div.ob__foot", null, dots, h("span.tb-spacer"), h("button.tb-btn.ghost", { type: "button", text: "Skip", onclick: () => finish() }), back, next));
  const m = modal({ cls: "ob-modal", size: "lg", body: root, closable: false });
  m.el.setAttribute("aria-label", "Welcome to TaskBuddyLab");

  const stage = new Stage(stageEl, { mode: "ground", bounds: { x0: -20, x1: 120, y0: 78, y1: 92 }, depth: [0.9, 1.02], size: () => 74 });
  const actors = CAST.map((c, i) => stage.add({ key: "ob-" + c.id, charId: c.id, role: c.role, name: c.name, home: { x: -8 - i * 6, y: 84 + (i % 3) * 3 }, emotion: "happy" }));
  actors.forEach((a, i) => a.later(() => stage.moveTo(a, { x: 10 + i * 11.4, y: 82 + (i % 3) * 4 }, { run: i % 2 === 0 }).then(() => { a.face(1); a.act("wave"); }), 300 + i * 160));
  setTimeout(() => { actors[0].say("Hi! We're your new task buddies!"); actors[0].setEmotion("excited"); }, 2400);
  setTimeout(() => actors[1].say("We live on your new tab. Give each of us a task!"), 4400);

  const steps = [
    () => [h("div.ob__step", { text: "Welcome" }), h("h2", { text: "Meet your TaskBuddyLab crew" }),
      h("p", { text: "TaskBuddyLab is your new tab: search, your bookmarks bar, shortcuts, the clock — plus tasks, reminders and thirty animated buddies who live right on your wallpaper." }),
      h("p", { text: "Each task gets its own buddy. They celebrate when you finish, carry a sign when a deadline is near, and only react to what's really happening. Your tasks stay in this browser and sync privately to your other Chrome devices through your Google account." })],
    () => {
      const v = h("div.ob__vibes");
      Object.entries(MODE_INFO).forEach(([id, info]) => v.appendChild(h("button.ob__vibe" + (choice.mode === id ? ".on" : ""), { type: "button", onclick: () => { choice.mode = id; paint(); } }, h("b", { html: icon(info.icon, 16) + " " + info.label }), h("span", { text: info.sub }))));
      return [h("div.ob__step", { text: "Step 2 of 5" }), h("h2", { text: "Choose your mode" }), h("p", { text: "Switch any time from the mode button in the top corner. Your tasks are shared by all three." }), v];
    },
    () => {
      const dg = h("div.ob__choices");
      DESIGNS.forEach((d) => dg.appendChild(h("button.ob__choice" + (choice.design === d.id ? ".on" : ""), { type: "button", onclick: () => { choice.design = d.id; paint(); } }, h("b", { text: d.name }), h("span", { text: d.mood }))));
      const wg = h("div.ob__walls");
      WALLPAPERS.forEach((w) => { const b = h("button.ob__wall" + (choice.wallpaper === w.id ? ".on" : ""), { type: "button", title: w.name, "aria-label": w.name, onclick: () => { choice.wallpaper = w.id; paint(); } }); b.innerHTML = wallpaperArt(w.id); wg.appendChild(b); });
      return [h("div.ob__step", { text: "Step 3 of 5" }), h("h2", { text: "Pick a look" }), h("p", { text: "A design and a wallpaper for your Creative homepage. Browse more any time in Designs & wallpapers." }), dg, wg];
    },
    () => {
      const v = h("div.ob__vibes");
      Object.entries(VIBES).forEach(([id, x]) => v.appendChild(h("button.ob__vibe" + (choice.vibe === id ? ".on" : ""), { type: "button", onclick: () => { choice.vibe = id; paint(); } }, h("b", { text: x.label }), h("span", { text: x.text }))));
      const name = h("input.tb-input", { type: "text", maxlength: "40", value: choice.name, placeholder: "e.g. Sam" });
      name.addEventListener("input", () => { choice.name = name.value.trim(); });
      return [h("div.ob__step", { text: "Step 4 of 5" }), h("h2", { text: "How lively should they be?" }), v, h("div.ob__field", null, h("label", { text: "What should they call you? (optional)" }), name)];
    },
    () => {
      const v = h("div.ob__vibes");
      [["taskbuddy", "TaskBuddyLab new tab", "Your homepage every time you open a tab."], ["chrome", "Chrome's new tab", "Keep Chrome's page; use TaskBuddyLab from the toolbar."]].forEach(([id, l, t]) =>
        v.appendChild(h("button.ob__vibe" + (choice.newTab === id ? ".on" : ""), { type: "button", onclick: () => { choice.newTab = id; paint(); } }, h("b", { text: l }), h("span", { text: t }))));
      return [h("div.ob__step", { text: "Step 5 of 5" }), h("h2", { text: "Your new tab" }), v,
        h("p", { html: "Reminders work either way: tasks with a date <i>and</i> time get notifications (60, 30, 10, 3 and 1 minutes before, and at the deadline, by default). Press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>K</kbd> for quick add from any page." })];
    }
  ];
  function paint() {
    clear(body);
    steps[step]().forEach((n) => n && body.appendChild(n));
    clear(dots);
    steps.forEach((s, i) => dots.appendChild(h("i" + (i === step ? ".on" : ""))));
    back.hidden = step === 0;
    next.innerHTML = step === steps.length - 1 ? icon("check", 16) + "<span>Start</span>" : "<span>Next</span>" + icon("chevRight", 16);
    if (step > 0) actors[(step * 3) % actors.length].act("hop");
  }
  back.addEventListener("click", () => { step = Math.max(0, step - 1); paint(); });
  next.addEventListener("click", () => { if (step < steps.length - 1) { step++; paint(); } else finish(); });
  async function finish() {
    await Store.patchSettings({ onboarded: true, mode: choice.mode, newTab: choice.newTab, looks: { creative: { design: choice.design, wallpaper: choice.wallpaper } }, characters: VIBES[choice.vibe].c, widgets: { userName: choice.name } });
    stage.destroy();
    m.close();
    setTimeout(() => app.director.welcome(0), 900);
  }
  paint();
}
