/* Data model, defaults, validation.
   Every value read from storage passes through normalize*() so a corrupted or
   partial save can never crash a surface — bad fields fall back to defaults. */
import { uid, isObj, mergeTyped, validHex, isValidDate, isValidTime, deepClone } from "./util.js";
import { CAST_IDS, ROLES, CAST, autoAssign } from "../chars/cast.js";
import { POPUP_STYLE_IDS } from "../ui/popupstyles.js";
import { CARD_STYLE_IDS } from "../ui/cardstyles.js";

export const SCHEMA_VERSION = 1;

export const PRIORITIES = [
  { id: "low",    name: "Low",    rank: 0, color: "#8b93a7" },
  { id: "normal", name: "Normal", rank: 1, color: "#6f7a92" },
  { id: "high",   name: "High",   rank: 2, color: "#f59e0b" },
  { id: "urgent", name: "Urgent", rank: 3, color: "#ef4444" }
];
export const PRIORITY_IDS = PRIORITIES.map((p) => p.id);
export const priorityOf = (id) => PRIORITIES.find((p) => p.id === id) || PRIORITIES[1];

/* Task (sticky-note) colours. */
export const COLORS = [
  { id: "none",   name: "Default", bg: "#f1efe9", edge: "#a7a29a" },
  { id: "red",    name: "Coral",   bg: "#ffd0c7", edge: "#ef5a43" },
  { id: "orange", name: "Apricot", bg: "#ffdcb8", edge: "#f28a2e" },
  { id: "yellow", name: "Butter",  bg: "#ffeca8", edge: "#e5b300" },
  { id: "green",  name: "Meadow",  bg: "#cdeed2", edge: "#36b26a" },
  { id: "teal",   name: "Lagoon",  bg: "#c4ede8", edge: "#1fa699" },
  { id: "cyan",   name: "Sky",     bg: "#c9ecfb", edge: "#1aa3d9" },
  { id: "blue",   name: "Blue",    bg: "#d3e3ff", edge: "#3d7bff" },
  { id: "purple", name: "Grape",   bg: "#e3d8ff", edge: "#8b6cf6" },
  { id: "pink",   name: "Blossom", bg: "#ffd6e6", edge: "#f0619a" },
  { id: "white",  name: "Paper",   bg: "#ffffff", edge: "#c9cbd6" },
  { id: "black",  name: "Ink",     bg: "#2b2838", edge: "#14121c" }
];
const COLOR_IDS = new Set(COLORS.map((c) => c.id));
export function colorOf(id) {
  const p = COLORS.find((c) => c.id === id);
  if (p) return p;
  const hex = validHex(id);
  if (hex) {
    // custom color: bg is a softened tint, edge is the vivid color
    return { id: hex, name: hex.toUpperCase(), bg: hex, edge: hex, custom: true };
  }
  return COLORS[0];
}

/* Auto colour rotation: the full palette, least-used first (ties broken by
   least-recently-used), so consecutive cards never repeat a colour until
   every colour has been used. Used for new tasks and for rendering tasks
   that have no colour of their own ("none"). */
export const AUTO_COLOR_IDS = COLORS.filter((c) => c.id !== "none").map((c) => c.id);
export function nextAutoColor(tasks) {
  const counts = {}, lastPos = {};
  (tasks || []).forEach((t, i) => {
    const c = t && t.color;
    if (c && c !== "none") { counts[c] = (counts[c] || 0) + 1; lastPos[c] = i; }
  });
  return AUTO_COLOR_IDS.slice().sort((a, b) => (counts[a] || 0) - (counts[b] || 0) || (lastPos[a] ?? -1) - (lastPos[b] ?? -1))[0];
}
export function effectiveColors(tasks) {
  const counts = {};
  (tasks || []).forEach((t) => { const c = t && t.color; if (c && c !== "none") counts[c] = (counts[c] || 0) + 1; });
  const map = new Map();
  (tasks || []).forEach((t) => {
    if (t && (!t.color || t.color === "none")) {
      const pick = AUTO_COLOR_IDS.slice().sort((a, b) => (counts[a] || 0) - (counts[b] || 0))[0];
      counts[pick] = (counts[pick] || 0) + 1;
      map.set(t.id, pick);
    }
  });
  return map;
}

export const REMINDER_CHOICES = [1440, 240, 120, 60, 30, 15, 10, 5, 3, 1, 0];   // minutes before the deadline
export const DEFAULT_OFFSETS = [60, 30, 10, 3, 1, 0];

export const MODES = ["normal", "creative", "dashboard"];
/* New Tab modes only — Dashboard is a separate page, never a New Tab mode. */
export const NEWTAB_MODES = ["normal", "creative"];
export const DESIGN_IDS = ["lumen", "paper", "noir", "pulse", "folio", "drift", "mono", "aurora", "terminal", "candy", "retro", "linen", "abyss", "ember", "frost", "matcha", "slate", "rose", "midnight", "sunset", "mint", "charcoal", "lavender", "ocean", "cherry", "sand", "neon", "vellum", "storm", "grape", "borealis", "terra", "bistro", "arcade", "frostline", "hearth", "porcelain", "verdant", "solstice", "cobalt", "rosewood", "sorbet", "onyx", "canvas", "metro", "willow", "garnet", "lagoon", "marigold", "vesper"];
export const WALLPAPER_IDS = ["valley-dawn", "neo-city", "deep-space", "forest-falls", "minimal-dune", "fluid-ribbons", "dark-gold", "sunset-hills", "starry-desert", "ocean-surf", "autumn-lane", "lavender-dusk", "glacier-cave", "bamboo-grove", "sakura-rain", "volcano-night", "city-rain", "northern-lights", "tulip-dawn", "misty-lake", "crystal-cavern", "zen-garden", "neon-grid", "paper-texture", "floating-islands", "brutalist-dawn", "ink-waves", "meadow-mist", "saturn-rise", "ember-forest", "aurora-lake", "coral-reef", "balloon-dawn", "sakura-avenue", "gorge-falls", "rice-terraces", "winter-cabin", "lighthouse-cove", "sunflower-gold", "jellyfish-glow", "firefly-woods", "canyon-bend", "poppy-field", "frozen-lake", "santorini-dusk", "milkyway-arch", "maple-temple", "desert-oasis", "glow-beach", "cloud-sea"];

/* ---------------- tasks ---------------- */
export function normalizeTask(t) {
  t = isObj(t) ? t : {};
  const now = Date.now();
  const created = Number(t.createdAt) || now;
  return {
    id: typeof t.id === "string" && t.id ? t.id.slice(0, 64) : uid(),
    title: typeof t.title === "string" ? t.title.slice(0, 300) : "",
    notes: typeof t.notes === "string" ? t.notes : "",
    done: !!t.done,
    priority: PRIORITY_IDS.includes(t.priority) ? t.priority : "normal",
    dueDate: isValidDate(t.dueDate) ? t.dueDate : null,
    dueTime: isValidDate(t.dueDate) && isValidTime(t.dueTime) ? t.dueTime : null,
    category: typeof t.category === "string" ? t.category.trim().slice(0, 40) : "",
    tags: Array.isArray(t.tags) ? [...new Set(t.tags.filter((x) => typeof x === "string").map((x) => x.trim().replace(/^#/, "").slice(0, 32)).filter(Boolean))].slice(0, 12) : [],
    pinned: !!t.pinned,
    color: COLOR_IDS.has(t.color) ? t.color : (validHex(t.color) || "none"),
    characterId: CAST_IDS.includes(t.characterId) ? t.characterId : null,
    characterRole: ROLES[t.characterRole] ? t.characterRole : null,
    reminders: Array.isArray(t.reminders) ? [...new Set(t.reminders.map(Number).filter((n) => Number.isFinite(n) && n >= 0 && n <= 10080))].sort((a, b) => b - a) : null,
    snoozedUntil: Number(t.snoozedUntil) > 0 ? Number(t.snoozedUntil) : null,
    createdAt: created,
    updatedAt: Number(t.updatedAt) || created,
    completedAt: t.done ? (Number(t.completedAt) || Number(t.updatedAt) || created) : null,
    order: Number.isFinite(Number(t.order)) ? Number(t.order) : created
  };
}
export function normalizeTasks(list) {
  const seen = new Set();
  const out = [];
  (Array.isArray(list) ? list : []).forEach((raw) => {
    const t = normalizeTask(raw);
    if (seen.has(t.id)) t.id = uid();
    seen.add(t.id);
    out.push(t);
  });
  out.forEach((t) => { if (!t.characterId) t.characterId = autoAssign(out.filter((x) => x.characterId)); });
  return out;
}

/* ---------------- settings ---------------- */
function defaultCast() {
  const o = {};
  CAST.forEach((c) => { o[c.id] = { name: c.name, role: c.role, hidden: false }; });
  return o;
}
export const DEFAULT_SHORTCUTS = [
  { id: "s1", title: "Gmail", url: "https://mail.google.com/" },
  { id: "s2", title: "YouTube", url: "https://www.youtube.com/" },
  { id: "s3", title: "Calendar", url: "https://calendar.google.com/" },
  { id: "s4", title: "Drive", url: "https://drive.google.com/" },
  { id: "s5", title: "Wikipedia", url: "https://www.wikipedia.org/" }
];
export const DEFAULT_SETTINGS = {
  power: true,                  // master switch: OFF disables the new tab, notifications and badge
  mode: "creative",             // what the new tab shows: normal | creative | dashboard
  newTab: "taskbuddy",          // "taskbuddy" | "chrome" (Chrome's own new tab; reminders keep working)
  scheme: "dark",               // dashboard + overlays: auto | light | dark
  onboarded: false,
  looks: {
    normal:    { design: "paper", wallpaper: "valley-dawn", dim: 0.18 },
    creative:  { design: "lumen", wallpaper: "starry-desert", dim: 0.12 },
    dashboard: { design: "lumen", wallpaper: "dark-gold",   dim: 0.5, followCreative: true }
  },
  designs: [],
  popup: { style: "midnight" },
  appearance: { accent: "#3d7bff", cardStyle: "glass" },
  characters: {
    enabled: true,
    dialogue: "normal",         // off | rare | normal | chatty
    animation: "normal",        // calm | normal | lively (how often activities happen)
    annoyance: "playful",       // off | gentle | playful | sassy
    cursor: true,
    quiet: false,
    maxOnStage: 6,
    names: "hover",             // always | hover | never
    normalBuddy: true,          // one quiet buddy in Normal mode
    dashBuddy: true,            // assistant buddy in Dashboard mode
    cast: {}
  },
  stage: {
    ambient: "normal",          // wallpaper animation: off | low | normal
    billboards: true,           // characters carry deadline signs / reminder cards appear
    billboardLead: 60
  },
  reminders: {
    enabled: true,
    offsets: DEFAULT_OFFSETS.slice(),
    sound: true,
    sticky: true,
    quiet: { enabled: false, start: "22:00", end: "07:00", allowUrgent: true },
    snooze: 10,
    badge: "due",
    popups: true                // in-page reminder cards with live countdown
  },
  motion: {
    reduced: "system",
    performance: "auto",
    focus: false,
    effects: 70
  },
  tasks: {
    autoClear: "never",
    defaultPriority: "normal",
    sort: "smart",
    confirmDelete: false,
    categories: ["Work", "Personal", "Errands", "Health", "Learning"]
  },
  widgets: {
    search: true,
    suggest: true,              // live Google suggestions — always on (no toggle)
    history: false,             // legacy key — searches are never saved by the extension
    bookmarks: true,            // bookmarks bar
    shortcuts: "custom",        // custom | top | off
    shortcutRows: 1,
    clock: true,
    clock24: false,
    seconds: false,
    greeting: true,
    userName: "",
    googleLinks: true,          // Gmail · Images links
    chromeMenu: true,           // Chrome pages menu (history, downloads...)
    tasksPanel: true,
    notes: true                 // pinned sticky notes on the homepage
  },
  shortcuts: DEFAULT_SHORTCUTS.slice()
};
const pickOne = (v, allowed, dflt) => (allowed.includes(v) ? v : dflt);
function normalizeLook(l, d) {
  const o = Object.assign({}, d);
  if (isObj(l)) {
    if (DESIGN_IDS.includes(l.design) || (typeof l.design === "string" && l.design.startsWith("custom-"))) o.design = l.design;
    if (WALLPAPER_IDS.includes(l.wallpaper) || /^media:[\w-]{1,40}$/.test(l.wallpaper || "")) o.wallpaper = l.wallpaper;
    if (typeof l.followCreative === "boolean") o.followCreative = l.followCreative;
    if (Number.isFinite(Number(l.dim))) o.dim = Math.min(0.85, Math.max(0, Number(l.dim)));
  }
  return o;
}
function normalizeShortcuts(list) {
  if (!Array.isArray(list)) return DEFAULT_SHORTCUTS.slice();
  return list.filter((s) => isObj(s) && typeof s.url === "string" && /^https?:\/\//i.test(s.url)).slice(0, 20)
    .map((s, i) => ({ id: typeof s.id === "string" ? s.id.slice(0, 20) : "s" + i, title: String(s.title || "").slice(0, 40) || hostOf(s.url), url: s.url.slice(0, 2000) }));
}
export function hostOf(url) { try { return new URL(url).hostname.replace(/^www\./, ""); } catch (e) { return url; } }
export function normalizeSettings(raw) {
  const s = mergeTyped(DEFAULT_SETTINGS, isObj(raw) ? raw : {});
  s.mode = pickOne(s.mode, NEWTAB_MODES, "creative");
  s.newTab = pickOne(s.newTab, ["taskbuddy", "chrome"], "taskbuddy");
  s.scheme = pickOne(s.scheme, ["auto", "light", "dark"], "auto");
  s.popup = isObj(s.popup) ? s.popup : {};
  // Migrate old light default to dark: users who never chose a style get midnight.
  if (s.popup.style === "aurora") s.popup.style = "midnight";
  s.popup.style = POPUP_STYLE_IDS.includes(s.popup.style) ? s.popup.style : "midnight";
  s.appearance = isObj(s.appearance) ? s.appearance : {};
  s.appearance.accent = validHex(s.appearance.accent) || "#3d7bff";
  s.appearance.cardStyle = CARD_STYLE_IDS.includes(s.appearance.cardStyle) ? s.appearance.cardStyle : "glass";
  const rl = isObj(raw && raw.looks) ? raw.looks : {};
  s.looks = {};
  MODES.forEach((m) => { s.looks[m] = normalizeLook(rl[m], DEFAULT_SETTINGS.looks[m]); });
  const rawDesigns = Array.isArray(raw && raw.designs) ? raw.designs : [];
  s.designs = rawDesigns.filter((d) => isObj(d) && typeof d.id === "string" && d.id.startsWith("custom-") && DESIGN_IDS.includes(d.base))
    .slice(0, 24).map((d) => ({
      id: d.id.slice(0, 40), name: String(d.name || "My design").slice(0, 32), base: d.base,
      accent: validHex(d.accent) || "#7c5cff", font: FONTS[d.font] ? d.font : "default",
      radius: Math.min(28, Math.max(0, Number(d.radius) || 0))
    }));
  const c = s.characters;
  c.dialogue = pickOne(c.dialogue, ["off", "rare", "normal", "chatty"], "normal");
  c.animation = pickOne(c.animation, ["calm", "normal", "lively"], "normal");
  c.annoyance = pickOne(c.annoyance, ["off", "gentle", "playful", "sassy"], "playful");
  c.names = pickOne(c.names, ["always", "hover", "never"], "hover");
  c.maxOnStage = Math.round(Math.min(60, Math.max(1, Number(c.maxOnStage) || 6)));
  const cast = defaultCast(), rc = isObj(raw && raw.characters && raw.characters.cast) ? raw.characters.cast : {};
  Object.keys(cast).forEach((id) => {
    const o = isObj(rc[id]) ? rc[id] : {};
    if (typeof o.name === "string" && o.name.trim()) cast[id].name = o.name.trim().slice(0, 24);
    if (ROLES[o.role]) cast[id].role = o.role;
    cast[id].hidden = !!o.hidden;
  });
  c.cast = cast;
  const w = s.stage;
  w.ambient = pickOne(w.ambient, ["off", "low", "normal"], "normal");
  w.billboardLead = Math.min(1440, Math.max(5, Number(w.billboardLead) || 60));
  const r = s.reminders;
  r.offsets = [...new Set((r.offsets || []).map(Number).filter((n) => REMINDER_CHOICES.includes(n)))].sort((a, b) => b - a);
  r.snooze = [5, 10, 15, 30, 60].includes(Number(r.snooze)) ? Number(r.snooze) : 10;
  r.badge = pickOne(r.badge, ["due", "pending", "off"], "due");
  if (!isValidTime(r.quiet.start)) r.quiet.start = "22:00";
  if (!isValidTime(r.quiet.end)) r.quiet.end = "07:00";
  const m = s.motion;
  m.reduced = pickOne(m.reduced, ["system", "on", "off"], "system");
  m.performance = pickOne(m.performance, ["auto", "low", "balanced", "high"], "auto");
  m.effects = Math.min(100, Math.max(0, Number(m.effects)));
  if (!Number.isFinite(m.effects)) m.effects = 70;
  const t = s.tasks;
  t.autoClear = pickOne(t.autoClear, ["never", "3h", "1d", "7d"], "never");
  t.defaultPriority = pickOne(t.defaultPriority, PRIORITY_IDS, "normal");
  t.sort = pickOne(t.sort, ["smart", "manual", "due", "priority", "created", "title"], "smart");
  t.categories = [...new Set((t.categories || []).filter((x) => typeof x === "string").map((x) => x.trim().slice(0, 40)).filter(Boolean))].slice(0, 24);
  const wg = s.widgets;
  wg.userName = String(wg.userName || "").slice(0, 40);
  wg.shortcuts = pickOne(wg.shortcuts, ["custom", "top", "off"], "custom");
  wg.shortcutRows = [1, 2].includes(Number(wg.shortcutRows)) ? Number(wg.shortcutRows) : 1;
  delete wg.suggest;   // removed setting — live suggestions are always on
  s.shortcuts = normalizeShortcuts(raw && raw.shortcuts !== undefined ? raw.shortcuts : DEFAULT_SHORTCUTS);
  return s;
}

/* ---------------- layouts (written by Customize) ----------------
   Keyed per mode and design: "normal.classic", "creative.glass", "dashboard". */
export const LAYOUT_KEY_RE = /^(normal|creative)\.[a-z]{2,20}$|^dashboard$/;
export function normalizeGeom(g) {
  if (!isObj(g)) return null;
  const num = (v, lo, hi) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : null);
  const out = { x: num(g.x, -50, 100), y: num(g.y, -50, 100), w: num(g.w, 2, 100), h: num(g.h, 2, 100) };
  if (Object.values(out).some((v) => v === null)) return null;
  return out;
}
export function normalizeLayout(raw) {
  const L = { elements: {}, actors: {}, items: {}, theme: {} };
  if (!isObj(raw)) return L;
  if (isObj(raw.elements)) {
    for (const [id, e] of Object.entries(raw.elements)) {
      if (!isObj(e) || !/^[\w-]{1,40}$/.test(id)) continue;
      const o = {};
      const g = normalizeGeom(e);
      if (g) Object.assign(o, g);
      if (Number.isFinite(Number(e.z))) o.z = Math.round(Math.min(50, Math.max(0, Number(e.z))));
      if (typeof e.hidden === "boolean") o.hidden = e.hidden;
      if (e.hSet === true) o.hSet = true;
      if (Number.isFinite(Number(e.opacity))) o.opacity = Math.min(1, Math.max(0.15, Number(e.opacity)));
      if (isObj(e.style)) o.style = normalizeElStyle(e.style);
      L.elements[id] = o;
    }
  }
  for (const key of ["actors", "items"]) {
    if (!isObj(raw[key])) continue;
    for (const [id, p] of Object.entries(raw[key])) {
      if (isObj(p) && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y))) {
        L[key][String(id).slice(0, 64)] = { x: Math.min(100, Math.max(-4, Number(p.x))), y: Math.min(100, Math.max(0, Number(p.y))) };
      }
    }
  }
  if (isObj(raw.theme)) L.theme = normalizeTheme(raw.theme);
  return L;
}
export const FONTS = {
  default: { name: "Design default", css: null },
  inter: { name: "Inter", css: "'Inter', system-ui, sans-serif" },
  fredoka: { name: "Fredoka (rounded)", css: "'Fredoka', 'Inter', system-ui, sans-serif" },
  fraunces: { name: "Fraunces (serif)", css: "'Fraunces', Georgia, serif" },
  grotesk: { name: "Space Grotesk", css: "'Space Grotesk', 'Inter', system-ui, sans-serif" },
  system: { name: "System UI", css: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" }
};
function normalizeElStyle(s) {
  const o = {};
  if (validHex(s.bg)) o.bg = validHex(s.bg);
  if (Number.isFinite(Number(s.bgA))) o.bgA = Math.min(1, Math.max(0, Number(s.bgA)));
  if (validHex(s.color)) o.color = validHex(s.color);
  if (Number.isFinite(Number(s.radius))) o.radius = Math.min(48, Math.max(0, Number(s.radius)));
  if (Number.isFinite(Number(s.pad))) o.pad = Math.min(48, Math.max(0, Number(s.pad)));
  if (Number.isFinite(Number(s.fontScale))) o.fontScale = Math.min(1.8, Math.max(0.7, Number(s.fontScale)));
  if (["left", "center", "right"].includes(s.align)) o.align = s.align;
  if (typeof s.shadow === "boolean") o.shadow = s.shadow;
  if (typeof s.blur === "boolean") o.blur = s.blur;
  return o;
}
function normalizeTheme(t) {
  const o = {};
  if (validHex(t.accent)) o.accent = validHex(t.accent);
  if (FONTS[t.font] && t.font !== "default") o.font = t.font;
  if (Number.isFinite(Number(t.fontScale))) o.fontScale = Math.min(1.4, Math.max(0.8, Number(t.fontScale)));
  if (Number.isFinite(Number(t.radius))) o.radius = Math.min(32, Math.max(0, Number(t.radius)));
  if (validHex(t.panel)) o.panel = validHex(t.panel);
  if (Number.isFinite(Number(t.panelA))) o.panelA = Math.min(1, Math.max(0.2, Number(t.panelA)));
  if (Number.isFinite(Number(t.blur))) o.blur = Math.min(40, Math.max(0, Number(t.blur)));
  if (Number.isFinite(Number(t.shadow))) o.shadow = Math.min(1, Math.max(0, Number(t.shadow)));
  return o;
}
export function normalizeLayouts(raw) {
  const out = {};
  if (!isObj(raw)) return out;
  Object.keys(raw).forEach((k) => { if (LAYOUT_KEY_RE.test(k)) out[k] = normalizeLayout(raw[k]); });
  return out;
}

/* ---------------- backups ---------------- */
export function makeBackup({ tasks, settings, layouts, history }) {
  return deepClone({ app: "taskbuddy", brand: "By MRehan", schema: SCHEMA_VERSION, exportedAt: new Date().toISOString(), tasks, settings, layouts, history });
}
export function parseImport(obj) {
  if (!isObj(obj) || obj.app !== "taskbuddy") throw new Error("This file isn’t a TaskBuddyLab backup.");
  return { kind: "taskbuddy", tasks: normalizeTasks(obj.tasks), settings: isObj(obj.settings) ? obj.settings : null, layouts: normalizeLayouts(obj.layouts), history: Array.isArray(obj.history) ? obj.history.slice(-500) : [] };
}
