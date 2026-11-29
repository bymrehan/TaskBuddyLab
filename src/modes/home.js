/* Homepage modes — Normal and Creative share one browser-style homepage:
   wallpaper → character layer → interface (bookmarks bar, toolbar, clock, Google
   search, shortcuts, tasks, pinned notes, reminders).
   • Normal: a calm, familiar new tab — static wallpaper, at most one quiet buddy.
   • Creative: cinematic, animated wallpaper and the full cast living on screen. */
import { h } from "../ui/dom.js";
import { clamp } from "../core/util.js";
import { designOf, designOfAll } from "../looks/designs.js";
import { FONTS } from "../core/schema.js";
import { wallpaperOf, wallpaperArt } from "../looks/wallpapers.js";
import { getMedia } from "../core/store.js";
import { bookmarksBar } from "../home/bookmarks.js";
import { webSearch, homeClock, shortcutsGrid, homeToolbar } from "../home/homewidgets.js";
import { tasksPanel, taskCards, floatCards, notesBoard, reminderStack } from "../home/taskwidgets.js";
import { nudges } from "../ui/billboard.js";
import { Stage } from "../chars/stage.js";
import { Choreographer } from "../chars/choreo.js";
import { sortTasks } from "../app/app.js";
import { urgencyOf, URGENCY_RANK } from "../core/reminders.js";

const LABELS = { wall: "Wallpaper", bookmarks: "Bookmarks bar", toolbar: "Toolbar", clock: "Clock & date", search: "Search", shortcuts: "Shortcuts", tasks: "Tasks", notes: "Pinned notes", reminders: "Reminder pop-ups", nudges: "Buddy messages" };
const AUTO = new Set(["toolbar", "clock", "search", "shortcuts", "reminders"]);

export function homeMode(modeId) {
  return {
    id: modeId,
    elementsFor(app) {
      const d = designOfAll(app.settings.looks[modeId].design, app.settings.designs);
      const geo = d[modeId] || d.normal;
      const els = [{ id: "wall", label: LABELS.wall, def: { x: 0, y: 0, w: 100, h: 100 }, z: 0, fixed: true, cls: "cz-scene" }];
      const creative = modeId === "creative";
      Object.keys(LABELS).forEach((id) => {
        if (id !== "wall" && geo[id]) {
          // Creative task cards float freely — their container covers the workspace.
          const def = (creative && id === "tasks") ? { x: 0, y: 0, w: 100, h: 100 } : geo[id];
          els.push({ id, label: LABELS[id], def, autoH: AUTO.has(id), z: id === "reminders" ? 4 : id === "toolbar" ? 3 : 1, needs: needsOf(id), fixed: creative && id === "tasks" });
        }
      });
      return els;
    },
    mount(ws, app, kit) {
      const look = app.settings.looks[modeId];
      const design = designOfAll(look.design, app.settings.designs);
      const wp = wallpaperOf(look.wallpaper);
      const creative = modeId === "creative";
      ws.classList.add("mode-home", "mode-" + modeId, "ds-" + (design.custom ? design.baseId : design.id));
      if (design.custom) {
        ws.classList.add("ds-custom");
        const rec = (app.settings.designs || []).find((d) => d.id === design.id);
        if (rec) {
          ws.style.setProperty("--h-acc", rec.accent);
          if (rec.font && rec.font !== "default" && FONTS[rec.font] && FONTS[rec.font].css) {
            ws.style.setProperty("--h-font", FONTS[rec.font].css);
            ws.style.setProperty("--h-display", FONTS[rec.font].css);
          }
          ws.style.setProperty("--el-radius", rec.radius + "px");
        }
      }
      ws.dataset.tone = wp ? wp.tone : "dark";
      ws.dataset.tint = wp ? wp.tint : "night";
      ws.style.setProperty("--wp-accent", wp ? wp.accent : "#ff6b57");
      const parts = [];
      const use = (w) => { parts.push(w); return w; };

      // wallpaper
      const wall = h("div.hw-wall.cz-scene", { dataset: { cz: "wall" } });
      if (wp) wall.innerHTML = wallpaperArt(wp.id);
      else getMedia(look.wallpaper).then((url) => { if (url) wall.prepend(h("div.hw-img", { style: { backgroundImage: `url("${url}")` } })); });
      wall.appendChild(h("div.hw-scrim", { style: { "--dim": String(look.dim) } }));
      wall.classList.toggle("no-ambient", !creative);
      // characters live between the wallpaper and the interface
      const layer = h("div.ch-layer");

      const bm = use(bookmarksBar(app)); bm.el.dataset.cz = "bookmarks";
      const tb = use(homeToolbar(app)); tb.el.dataset.cz = "toolbar";
      const clock = use(homeClock(app, { style: design.clock, summary: false })); clock.el.dataset.cz = "clock";
      const search = use(webSearch(app)); search.el.dataset.cz = "search";
      // Creative mode: one draggable sticky-notes board instead of separate panels.
      // (tasks panel, pinned board and shortcuts are removed here.)
      let sc = null, notes = null;
      if (!creative) {
        sc = use(shortcutsGrid(app, { style: design.tiles })); sc.el.dataset.cz = "shortcuts";
        notes = use(notesBoard(app, { free: false })); notes.el.dataset.cz = "notes";
      }
      const tasks = use(creative ? floatCards(app) : tasksPanel(app)); tasks.el.dataset.cz = "tasks";
      const rem = use(reminderStack(app, { max: creative ? 1 : 2 })); rem.el.dataset.cz = "reminders";
      const ng = use(nudges(app)); ng.el.dataset.cz = "nudges";
      ws.append(wall, layer, bm.el, tb.el, clock.el, search.el);
      if (sc) ws.append(sc.el);
      ws.append(tasks.el);
      if (notes) ws.append(notes.el);
      ws.append(rem.el, ng.el);

      // character stage + choreographer
      let stage = null, choreo = null, detach = () => {};
      const wantChars = app.settings.characters.enabled && (creative || app.settings.characters.normalBuddy);
      if (wantChars) {
        stage = new Stage(layer, { mode: "ground", bounds: { x0: -20, x1: 120, y0: 94, y1: 99 }, depth: [0.94, 1.02], size: (b) => clamp(b.h * 0.088, 50, 96), spots: {} });
        const ground = { x0: 6, x1: 94, y0: 95.4, y1: 98.4 };
        const corner = { x0: 88, x1: 95, y0: 96.5, y1: 97.5 };
        detach = app.director.attach(stage, {
          choreo: true, wander: false, label: true,
          max: creative ? 60 : 1,
          hosts: creative, hostIds: ["pip", "bix", "ori", "mochi", "fern", "tango"],
          zones: creative ? { active: ground, upcoming: ground, done: ground } : { active: corner, upcoming: corner, done: corner },
          pick: creative ? undefined : (all) => sortTasks(all.filter((t) => !t.done), "smart").sort((a, b) => URGENCY_RANK[urgencyOf(b).level] - URGENCY_RANK[urgencyOf(a).level])
        });
        choreo = new Choreographer(app, stage, layer, {
          solo: !creative,
          avoid: () => [...ws.querySelectorAll(":scope > [data-cz]:not([hidden]):not(.cz-scene)")].map((e) => e.getBoundingClientRect())
        });
        kit.registerChoreo(choreo);
        if (!document.hidden) choreo.start();
      }
      const offTone = app.on("change", (ch) => { if (ch.settings) wall.querySelector(".hw-scrim").style.setProperty("--dim", String(app.settings.looks[modeId].dim)); });
      return {
        stage,
        destroy() { offTone(); if (choreo) choreo.destroy(); detach(); parts.forEach((p) => p.destroy && p.destroy()); }
      };
    }
  };
}
function needsOf(id) {
  if (id === "shortcuts") return (s) => s.widgets.shortcuts !== "off";
  return { bookmarks: "bookmarks", search: "search", tasks: "tasksPanel", notes: "notes" }[id];
}
