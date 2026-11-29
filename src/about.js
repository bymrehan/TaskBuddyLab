/* About page: version + the animated cast. */
import { CAST, ROLES } from "./chars/cast.js";
import { characterSVG, applyExpression } from "./chars/svg.js";
import "./doc-theme.js";

const v = chrome.runtime && chrome.runtime.getManifest ? chrome.runtime.getManifest() : { version: "" };
document.getElementById("ver").textContent = "Version " + (v.version_name || v.version);
document.getElementById("yr").textContent = String(new Date().getFullYear());
const box = document.getElementById("cast");
CAST.forEach((c, i) => {
  const d = document.createElement("div");
  d.className = "doc__member";
  const w = document.createElement("div");
  w.className = "w";
  w.innerHTML = characterSVG({ id: c.id });
  applyExpression(w.firstChild, ["happy", "excited", "focused", "sleepy", "excited", "surprised", "neutral", "happy"][i]);
  const b = document.createElement("b"); b.textContent = c.name;
  const s = document.createElement("span"); s.textContent = ROLES[c.role].name;
  const sm = document.createElement("small"); sm.textContent = c.bio;
  d.append(w, b, s, sm);
  box.appendChild(d);
});
