/* Quick-add parser (local rules, no AI):
     "Call mom tomorrow 5pm !high #family @Personal +Pip"
   → title "Call mom", due tomorrow 17:00, priority high, tag family, category Personal, character Pip.
   Supported: today · tonight · tomorrow/tmrw · mon…sun (next mon) · next week · in 2h / in 30m / in 3 days
   · 21 oct / oct 21 / 2026-10-21 / 10/21 · 5pm · 5:30pm · 17:30 · at 9 · noon · midnight · morning · evening
   · !urgent !high !low (or !!! / !!) · #tag · @category · +character */
import { dateStr, addDays, todayStr, pad2 } from "../core/util.js";

const WD = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export function parseQuick(input, ctx = {}) {
  let s = " " + String(input || "").replace(/\s+/g, " ") + " ";
  const out = { title: "", dueDate: null, dueTime: null, priority: null, tags: [], category: "", characterId: null, chips: [] };
  const cut = (re, fn) => { s = s.replace(re, (...m) => { const r = fn(...m); return r === false ? m[0] : " "; }); };

  cut(/\s(!!!|!urgent|!u)(?=\s)/i, () => { out.priority = "urgent"; });
  cut(/\s(!!|!high|!h)(?=\s)/i, () => { out.priority = "high"; });
  cut(/\s(!low|!l)(?=\s)/i, () => { out.priority = "low"; });
  cut(/\s(!normal|!n)(?=\s)/i, () => { out.priority = "normal"; });
  cut(/\s#([\p{L}\p{N}_-]{1,32})(?=\s)/gu, (m, t) => { if (!out.tags.includes(t)) out.tags.push(t); });
  cut(/\s@([\p{L}\p{N}_-]{1,40})(?=\s)/u, (m, c) => {
    const hit = (ctx.categories || []).find((x) => x.toLowerCase() === c.toLowerCase());
    out.category = hit || c.charAt(0).toUpperCase() + c.slice(1);
  });
  cut(/\s\+([\p{L}]{2,24})(?=\s)/u, (m, n) => {
    const hit = (ctx.cast || []).find((c) => c.name.toLowerCase() === n.toLowerCase() || c.id === n.toLowerCase());
    if (!hit) return false;
    out.characterId = hit.id;
  });

  const now = new Date();
  // relative: in 2h / in 30 min / in 3 days
  cut(/\sin (\d{1,3}) ?(m|min|mins|minutes|h|hr|hrs|hours?|d|days?|w|weeks?)(?=\s)/i, (m, n, u) => {
    n = +n; u = u[0].toLowerCase();
    const d = new Date(now);
    if (u === "m") d.setMinutes(d.getMinutes() + n);
    else if (u === "h") d.setHours(d.getHours() + n);
    else if (u === "d") d.setDate(d.getDate() + n);
    else d.setDate(d.getDate() + 7 * n);
    out.dueDate = dateStr(d);
    if (u === "m" || u === "h") out.dueTime = pad2(d.getHours()) + ":" + pad2(d.getMinutes());
  });
  // explicit times
  const setTime = (h, m, ap) => {
    h = +h; m = +(m || 0);
    if (ap) { ap = ap.toLowerCase(); if (ap.startsWith("p") && h < 12) h += 12; if (ap.startsWith("a") && h === 12) h = 0; }
    if (h > 23 || m > 59) return false;
    out.dueTime = pad2(h) + ":" + pad2(m);
  };
  cut(/\s(?:at )?(\d{1,2})(?::(\d{2}))? ?(am|pm|a|p)(?=\s)/i, (x, h, m, ap) => setTime(h, m, ap));
  cut(/\s(?:at )?([01]?\d|2[0-3]):([0-5]\d)(?=\s)/, (x, h, m) => setTime(h, m));
  cut(/\sat (\d{1,2})(?=\s)/i, (x, h) => setTime(+h < 7 ? +h + 12 : h, 0));
  cut(/\s(noon|midday)(?=\s)/i, () => { out.dueTime = "12:00"; });
  cut(/\smidnight(?=\s)/i, () => { out.dueTime = "23:59"; });
  // day words
  cut(/\stonight(?=\s)/i, () => { out.dueDate = todayStr(); if (!out.dueTime) out.dueTime = "20:00"; });
  cut(/\s(this )?morning(?=\s)/i, () => { if (!out.dueTime) out.dueTime = "09:00"; });
  cut(/\s(this )?(evening)(?=\s)/i, () => { if (!out.dueTime) out.dueTime = "18:00"; });
  cut(/\s(this )?afternoon(?=\s)/i, () => { if (!out.dueTime) out.dueTime = "15:00"; });
  cut(/\stoday(?=\s)/i, () => { out.dueDate = todayStr(); });
  cut(/\s(tomorrow|tmrw|tmr)(?=\s)/i, () => { out.dueDate = addDays(todayStr(), 1); });
  cut(/\snext week(?=\s)/i, () => { out.dueDate = addDays(todayStr(), 7); });
  cut(/\s(next |on )?(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(day|nesday|urday|sday)?(?=\s)/i, (m, nx, d) => {
    const target = WD.indexOf(d.slice(0, 3).toLowerCase());
    if (target < 0) return false;
    let diff = (target - now.getDay() + 7) % 7;
    if (diff === 0) diff = 7;
    if (nx && nx.trim().toLowerCase() === "next" && diff < 7) diff += 0;
    out.dueDate = addDays(todayStr(), diff);
  });
  // calendar dates
  cut(/\s(\d{4})-(\d{2})-(\d{2})(?=\s)/, (m, y, mo, d) => { out.dueDate = `${y}-${mo}-${d}`; });
  const setMD = (mo, d) => {
    if (mo < 0 || mo > 11 || d < 1 || d > 31) return false;
    let y = now.getFullYear();
    const cand = new Date(y, mo, d);
    if (cand < new Date(now.getFullYear(), now.getMonth(), now.getDate())) y++;
    out.dueDate = dateStr(new Date(y, mo, d));
  };
  cut(/\s(?:on )?(\d{1,2}) ?(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*(?=\s)/i, (m, d, mo) => setMD(MON.indexOf(mo.slice(0, 3).toLowerCase()), +d));
  cut(/\s(?:on )?(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]* (\d{1,2})(?:st|nd|rd|th)?(?=\s)/i, (m, mo, d) => setMD(MON.indexOf(mo.slice(0, 3).toLowerCase()), +d));
  cut(/\s(\d{1,2})\/(\d{1,2})(?=\s)/, (m, a, b) => setMD(+a - 1, +b));

  if (out.dueTime && !out.dueDate) {
    // a time alone means the next occurrence of that time
    const [hh, mm] = out.dueTime.split(":").map(Number);
    const t = new Date(now); t.setHours(hh, mm, 0, 0);
    out.dueDate = t <= now ? addDays(todayStr(), 1) : todayStr();
  }
  out.title = s.replace(/\s+/g, " ").trim();
  return out;
}
