/* Standalone pages (About / Privacy): apply the user's scheme + theme color
   exactly like the main app does, so the pages never fall back to a light
   background with light text. Self-executing on import. */
import { getSettings } from "./core/store.js";

(async () => {
  try {
    const s = await getSettings();
    const root = document.documentElement;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const scheme = s.scheme === "auto" ? (mq.matches ? "dark" : "light") : (s.scheme || "dark");
    root.dataset.scheme = scheme;
    const acc = s.appearance && s.appearance.accent;
    if (!acc || !/^#[0-9a-fA-F]{6}$/.test(acc)) return;
    root.style.setProperty("--accent", acc);
    root.style.setProperty("--focus", acc);
    const n = parseInt(acc.slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let hue = 0; const lig = (mx + mn) / 2, sat = d === 0 ? 0 : d / (1 - Math.abs(2 * lig - 1));
    if (d) hue = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    hue = Math.round(hue * 60); if (hue < 0) hue += 360;
    const S = Math.round(Math.min(72, Math.max(24, sat * 100)));
    const H = (l, sMul = 0.5, a = null) => a === null ? `hsl(${hue} ${Math.round(S * sMul)}% ${l}%)` : `hsla(${hue} ${Math.round(S * sMul)}% ${l}% / ${a})`;
    if (scheme === "dark") {
      root.style.setProperty("--bg", H(7, .55));
      root.style.setProperty("--surface", H(11, .5));
      root.style.setProperty("--surface-2", H(15, .48));
      root.style.setProperty("--surface-3", H(20, .45));
      root.style.setProperty("--ink", H(95, .35));
      root.style.setProperty("--ink-2", H(76, .3));
      root.style.setProperty("--ink-3", H(58, .28));
      root.style.setProperty("--accent-soft", H(50, 1, .18));
    } else {
      root.style.setProperty("--bg", H(96.5, .6));
      root.style.setProperty("--surface", H(99.5, .5));
      root.style.setProperty("--surface-2", H(94, .55));
      root.style.setProperty("--surface-3", H(89, .5));
      root.style.setProperty("--ink", H(13, .45));
      root.style.setProperty("--ink-2", H(38, .3));
      root.style.setProperty("--ink-3", H(55, .25));
      root.style.setProperty("--accent-soft", H(50, 1, .14));
    }
  } catch (e) { /* tokens.css dark defaults still apply */ }
})();
