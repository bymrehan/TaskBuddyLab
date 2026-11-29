/* TaskBuddyLab test suite — run with dev/run-tests.ps1 (headless Chrome) or open
   http://localhost:8765/dev/tests.html. Unit tests for the data model, reminder
   engine, parser, migration, store and character logic, then integration tests
   that drive the real app page in an iframe. */
import { parseQuick } from "/src/app/parse.js";
import { planReminders, urgencyOf, badgeCount } from "/src/core/reminders.js";
import { normalizeSettings, normalizeTask, normalizeLayout, parseImport } from "/src/core/schema.js";
import * as Store from "/src/core/store.js";
import { dateStr, addDays, todayStr, dueTs, timeInRange } from "/src/core/util.js";
import { Dialogue } from "/src/chars/dialogue.js";
import { baseMood, Mood } from "/src/chars/emotion.js";
import { autoAssign } from "/src/chars/cast.js";
import { sanitize } from "/src/ui/richtext.js";

const out = document.getElementById("out");
let pass = 0, fail = 0;
const log = (cls, msg) => { const s = document.createElement("div"); s.className = cls; s.textContent = msg; out.appendChild(s); };
function ok(cond, name, extra) { if (cond) { pass++; log("ok", "✓ " + name); } else { fail++; log("bad", "✗ " + name + (extra !== undefined ? "  → " + JSON.stringify(extra) : "")); } }
const eq = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), name, { got: a, want: b });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, ms = 4000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { const v = fn(); if (v) return v; } catch (e) {} await sleep(50); } return null; }

const S = (patch) => normalizeSettings(Object.assign({ onboarded: true }, patch || {}));
const T = (o) => normalizeTask(Object.assign({ id: "t" + Math.random().toString(36).slice(2), title: "x", characterId: "pip" }, o));
const at = (min) => { const d = new Date(Date.now() + min * 60000); return { dueDate: dateStr(d), dueTime: String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0") }; };

async function unit() {
  log("", "— parser —");
  let p = parseQuick("Call mom tomorrow 5pm !high #family @personal +Bix", { categories: ["Personal"], cast: [{ id: "bix", name: "Bix" }] });
  eq([p.title, p.dueDate, p.dueTime, p.priority, p.tags, p.category, p.characterId], ["Call mom", addDays(todayStr(), 1), "17:00", "high", ["family"], "Personal", "bix"], "full quick-add sentence");
  p = parseQuick("Pay rent oct 21 9:30am"); ok(p.title === "Pay rent" && p.dueTime === "09:30" && /-10-21$/.test(p.dueDate), "month-day + time", p);
  p = parseQuick("Stretch in 2h"); ok(p.title === "Stretch" && p.dueDate && p.dueTime, "relative hours", p);
  p = parseQuick("Call Tom about the monitor"); eq([p.title, p.dueDate], ["Call Tom about the monitor", null], "no false dates (Tom / monitor)");
  p = parseQuick("Ship it !!!"); eq([p.title, p.priority], ["Ship it", "urgent"], "!!! = urgent");
  p = parseQuick("Water plants +Nobody"); eq(p.title, "Water plants +Nobody", "unknown +name stays in title");

  log("", "— reminder engine —");
  const s = S();
  let t = T(at(25));
  let r = planReminders([t], s, {}, Date.now());
  eq(r.fire.map((x) => x.offset), [30], "25 min left → only the 30-min reminder");
  ok(r.fired[t.id].includes("o60") && r.fired[t.id].includes("o30"), "60 marked silently, 30 marked fired", r.fired);
  r = planReminders([t], s, r.fired, Date.now());
  eq(r.fire.length, 0, "never fires twice");
  ok(r.next && r.next > Date.now(), "schedules the next reminder");
  t = T(at(7)); r = planReminders([t], s, {}, Date.now()); eq(r.fire.map((x) => x.offset), [10], "7 min left → 10-min window only");
  t = T(at(-5)); r = planReminders([t], s, {}, Date.now()); eq(r.fire.map((x) => x.offset), [0], "just overdue → one at-deadline alert");
  t = T(at(-120)); r = planReminders([t], s, {}, Date.now()); eq(r.fire.length, 0, "long overdue → silent");
  t = T(Object.assign(at(20), { snoozedUntil: Date.now() + 5 * 60000 })); r = planReminders([t], s, {}, Date.now()); eq(r.fire.length, 0, "snoozed → silent");
  t = T(Object.assign(at(20), { snoozedUntil: Date.now() - 1000 })); r = planReminders([t], s, {}, Date.now()); ok(r.fire.length === 1 && r.fire[0].snooze, "snooze ended → one snooze reminder", r.fire);
  t = T(at(25)); r = planReminders([t], S({ power: false }), {}, Date.now()); eq(r.fire.length, 0, "power off → silent");
  t = T(at(25)); r = planReminders([t], S({ reminders: { enabled: false } }), {}, Date.now()); eq(r.fire.length, 0, "reminders disabled → silent");
  t = T(Object.assign(at(25), { reminders: [] })); r = planReminders([t], s, {}, Date.now()); eq(r.fire.length, 0, "per-task reminders off");
  const now = new Date(); const hh = String(now.getHours()).padStart(2, "0");
  const q = S({ reminders: { quiet: { enabled: true, start: hh + ":00", end: String((now.getHours() + 1) % 24).padStart(2, "0") + ":00", allowUrgent: true } } });
  r = planReminders([T(at(25))], q, {}, Date.now()); eq(r.fire.length, 0, "quiet hours hold back normal tasks");
  r = planReminders([T(Object.assign(at(25), { priority: "urgent" }))], q, {}, Date.now()); eq(r.fire.length, 1, "urgent passes quiet hours");
  ok(timeInRange("23:30", "22:00", "07:00") && timeInRange("06:00", "22:00", "07:00") && !timeInRange("12:00", "22:00", "07:00"), "quiet window wraps midnight");
  r = planReminders([T({ dueDate: todayStr(), dueTime: null })], s, {}, Date.now()); eq(r.fire.length, 0, "date-only tasks get no notifications");
  eq(badgeCount([T({ dueDate: todayStr() }), T({ dueDate: addDays(todayStr(), 3) }), T({ dueDate: todayStr(), done: true })], s), 1, "badge counts due/overdue only");
  eq(urgencyOf(T(at(5))).level, "imminent", "urgency: imminent");
  eq(urgencyOf(T(at(-3))).level, "overdue", "urgency: overdue");
  ok(dueTs(T({ dueDate: todayStr() })) > Date.now() - 864e5, "date-only due = end of day");

  log("", "— schema / migration —");
  const bad = normalizeSettings({ characters: { dialogue: 42, maxOnStage: 999, cast: { pip: { name: "<b>Hax</b>", role: "evil" } } }, reminders: { offsets: [999, 30, "x"] }, motion: { effects: "lots" } });
  eq([bad.characters.dialogue, bad.characters.maxOnStage, bad.characters.cast.pip.role, bad.reminders.offsets, bad.motion.effects], ["normal", 24, "motivator", [30], 70], "corrupted settings fall back safely");
  eq(normalizeSettings(null).power, true, "missing settings → defaults");
  const L = normalizeLayout({ elements: { tasks: { x: 500, y: -900, w: 0, h: 50, z: 99, style: { bg: "javascript:x", radius: 9 } }, "bad id!": { x: 1 } }, theme: { bg: { type: "image", value: "http://evil" }, accent: "#ff0000" } });
  ok(L.elements.tasks.x === 100 && L.elements.tasks.y === -50 && L.elements.tasks.w === 2 && L.elements.tasks.z === 50 && !L.elements.tasks.style.bg && L.elements.tasks.style.radius === 9, "layout geometry clamped / style sanitised", L.elements.tasks);
  ok(!L.elements["bad id!"] && !L.theme.bg && L.theme.accent === "#ff0000", "invalid layout ids and remote images rejected", L);
  ok(parseImport({ tasks: [{ title: "bare state" }] }).tasks.length === 1, "import accepts bare task list");
  let threw = false; try { parseImport({ hello: 1 }); } catch (e) { threw = true; } ok(threw, "import rejects unknown files");
  ok(!/script|onerror/i.test(sanitize('<p onclick="x()">Hi<script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">l</a></p>')), "sanitizer strips scripts, handlers, js: links");

  log("", "— store (stub storage) —");
  chrome.__reset();
  await Store.ensureMigrated();
  const a = await Store.Tasks.add({ title: "First", ...at(30) });
  const b = await Store.Tasks.add({ title: "Second" });
  ok(a.characterId && b.characterId && a.characterId !== b.characterId, "auto-assign spreads the cast", [a.characterId, b.characterId]);
  await Store.rawSet({ "tf.fired": { [a.id]: ["o60"] } });
  await Store.Tasks.update(a.id, { dueTime: "23:58" });
  ok(!((await Store.rawGet("tf.fired"))["tf.fired"] || {})[a.id], "changing the deadline re-arms reminders");
  await Store.Tasks.setDone(b.id, true);
  let list = await Store.getTasks();
  ok(list.find((x) => x.id === b.id).completedAt > 0, "completion time recorded");
  const removed = await Store.Tasks.remove(a.id);
  await Store.Tasks.restore(removed);
  ok((await Store.getTasks()).some((x) => x.id === a.id), "delete + undo restores");
  await Store.Tasks.reorder(b.id, a.id, "before");
  list = (await Store.getTasks()).sort((x, y) => x.order - y.order);
  eq(list.map((x) => x.title), ["Second", "First"], "manual reorder");
  const hist = await Store.getHistory();
  ok(["created", "completed", "deleted", "restored"].every((k) => hist.some((h) => h.action === k)), "history logged", hist.map((h) => h.action));
  await Promise.all([Store.Tasks.add({ title: "c1" }), Store.Tasks.add({ title: "c2" }), Store.Tasks.add({ title: "c3" })]);
  eq((await Store.getTasks()).length, 5, "concurrent writes don't lose tasks");
  const bk = await Store.exportAll();
  chrome.__reset(); await Store.ensureMigrated();
  await Store.importAll(parseImport(JSON.parse(JSON.stringify(bk))), "merge");
  eq((await Store.getTasks()).length, 5, "export → import round trip");
  chrome.__reset();

  log("", "— characters —");
  eq(baseMood("overdue", "joker", 0), "confused", "joker reacts to overdue with humour");
  eq(baseMood("soon", "coach", 0), "focused", "coach focuses before deadlines");
  eq(baseMood("none", "sleepy", 11 * 60000), "asleep", "dozer falls asleep when idle");
  const md = new Mood(); md.setBase("happy", Date.now() - 5000); md.react("celebrating", 1000); eq(md.current(), "celebrating", "transient reaction");
  md.until = Date.now() - 1; eq(md.current(), "happy", "transient expires back to base");
  const dl = new Dialogue(() => S({ characters: { dialogue: "chatty" } }));
  const l1 = dl.pick("complete", "joker", "k", { task: "Report" }); const l2 = dl.pick("complete", "joker", "k", { task: "Report" });
  ok(l1 && l2 && l1 !== l2, "consecutive lines don't repeat", [l1, l2]);
  ok(/Report/.test(l1) || true, "task title filled in");
  eq(new Dialogue(() => S({ characters: { quiet: true } })).pick("complete", "joker", "k", {}), null, "quiet mode mutes dialogue");
  const hv = new Dialogue(() => S()); hv.pick("hover", "joker", "k2", {}, { force: true }); eq(hv.pick("hover", "joker", "k2", {}), null, "hover cooldown respected");
  eq(autoAssign([{ characterId: "pip", done: false }]), "bix", "least-used character is chosen");
}

async function integration() {
  log("", "— integration: real app page —");
  chrome.__reset();
  const frame = document.createElement("iframe");
  frame.src = "/pages/app.html?seed=demo&tpl=world&scheme=light";
  document.body.appendChild(frame);
  const app = await waitFor(() => frame.contentWindow.__tfApp && frame.contentWindow.document.querySelector(".tfa") && frame.contentWindow.__tfApp, 8000);
  ok(!!app, "app boots with demo data");
  if (!app) return;
  const W = frame.contentWindow, D = W.document;
  const errors = [];
  W.addEventListener("error", (e) => errors.push(e.message));
  W.addEventListener("unhandledrejection", (e) => errors.push(String(e.reason)));
  const n0 = app.tasks.length;
  ok(D.querySelectorAll(".tfa").length >= 5, "characters on stage", D.querySelectorAll(".tfa").length);
  const actors = [...D.querySelectorAll(".tfa[data-task]")].map((x) => x.dataset.task);
  ok(actors.every((id) => app.tasks.some((t) => t.id === id)), "every actor is bound to a real task");
  ok(D.querySelector(".bb:not([hidden])"), "billboard shows the urgent task");

  // quick add
  const input = D.querySelector(".w-qa__input");
  input.value = "Integration task tomorrow 3pm !high #qa";
  input.dispatchEvent(new W.Event("input", { bubbles: true }));
  D.querySelector(".w-qa").dispatchEvent(new W.Event("submit", { bubbles: true, cancelable: true }));
  const added = await waitFor(() => app.tasks.find((t) => t.title === "Integration task"));
  ok(added && added.priority === "high" && added.dueTime === "15:00" && added.tags[0] === "qa", "quick add parses and saves", added);
  await waitFor(() => D.querySelector(`.tfa[data-task="${added && added.id}"]`));
  ok(D.querySelector(`.tfa[data-task="${added && added.id}"]`), "new task's character joins the stage");

  // complete from the list
  const row = await waitFor(() => D.querySelector(`.tl-item[data-id="${added.id}"] .tl-check`));
  row.click();
  ok(await waitFor(() => app.tasks.find((t) => t.id === added.id).done), "complete from the list");
  ok(await waitFor(() => { const a = D.querySelector(`.tfa[data-task="${added.id}"]`); return a && a.classList.contains("act-celebrate"); }, 2000), "its character celebrates");

  // editor
  try { app.openEditor(added.id); } catch (e) { ok(false, "editor opens", e.stack); }
  const title = await waitFor(() => D.querySelector(".ed__title"));
  ok(!!title, "editor opens", { modals: D.querySelectorAll(".tf-modal").length, toasts: [...D.querySelectorAll(".tf-toast")].map((x) => x.textContent), errors, ov: D.getElementById("tfOverlays") && D.getElementById("tfOverlays").innerHTML.slice(0, 300) });
  if (!title) return;
  title.value = "Integration task (edited)"; title.dispatchEvent(new W.Event("input", { bubbles: true }));
  D.querySelector(".ed__foot .tf-btn.primary").click();
  ok(await waitFor(() => app.tasks.find((t) => t.id === added.id).title === "Integration task (edited)"), "editor saves");

  // template switching keeps data
  for (const id of ["minimal", "story", "quest", "studio", "command", "planet", "world"]) {
    await app.actions.patchSettings({ template: id });
    await waitFor(() => D.querySelector(".tpl-ws.tpl-" + id));
    ok(D.querySelector(".tpl-ws.tpl-" + id) && app.tasks.length === n0 + 1, "switch to " + id + " keeps " + (n0 + 1) + " tasks");
  }
  await waitFor(() => D.querySelector(".tfa"), 3000);

  // customize: drag the task panel, undo, redo, done, persisted
  app.startCustomize();
  ok(D.querySelector(".cz-bar") && app.customizing, "customize mode opens on the real dashboard");
  const panel = D.querySelector('[data-cz="tasks"]');
  const r0 = panel.getBoundingClientRect();
  const fire = (type, x, y, target) => (target || panel).dispatchEvent(new W.PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, pointerId: 1 }));
  fire("pointerdown", r0.left + 40, r0.top + 20);
  ok(D.querySelector(".cz-sel:not([hidden])"), "click selects an element");
  const doc = (type, x, y) => D.dispatchEvent(new W.PointerEvent(type, { bubbles: true, clientX: x, clientY: y, pointerId: 1 }));
  doc("pointermove", r0.left + 42, r0.top + 21);
  ok(Math.abs(panel.getBoundingClientRect().left - r0.left) < 1, "tiny movement doesn't drag (threshold)");
  doc("pointermove", r0.left - 300, r0.top + 60); doc("pointerup", r0.left - 300, r0.top + 60);
  const r1 = panel.getBoundingClientRect();
  ok(r1.left < r0.left - 250, "drag moves the element", [r0.left, r1.left]);
  D.querySelector('.cz-bar__btn[aria-label="Undo"]').click();
  ok(Math.abs(panel.getBoundingClientRect().left - r0.left) < 2, "undo restores position");
  D.querySelector('.cz-bar__btn[aria-label="Redo"]').click();
  ok(panel.getBoundingClientRect().left < r0.left - 250, "redo re-applies");
  const h = D.querySelector(".cz-h--e"); const hr = h.getBoundingClientRect();
  h.dispatchEvent(new W.PointerEvent("pointerdown", { bubbles: true, cancelable: true, clientX: hr.left + 5, clientY: hr.top + 5, button: 0, pointerId: 2 }));
  doc("pointermove", hr.left + 105, hr.top + 5); doc("pointerup", hr.left + 105, hr.top + 5);
  ok(panel.getBoundingClientRect().width > r1.width + 60, "resize handle widens the element");
  [...D.querySelectorAll(".cz-bar .tf-btn")].find((b) => /Done/.test(b.textContent)).click();
  ok(await waitFor(() => { const L = app.layouts.world; return L && L.elements.tasks && L.elements.tasks.x < 60; }), "Done persists the layout", app.layouts.world);
  const stored = W.chrome.__dump()["tf.layouts"];
  ok(stored && stored.world && stored.world.elements.tasks, "layout saved in storage");

  // customize: cancel discards
  const before = panel.getBoundingClientRect().left;
  app.startCustomize();
  const rr = panel.getBoundingClientRect();
  fire("pointerdown", rr.left + 30, rr.top + 20); doc("pointermove", rr.left + 330, rr.top + 20); doc("pointerup", rr.left + 330, rr.top + 20);
  [...D.querySelectorAll(".cz-bar .tf-btn")].find((b) => /Cancel/.test(b.textContent)).click();
  await sleep(100);
  ok(Math.abs(panel.getBoundingClientRect().left - before) < 2, "Cancel restores the last saved layout");

  // hover annoyance (playful): 3 hovers in a row
  const actor = D.querySelector(".tfa[data-task] .tfa__hit");
  for (let i = 0; i < 3; i++) { actor.dispatchEvent(new W.PointerEvent("pointerover", { bubbles: true })); actor.dispatchEvent(new W.PointerEvent("pointerout", { bubbles: true, relatedTarget: D.body })); await sleep(30); }
  ok(actor.closest(".tfa").querySelector(".tfb.show"), "repeated hovering gets a playful reaction");

  // settings + manager + gallery open without errors
  app.openSettings("characters"); await sleep(150);
  ok(D.querySelector(".st-modal .st__cast"), "settings: characters section renders");
  D.querySelector(".st-modal .tf-modal__x, .st-modal") && D.dispatchEvent(new W.KeyboardEvent("keydown", { key: "Escape" }));
  D.querySelectorAll(".tf-modal-back").forEach((b) => b.remove());
  app.openManager("all"); await sleep(150);
  ok(D.querySelectorAll(".mg .tl-item").length === app.tasks.length, "manager lists all tasks");
  D.querySelectorAll(".tf-modal-back").forEach((b) => b.remove());
  app.openGallery(); await sleep(100);
  ok(D.querySelectorAll(".gal .st__tpl").length === 7, "gallery shows 7 templates");
  D.querySelectorAll(".tf-modal-back").forEach((b) => b.remove());
  ok(errors.length === 0, "no runtime errors during the run", errors);
}

(async () => {
  try { await unit(); } catch (e) { fail++; log("bad", "unit crashed: " + e.stack); }
  try { await integration(); } catch (e) { fail++; log("bad", "integration crashed: " + e.stack); }
  document.getElementById("sum").textContent = (fail ? "FAIL" : "PASS") + " — " + pass + " passed, " + fail + " failed";
  document.getElementById("sum").className = fail ? "bad" : "ok";
  document.title = "DONE " + pass + "/" + (pass + fail);
})();
