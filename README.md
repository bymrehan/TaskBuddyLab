# TaskBuddyLab — By MRehan (v1.1.0)

TaskBuddyLab is a Chrome extension (Manifest V3) that turns the new tab into a living homepage. It keeps the familiar browser experience — Google search, clock and date, bookmarks bar, shortcuts — on a cinematic wallpaper, and adds thirty animated buddies who live right on your screen: they walk, run, fly, cycle, dance, play, chat and celebrate, and each one looks after one of your tasks.

Underneath the characters is a complete, conventional task manager: deadlines, priorities, categories, tags, rich notes, reminders with snooze, and search.

- Local-first: all data lives in `chrome.storage.local` on your device, with a private copy synced through your own Google account (Chrome Sync). No TaskBuddyLab backend, no analytics.
- No AI API: buddy moods, dialogue and reminders come from local rules and a built-in dialogue library.
- Works offline: fonts, art and code are all bundled.

---

## 0. Data safety — read before every release

Live users have data in their browsers. An update must never lose it.

**Where data lives**

| Layer | Key(s) | What |
|---|---|---|
| `chrome.storage.local` | `tb.tasks`, `tb.settings`, `tb.layouts`, `tb.meta`, `tb.history`, `tb.fired`, `tb.ui`, `tb.media.*` | The live data (source of truth on each device). |
| `chrome.storage.local` | `tb.tombs`, `tb.stamps`, `tb.sync` | Sync bookkeeping: deletions, last-change times, this device's sync state. |
| `chrome.storage.local` | `tb.bak`, `tb.bak.<time>` | Automatic snapshots: daily (7 kept), before each update / import / restore / first sync / delete-all (8 kept). Restorable in Settings → Sync & backup. |
| `chrome.storage.sync` | `tbs.h`, `tbs.c0…` | Compressed copy of tasks + settings + layouts in the user's Google account (`src/core/sync.js`). |

**How sync works:** tasks merge by id, newest `updatedAt` wins; deletes travel as tombstones; settings/layouts: newest change wins, except that a device's first contact with the cloud takes the cloud copy (so a new laptop restores the user's setup). A fresh install waits up to 3 minutes for the cloud copy before it uploads anything, and never uploads an empty state.

**Rules for future versions**

1. Never rename or remove a `tb.*` / `tbs.*` key, and never change what a stored field means — add new fields instead.
2. Every value read from storage goes through `normalize*()` in `schema.js`; it must keep accepting every older shape (unknown design / wallpaper ids fall back, they never throw).
3. Write tasks only through `Store.Tasks.*` (it bumps `updatedAt` and writes tombstones). Settings through `patchSettings`, layouts through `setLayout*` (they stamp the change time).
4. `ensureMigrated()` may only add missing things. If a real migration is ever needed, bump `SCHEMA_VERSION`, write it as an additive step, and rely on the "before-update" snapshot the service worker takes.
5. If the cloud format must change, bump `FORMAT` in `sync.js`; older versions then show "update this device" instead of overwriting newer data.
6. Always raise `version` in `manifest.json`; keep the same extension ID (publish as an update to the same Web Store item).

---

## 1. Install (load unpacked)

1. Open `chrome://extensions` and turn on **Developer mode** (top right).
2. Click **Load unpacked** and pick the `TaskBuddyLab` folder — the one that contains `manifest.json`.
3. A welcome tab opens with onboarding. After that, every new tab shows your homepage, and the toolbar icon opens the quick-add popup (`Alt+Shift+K`).

Requires Chrome 116 or newer.

## 2. The three modes

Every new tab shows one of three modes. All three share the same tasks, reminders and settings — switching never touches your data.

**Normal** — a clean, familiar new tab. Google search bar, clock and date, bookmarks bar, shortcut tiles and a calm wallpaper. At most one quiet buddy keeps you company (optional). Task reminders and notifications keep working.

**Creative** — the cinematic mode. Original wallpapers, thirty UI designs (or your own creation), and the full cast of buddies living on your screen: strolling, sprinting, cycling, skating, flying, dancing, leapfrogging, chatting, racing, celebrating your finished tasks, and carrying signs when a deadline is near. Each task appears as its own individual card. Buddies never cover the search bar or controls — they walk around them. When you open a new tab they greet you by name and brief you on your tasks.

**Dashboard** — the simple productivity view. One clean sequential task list with filter chips (All, Pending, Upcoming, Overdue, Completed), task search and quick-add. No characters, no clutter — just your tasks in order, with the clock and date on top.

## 3. Using TaskBuddyLab

**Adding tasks.** Type naturally in any quick-add box:
`Call mom tomorrow 5pm !high #family` → title, due tomorrow 17:00, High priority, tag. Understands `today`, `tonight`, `tomorrow`, weekdays, `next week`, `in 2h` / `in 30 min` / `in 3 days`, `oct 21`, `5pm`, `17:30`, `noon`, `morning`, `evening`, `!urgent`/`!!!`, `!high`/`!!`, `!low`. A live preview shows what was understood. The pencil button opens the full editor.

**Editor.** Title, rich notes (headings, lists with Tab nesting and markdown shortcuts, colours, links, 30-step undo), deadline with quick picks, priority, category, tags, buddy and personality, per-task reminder schedule (default / custom / off), colour, pin, complete, duplicate, delete (with Undo). Autosaves.

**Reminders.** Tasks with a date and time get notifications — by default 60, 30, 10, 3 and 1 minutes before and at the deadline (choices: 24h, 4h, 2h, 60, 30, 15, 10, 5, 3, 1, at the deadline), configurable globally and per task. Each reminder fires once and only inside its own window. Notifications have **Complete** and **Snooze** buttons and are voiced by the task's buddy. Quiet hours hold reminders back (urgent tasks can be let through). The toolbar badge counts due/overdue tasks. Only the master **TaskBuddyLab is on** switch stops reminders — switching modes never does.

**Deadline signs.** When a deadline is near, the task's buddy walks in holding a sign with a live countdown and **Done / Snooze / Open / Dismiss** buttons. Dismissing hides it until the task becomes more urgent.

**Keyboard.** `N` new task · `/` quick add · `M` all tasks · `,` settings.

### Designs & wallpapers (toolbar → Designs & wallpapers)

Thirty UI designs, each with its own layout, typography and component style: **Lumen**, **Paper**, **Noir**, **Pulse**, **Folio**, **Drift**, **Mono** (brutalist), **Aurora** (gradient glow), **Terminal** (phosphor green), **Candy** (pastel pop), **Retro** (synthwave), **Linen** (warm paper), **Abyss** (deep ocean), **Ember**, **Frost**, **Matcha**, **Slate**, **Rosé**, **Midnight**, **Sunset**, **Mint**, **Charcoal**, **Lavender**, **Ocean**, **Cherry**, **Dune**, **Neon**, **Vellum**, **Storm**, **Grape** — plus a **"Create your own"** designer where you pick a layout and set your own colours, font and corners. Thirty original cinematic wallpapers (Valley Dawn, Neon Metropolis, Deep Space, Forest Falls, Soft Dune, Fluid Ribbons, Obsidian Gold, Sunset Hills, Starry Desert, Ocean Surf, Autumn Lane, Lavender Dusk, Glacier Cave, Bamboo Grove, Sakura Rain, Volcano Night, City Rain, Northern Lights, Tulip Dawn, Misty Lake, Crystal Cavern, Zen Garden, Neon Grid, Paper Texture, Floating Islands, Brutalist Dawn, Ink Waves, Meadow Mist, Saturn Rise, Ember Forest) — plus your own uploads. Each mode keeps its own design + wallpaper. Text stays readable via tone adaptation and a readability overlay slider.

### Popup styles (Settings → Popup appearance)

Thirty popup styles: **Aurora** (default), **Glassmorphism**, **Frost**, **Minimal**, **Cinematic Dark**, **Neon**, **HUD**, **Pastel**, **Gradient Pop**, **Compact**, **Borderless**, **Mono**, **Candy**, **Ocean**, **Ember**, **Forest**, **Lavender**, **Slate Pro**, **Rosé**, **Midnight**, **Paper**, **Terminal**, **Retro Wave**, **Linen**, **Abyss**, **Cherry Pop**, **Mint Fresh**, **Desert Sand**, **Storm**, **Grape**. Preview each before applying; a theme can suggest a matching style and you can always override it. The toolbar popup updates instantly.

### The buddies (Settings → Characters & personalities)

Thirty original buddies: **Pip** (motivator), **Bix** (joker), **Ori** (focus coach), **Mochi** (dozer), **Rex** (competitor), **Duchess** (drama star), **Bolt** (planner), **Fern** (dreamer), **Wisp** (gentle ghost), **Tango** (dancer), **Pebble** (steady coach), **Ember** (tiny flame), **Nimbus** (dreamer), **Jolt** (competitor), **Bramble** (joker), **Coral** (motivator), **Onyx** (coach), **Poppy** (joker), **Frost** (planner), **Miso** (sleepyhead), **Volt** (competitor), **Willow** (dreamer), **Pep** (motivator), **Sable** (drama star), **Tinker** (planner), **Breeze** (dreamer), **Cocoa** (sleepyhead), **Zippy** (joker), **Luna** (coach), **Fig** (planner). Rename them, change default personalities, hide any of them. When there are more tasks than buddies, colour variants join in.

- Moods (happy, neutral, focused, excited, worried, annoyed, disappointed, celebrating, sleepy, asleep, confused, surprised) come from each task's real urgency, flavoured by personality, plus short reactions to events.
- They react to: task created, completed (celebration; group milestones → dance party), reopened, snoozed, deadlines approaching (sign-carrying), overdue, deletion, hovering, clicking (character card with Complete / Snooze / Open), long inactivity, and your return after hours away.
- Idle life: strolling, sprinting, cycling, skating, flying (jetpack / balloons / helicopter / umbrella by personality), parachuting, kite-flying, juggling, napping, leapfrog, tripping over their own feet, spinning, chatting in pairs, ball games, races, dance breaks.
- Controls: show/hide buddies, quiet mode, dialogue frequency, animation frequency, cursor reactions, name tags, max buddies on screen, reduced motion.

---

## 4. Architecture

Vanilla JavaScript ES modules, no build step, no runtime dependencies.

```
TaskBuddyLab/
├── manifest.json            MV3: new tab override, popup, module service worker, options page
├── pages/                   app.html (new tab: all three modes), popup.html, options.html, about.html, privacy.html
├── src/
│   ├── background.js        Service worker: reminder engine, notifications (+buttons), badge
│   ├── boot.js              Hands the tab to Chrome's NTP if TaskBuddyLab is off / set to Chrome default
│   ├── core/                util, schema (data model + validation), store (the only storage I/O), reminders (pure planner)
│   ├── chars/               cast (30 buddies), svg (rigged SVG builder), actor, stage (homepage layer),
│   │                        director (binds buddies to tasks, reactions), choreo (activities),
│   │                        emotion (mood state machine), dialogue + lines (local dialogue library), props
│   ├── modes/               home.js (Normal + Creative homepage), dashboard.js, index.js
│   ├── home/                bookmarks (real chrome.bookmarks bar), homewidgets (search/clock/shortcuts/toolbar),
│   │                        taskwidgets (tasks panel, pinned notes, reminder pop-ups)
│   ├── looks/               designs.js (30 UI designs + custom-design builder), wallpapers.js (30 original wallpapers)
│   ├── ui/                  dom, icons, overlay, tasklist, widgets, editor, manager, billboard (deadline signs),
│   │                        settings, looks (design/wallpaper/popup-style picker), onboarding, richtext
│   └── customize/           in-place homepage layout editor
├── styles/                  design system: tokens, base, app, chars, looks (30 designs), dash, settings, customize, popup, doc
└── assets/                  icons (logo + PNGs), wallpapers (30 originals), fonts (OFL: Inter, Fredoka, Fraunces, Space Grotesk)
```

**Layering (the core concept).** Every homepage is z-ordered: wallpaper → **buddy layer** (`.ch-layer`, between wallpaper and interface) → interface (bookmarks bar, toolbar, clock, search, shortcuts, tasks, reminders). Buddies are given the interface panels' screen rects and choose idle spots and paths that avoid them, so they never block the search bar or controls.

**Data flow.** UI → actions → `core/store.js` (normalise → write one key) → `chrome.storage.onChanged` → every open surface re-renders, and the worker re-plans reminders. Storage keys are `tb.*` (`tb.tasks`, `tb.settings`, `tb.layouts`, `tb.fired`, `tb.meta`, `tb.history`, `tb.ui`, `tb.search`, `tb.media.*`).

**Security.** MV3 CSP `script-src 'self'`; no inline scripts, no `eval`, no remote code. User text via `textContent`; rich notes through an allow-list sanitiser. `topSites` is an optional permission, requested only when the user enables "most visited" tiles. Search uses `chrome.search.query()` (permission `search`), so it always respects the user's default search engine — required by the Chrome Web Store "single purpose" policy for new tab pages. No suggestion service is contacted.

---

## 5. Testing

1. **Syntax:** `node --check` over every JS file.
2. **Load test:** unpacked load in Chrome — service worker activates, no console errors on all three modes.
3. **Functional pass:** Google search submit + suggestions, bookmarks bar render, task CRUD, mode switching without data loss, reminder scheduling, buddy activities and deadline signs.
4. **Version floor:** `minimum_chrome_version` 116 — the APIs used are all available since long before 116.

## 6. Release checklist (Chrome Web Store)

See `STORE_LISTING.md`. Before publishing: add the support email + website in `pages/about.html` and `pages/privacy.html`, host the privacy policy at a public URL, prepare screenshots (1280×800) and a 440×280 promo tile.

© By MRehan. Fonts under SIL OFL 1.1 (see `assets/fonts/`). Wallpaper art created for TaskBuddyLab By MRehan.
