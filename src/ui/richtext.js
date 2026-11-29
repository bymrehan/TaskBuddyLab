/* Rich-text helpers (pages only — they need a DOM).
   sanitize() rebuilds HTML from an allow-list, so stored or pasted markup can never run script.
   Keeps alphabetical <ol type/start>, maps legacy <font>/<b>/<i>. */
const DROP = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "TEMPLATE", "NOSCRIPT", "HEAD", "META", "LINK", "TITLE", "SVG", "IMG", "VIDEO", "AUDIO", "CANVAS", "FORM", "INPUT", "BUTTON", "TEXTAREA", "SELECT"]);
const KEEP = new Set(["P", "DIV", "BR", "H1", "H2", "H3", "H4", "H5", "H6", "STRONG", "EM", "U", "S", "UL", "OL", "LI", "SPAN", "A"]);
const AS_DIV = new Set(["SECTION", "ARTICLE", "BLOCKQUOTE", "PRE", "HEADER", "FOOTER", "MAIN", "ASIDE", "TR", "TABLE", "TBODY", "DL", "DT", "DD", "FIGURE", "FIGCAPTION"]);
const FONT_PX = { 1: 10, 2: 13, 3: 16, 4: 18, 5: 24, 6: 32, 7: 48 };
const BLOCK = new Set(["P", "DIV", "H1", "H2", "H3", "H4", "H5", "H6", "LI", "UL", "OL"]);
const RE_COLOR = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%/]+\)|[a-z]{3,20})$/i;

function cleanStyle(src, dst, o) {
  const st = src.style;
  if (!st) return;
  if (o.keepColor) {
    const c = st.getPropertyValue("color").trim();
    if (c && RE_COLOR.test(c) && c !== "inherit" && c !== "transparent") dst.style.color = c;
  }
  if (o.keepSize) {
    const m = /^(\d{1,3}(?:\.\d+)?)px$/.exec(st.getPropertyValue("font-size").trim());
    if (m) dst.style.fontSize = Math.min(96, Math.max(8, parseFloat(m[1]))) + "px";
  }
  const w = st.getPropertyValue("font-weight").trim();
  if (/^(bold|bolder|[6-9]00)$/.test(w)) dst.style.fontWeight = "700";
  if (st.getPropertyValue("font-style").trim() === "italic") dst.style.fontStyle = "italic";
  if (/underline/.test(st.getPropertyValue("text-decoration") + " " + st.getPropertyValue("text-decoration-line"))) dst.style.textDecoration = "underline";
  const a = (st.getPropertyValue("text-align") || src.getAttribute("align") || "").trim();
  if (/^(left|center|right|justify)$/.test(a)) dst.style.textAlign = a;
}

export function sanitize(html, opts) {
  const o = Object.assign({ keepColor: true, keepSize: true }, opts || {});
  if (!html) return "";
  const doc = new DOMParser().parseFromString("<body>" + String(html) + "</body>", "text/html");
  const out = document.createElement("div");
  (function walk(src, dst) {
    src.childNodes.forEach((n) => {
      if (n.nodeType === 3) { dst.appendChild(document.createTextNode(n.nodeValue)); return; }
      if (n.nodeType !== 1) return;
      let tag = n.nodeName.toUpperCase();
      if (DROP.has(tag)) return;
      if (tag === "B") tag = "STRONG"; else if (tag === "I") tag = "EM"; else if (tag === "FONT") tag = "SPAN"; else if (tag === "STRIKE" || tag === "DEL") tag = "S";
      else if (AS_DIV.has(tag)) tag = "DIV";
      if (!KEEP.has(tag)) { walk(n, dst); return; }
      const el = document.createElement(tag.toLowerCase());
      if (tag !== "BR") {
        cleanStyle(n, el, o);
        if (tag === "OL") {
          const lt = (n.getAttribute("type") || "").trim();
          if (/^[aAiI1]$/.test(lt)) el.setAttribute("type", lt);
          const ls = parseInt(n.getAttribute("start") || "", 10);
          if (ls >= 1 && ls <= 9999) el.setAttribute("start", String(ls));
        }
        if (tag === "A") {
          const href = (n.getAttribute("href") || "").trim();
          if (/^https?:\/\//i.test(href)) { el.setAttribute("href", href); el.setAttribute("target", "_blank"); el.setAttribute("rel", "noopener noreferrer"); }
        }
        if (n.nodeName.toUpperCase() === "FONT") {
          const col = n.getAttribute("color");
          if (o.keepColor && col && RE_COLOR.test(col)) el.style.color = col;
          const sz = FONT_PX[n.getAttribute("size")];
          if (o.keepSize && sz && !el.style.fontSize) el.style.fontSize = sz + "px";
        }
        walk(n, el);
      }
      dst.appendChild(el);
    });
  })(doc.body, out);
  out.querySelectorAll("p, div, h1, h2, h3, h4, h5, h6, span, strong, em, u, s").forEach((e) => { if (!e.firstChild) e.remove(); });
  return out.innerHTML;
}

export function toText(html) {
  if (!html) return "";
  const doc = new DOMParser().parseFromString("<body>" + String(html) + "</body>", "text/html");
  const out = [];
  (function walk(n) {
    n.childNodes.forEach((ch) => {
      if (ch.nodeType === 3) out.push(ch.nodeValue);
      else if (ch.nodeType === 1) {
        const t = ch.nodeName.toUpperCase();
        if (t === "SCRIPT" || t === "STYLE") return;
        if (t === "BR") { out.push("\n"); return; }
        if (t === "LI") out.push("• ");
        walk(ch);
        if (BLOCK.has(t)) out.push("\n");
      }
    });
  })(doc.body);
  return out.join("").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
const cache = new Map();
export function plainOf(task) {
  const k = task.id + ":" + task.updatedAt;
  if (cache.has(k)) return cache.get(k);
  const v = toText(task.notes);
  if (cache.size > 2000) cache.clear();
  cache.set(k, v);
  return v;
}
