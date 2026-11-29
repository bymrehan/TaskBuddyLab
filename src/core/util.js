/* Small, dependency-free helpers shared by every surface (pages + service worker).
   Nothing here touches the DOM at import time. */

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const pick = (arr, rnd = Math.random) => arr[Math.floor(rnd() * arr.length)];

/* Deterministic hash → used to give every character instance stable quirks. */
export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = Math.imul(s ^ (s >>> 15), 1 | s); s ^= s + Math.imul(s ^ (s >>> 7), 61 | s); return ((s ^ (s >>> 14)) >>> 0) / 4294967296; };
}

export function debounce(fn, ms) {
  let t = null;
  const d = (...a) => { clearTimeout(t); t = setTimeout(() => { t = null; fn(...a); }, ms); };
  d.flush = (...a) => { if (t) { clearTimeout(t); t = null; fn(...a); } };
  d.cancel = () => { clearTimeout(t); t = null; };
  return d;
}

export function escapeHtml(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* ---------- dates (always the user's local time) ---------- */
export const pad2 = (n) => String(n).padStart(2, "0");
export function dateStr(d = new Date()) { return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); }
export function timeStr(d = new Date()) { return pad2(d.getHours()) + ":" + pad2(d.getMinutes()); }
export const todayStr = () => dateStr(new Date());
export function addDays(ds, n) { const d = parseDate(ds) || new Date(); d.setDate(d.getDate() + n); return dateStr(d); }
export function parseDate(ds) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ds || "")) return null;
  const [y, m, d] = ds.split("-").map(Number);
  const out = new Date(y, m - 1, d);
  return isNaN(out) ? null : out;
}
export const isValidDate = (s) => !!parseDate(s);
export const isValidTime = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s || "");

/* The exact deadline moment of a task, or null.
   A date without a time counts as due at the end of that day (23:59). */
export function dueTs(task) {
  if (!task || !isValidDate(task.dueDate)) return null;
  const t = isValidTime(task.dueTime) ? task.dueTime : "23:59";
  const [y, m, d] = task.dueDate.split("-").map(Number);
  const [hh, mm] = t.split(":").map(Number);
  return new Date(y, m - 1, d, hh, mm, isValidTime(task.dueTime) ? 0 : 59).getTime();
}
/* Only timed tasks get reminder notifications (a date-only task has no "moment"). */
export const hasExactTime = (task) => isValidDate(task && task.dueDate) && isValidTime(task && task.dueTime);

export function fmtDuration(ms, short) {
  const neg = ms < 0; ms = Math.abs(ms);
  const m = Math.round(ms / 60000), h = Math.floor(m / 60), d = Math.floor(h / 24);
  let s;
  if (m < 1) s = short ? "<1m" : "less than a minute";
  else if (m < 60) s = m + (short ? "m" : m === 1 ? " minute" : " minutes");
  else if (h < 24) { const rm = m % 60; s = short ? h + "h" + (rm ? " " + rm + "m" : "") : h + (h === 1 ? " hour" : " hours") + (rm ? " " + rm + " min" : ""); }
  else { const rh = h % 24; s = short ? d + "d" + (rh ? " " + rh + "h" : "") : d + (d === 1 ? " day" : " days") + (rh ? " " + rh + "h" : ""); }
  return neg ? "-" + s : s;
}
/* Live countdown text with seconds while under an hour. */
export function fmtCountdown(ms) {
  if (ms <= 0) {
    const over = -ms;
    if (over < 45000) return "Time's up!";
    return "Overdue by " + fmtDuration(over, true);
  }
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (h >= 24) return fmtDuration(ms, true) + " left";
  if (h > 0) return h + "h " + pad2(m) + "m left";
  if (m > 0) return m + "m " + pad2(sec) + "s left";
  return sec + "s left";
}
export function fmtDue(task, now = Date.now()) {
  const t = dueTs(task);
  if (t === null) return "";
  const d = parseDate(task.dueDate), today = todayStr();
  let day;
  if (task.dueDate === today) day = "Today";
  else if (task.dueDate === addDays(today, 1)) day = "Tomorrow";
  else if (task.dueDate === addDays(today, -1)) day = "Yesterday";
  else {
    const diff = (d - parseDate(today)) / 864e5;
    day = diff > 0 && diff < 7 ? d.toLocaleDateString(undefined, { weekday: "short" })
      : d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: d.getFullYear() !== new Date(now).getFullYear() ? "numeric" : undefined });
  }
  return isValidTime(task.dueTime) ? day + ", " + fmtTime(task.dueTime) : day;
}
let clock24 = null;
export function setClock24(v) { clock24 = v; }
export function fmtTime(hhmm) {
  if (!isValidTime(hhmm)) return "";
  const [h, m] = hhmm.split(":").map(Number);
  if (clock24) return hhmm;
  const d = new Date(2000, 0, 1, h, m);
  return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
export function ago(ts, now = Date.now()) {
  const s = Math.max(0, (now - ts) / 1000);
  if (s < 45) return "just now";
  if (s < 3600) return Math.round(s / 60) + " min ago";
  if (s < 86400) return Math.round(s / 3600) + " h ago";
  if (s < 86400 * 7) return Math.round(s / 86400) + " d ago";
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
/* "HH:MM" inside a window that may wrap past midnight ("22:00"–"07:00"). */
export function timeInRange(hhmm, start, end) {
  if (!isValidTime(hhmm) || !isValidTime(start) || !isValidTime(end) || start === end) return false;
  return start < end ? hhmm >= start && hhmm < end : hhmm >= start || hhmm < end;
}

/* Tiny event emitter. */
export class Emitter {
  constructor() { this.map = new Map(); }
  on(ev, fn) { if (!this.map.has(ev)) this.map.set(ev, new Set()); this.map.get(ev).add(fn); return () => this.off(ev, fn); }
  off(ev, fn) { const s = this.map.get(ev); if (s) s.delete(fn); }
  emit(ev, ...a) { const s = this.map.get(ev); if (s) [...s].forEach((fn) => { try { fn(...a); } catch (e) { console.error("[TaskBuddyLab]", ev, e); } }); }
}

export function deepClone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
export function isObj(o) { return !!o && typeof o === "object" && !Array.isArray(o); }
/* Merge `src` over `base`, keeping only keys whose type matches the base (defensive against corrupted saves). */
export function mergeTyped(base, src) {
  const out = deepClone(base);
  if (!isObj(src)) return out;
  for (const k of Object.keys(base)) {
    if (!(k in src)) continue;
    const b = base[k], v = src[k];
    if (isObj(b)) out[k] = isObj(v) ? (Object.keys(b).length ? mergeTyped(b, v) : deepClone(v)) : out[k];
    else if (Array.isArray(b)) out[k] = Array.isArray(v) ? deepClone(v) : out[k];
    else if (b === null) out[k] = v;
    else if (typeof v === typeof b) out[k] = v;
  }
  return out;
}

/* Valid "#rrggbb" or null. */
export function validHex(v) {
  v = String(v || "").trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(v)) v = v.split("").map((c) => c + c).join("");
  return /^[0-9a-f]{6}$/i.test(v) ? "#" + v.toLowerCase() : null;
}
export function hexToRgb(h) { h = validHex(h) || "#000000"; return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); }
export function rgbToHex(r, g, b) { return "#" + [r, g, b].map((n) => clamp(Math.round(+n || 0), 0, 255).toString(16).padStart(2, "0")).join(""); }
export function mix(a, b, t) { const A = hexToRgb(a), B = hexToRgb(b); return rgbToHex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)); }
export function luminance(h) {
  const [r, g, b] = hexToRgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const inkFor = (bg) => (luminance(bg) > 0.42 ? "#1e1b2e" : "#fbf7f2");
export function rgba(hex, a) { const [r, g, b] = hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; }
/* Rotate a colour's hue (degrees) — used to make colour variants of a character. */
export function hueShift(hex, deg) {
  let [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h /= 6;
  }
  h = (h + deg / 360 + 1) % 1;
  const f = (p, q, t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  if (s === 0) return rgbToHex(l * 255, l * 255, l * 255);
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  return rgbToHex(f(p, q, h + 1 / 3) * 255, f(p, q, h) * 255, f(p, q, h - 1 / 3) * 255);
}
