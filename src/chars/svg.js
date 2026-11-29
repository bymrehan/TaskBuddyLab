/* Character renderer — builds an original, rigged SVG for a cast member.
   Every moving part is its own group so CSS/JS can animate it:
     .c-shadow  .c-rig (whole body: hop / squash)  .c-leg-l/.c-leg-r  .c-arm-l/.c-arm-r
     .c-body-g (breathing)  .c-eyes (blink)  .c-pupils (look-at, via --px/--py)
     .c-lid (sleepy / focused lids)  .c-brow-l/.c-brow-r  .m-* (mouth shapes)  .fx-* (effects)
   Expressions are switched with data-mouth / data-eyes / data-brows / data-lids / data-fx
   attributes on the root (see EXPRESSIONS), so changing mood never rebuilds the DOM. */
import { castOf, VARIANTS } from "./cast.js";
import { hueShift, mix } from "../core/util.js";

const INK = "#231c33";

/* Geometry per body shape (viewBox 0 0 100 120, ground at y≈114). */
const SHAPES = {
  round:  { body: (c) => `<ellipse cx="50" cy="72" rx="31" ry="30" ${c}/>`, top: 42, eyeY: 66, eyeDx: 10.5, mouthY: 80, sh: [[21, 76], [79, 76]], hipY: 98, belly: [50, 85, 19, 12], legLen: 13, cheekY: 76, cheekDx: 19 },
  bean:   { body: (c) => `<path d="M33 40 C45 30 70 34 74 52 C79 74 78 94 66 102 C55 109 33 108 26 96 C19 82 21 50 33 40Z" ${c}/>`, top: 34, eyeY: 59, eyeDx: 10, mouthY: 73, sh: [[24, 74], [76, 72]], hipY: 101, belly: [50, 88, 16, 12], legLen: 11, cheekY: 69, cheekDx: 18 },
  tall:   { body: (c) => `<rect x="28" y="28" width="44" height="78" rx="22" ${c}/>`, top: 28, eyeY: 54, eyeDx: 9.5, mouthY: 67, sh: [[29, 72], [71, 72]], hipY: 103, belly: [50, 88, 14, 13], legLen: 10, cheekY: 63, cheekDx: 16 },
  mochi:  { body: (c) => `<path d="M16 100 C14 66 31 46 50 46 C69 46 86 66 84 100 C84 106 74 108 50 108 C26 108 16 106 16 100Z" ${c}/>`, top: 46, eyeY: 74, eyeDx: 12, mouthY: 85, sh: [[19, 92], [81, 92]], hipY: 105, belly: [50, 96, 22, 8], legLen: 7, cheekY: 83, cheekDx: 22 },
  square: { body: (c) => `<rect x="20" y="40" width="60" height="64" rx="22" ${c}/>`, top: 40, eyeY: 64, eyeDx: 11, mouthY: 78, sh: [[21, 78], [79, 78]], hipY: 101, belly: [50, 88, 18, 11], legLen: 12, cheekY: 74, cheekDx: 20 },
  pear:   { body: (c) => `<path d="M50 38 C62 38 68 48 70 60 C74 70 84 80 82 94 C80 106 66 108 50 108 C34 108 20 106 18 94 C16 80 26 70 30 60 C32 48 38 38 50 38Z" ${c}/>`, top: 38, eyeY: 62, eyeDx: 9.5, mouthY: 75, sh: [[27, 80], [73, 80]], hipY: 104, belly: [50, 92, 20, 11], legLen: 9, cheekY: 71, cheekDx: 17 },
  bot:    { body: (c) => `<rect x="23" y="38" width="54" height="66" rx="15" ${c}/>`, top: 38, eyeY: 62, eyeDx: 10, mouthY: 76, sh: [[23, 78], [77, 78]], hipY: 101, belly: null, plate: [30, 47, 40, 38, 11], legLen: 12, cheekY: 72, cheekDx: 16 },
  drop:   { body: (c) => `<path d="M50 30 C58 44 81 60 81 80 C81 98 67 106 50 106 C33 106 19 98 19 80 C19 60 42 44 50 30Z" ${c}/>`, top: 34, eyeY: 74, eyeDx: 10.5, mouthY: 86, sh: [[21, 86], [79, 86]], hipY: 103, belly: [50, 95, 17, 8], legLen: 10, cheekY: 83, cheekDx: 19 },
  gem:    { body: (c) => `<path d="M50 32 L74 58 L50 106 L26 58 Z" ${c}/>`, top: 32, eyeY: 62, eyeDx: 9, mouthY: 74, sh: [[32, 72], [68, 72]], hipY: 102, belly: [50, 86, 14, 10], legLen: 11, cheekY: 70, cheekDx: 15 },
  puff:   { body: (c) => `<path d="M28 88 C20 78 26 66 36 64 C36 52 48 46 58 52 C68 46 80 54 78 64 C88 66 92 78 84 86 C78 92 34 94 28 88Z" ${c}/>`, top: 46, eyeY: 72, eyeDx: 10, mouthY: 82, sh: [[30, 82], [70, 82]], hipY: 100, belly: null, legLen: 9, cheekY: 80, cheekDx: 17 }
};

function accessory(kind, P, g, id) {
  const a = P.acc, b = P.acc2, top = g.top;
  switch (kind) {
    case "sprout":
      return `<g class="acc acc-sway"><path d="M50 ${top + 2} C49 ${top - 6} 51 ${top - 10} 50 ${top - 15}" stroke="${mix(a, INK, 0.25)}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
        <path d="M50 ${top - 12} C42 ${top - 20} 33 ${top - 17} 31 ${top - 10} C38 ${top - 6} 46 ${top - 7} 50 ${top - 12}Z" fill="${a}"/>
        <path d="M50 ${top - 14} C56 ${top - 24} 66 ${top - 24} 69 ${top - 17} C63 ${top - 11} 55 ${top - 10} 50 ${top - 14}Z" fill="${b}"/>
        <path d="M36 ${top - 11} C41 ${top - 13} 45 ${top - 12} 49 ${top - 12}" stroke="${mix(a, "#ffffff", 0.45)}" stroke-width="1" fill="none" opacity=".7"/></g>`;
    case "propeller":
      return `<g class="acc"><path d="M33 ${top + 9} C34 ${top - 3} 66 ${top - 3} 67 ${top + 9} Z" fill="${a}"/>
        <path d="M38 ${top + 1} C44 ${top - 3} 56 ${top - 3} 62 ${top + 1}" stroke="${b}" stroke-width="3.2" fill="none"/>
        <rect x="48.6" y="${top - 9}" width="2.8" height="8" rx="1.4" fill="${mix(a, INK, 0.35)}"/>
        <g class="acc-spin" style="transform-origin:50px ${top - 9}px"><ellipse cx="41" cy="${top - 9}" rx="9" ry="2.6" fill="${b}"/><ellipse cx="59" cy="${top - 9}" rx="9" ry="2.6" fill="${mix(b, a, 0.3)}"/></g>
        <circle cx="50" cy="${top - 9}" r="2.4" fill="${a}"/></g>`;
    case "glasses": {
      const y = g.eyeY, dx = g.eyeDx;
      return `<g class="acc acc-glasses"><circle cx="${50 - dx}" cy="${y}" r="8.6" fill="rgba(255,255,255,.14)" stroke="${a}" stroke-width="2.2"/>
        <circle cx="${50 + dx}" cy="${y}" r="8.6" fill="rgba(255,255,255,.14)" stroke="${a}" stroke-width="2.2"/>
        <path d="M${50 - dx + 8.4} ${y - 1} Q50 ${y - 4} ${50 + dx - 8.4} ${y - 1}" stroke="${a}" stroke-width="2" fill="none"/>
        <path class="glint" d="M${50 - dx - 4} ${y - 4} l3 -2.4" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".8"/></g>`;
    }
    case "nightcap":
      return `<g class="acc acc-flop"><path d="M30 ${top + 12} C32 ${top - 6} 58 ${top - 14} 74 ${top - 6} C82 ${top - 2} 86 ${top + 8} 88 ${top + 16} C80 ${top + 8} 72 ${top + 4} 66 ${top + 6} C70 ${top + 8} 72 ${top + 12} 70 ${top + 13} Z" fill="${a}"/>
        <path d="M28 ${top + 13} C40 ${top + 6} 60 ${top + 6} 72 ${top + 13}" stroke="${b}" stroke-width="5" fill="none" stroke-linecap="round"/>
        <circle cx="88" cy="${top + 18}" r="5" fill="${b}"/><circle cx="86.5" cy="${top + 16.5}" r="1.6" fill="#fff" opacity=".8"/></g>`;
    case "headband":
      return `<g class="acc"><path d="M21 ${g.eyeY - 13} C35 ${g.eyeY - 19} 65 ${g.eyeY - 19} 79 ${g.eyeY - 13} L79 ${g.eyeY - 6} C65 ${g.eyeY - 12} 35 ${g.eyeY - 12} 21 ${g.eyeY - 6} Z" fill="${a}"/>
        <path d="M22 ${g.eyeY - 9.5} C36 ${g.eyeY - 15} 64 ${g.eyeY - 15} 78 ${g.eyeY - 9.5}" stroke="${b}" stroke-width="2.2" fill="none"/>
        <g class="acc-flutter" style="transform-origin:80px ${g.eyeY - 10}px"><path d="M79 ${g.eyeY - 11} l11 -3 l-3 6 Z" fill="${a}"/><path d="M79 ${g.eyeY - 9} l10 5 l-6 2 Z" fill="${mix(a, INK, 0.1)}"/></g></g>`;
    case "crown":
      return `<g class="acc acc-bob"><path d="M36 ${top + 3} L37 ${top - 11} L43.5 ${top - 4} L50 ${top - 14} L56.5 ${top - 4} L63 ${top - 11} L64 ${top + 3} Z" fill="${a}" stroke="${mix(a, INK, 0.3)}" stroke-width="1.2" stroke-linejoin="round"/>
        <circle cx="50" cy="${top - 3}" r="2.6" fill="${b}"/><circle cx="41" cy="${top - 1}" r="1.6" fill="#7fd3ff"/><circle cx="59" cy="${top - 1}" r="1.6" fill="#7fd3ff"/>
        <path d="M38 ${top - 6} l2 -3" stroke="#fff" stroke-width="1.2" stroke-linecap="round" opacity=".8"/></g>`;
    case "antenna":
      return `<g class="acc acc-sway"><rect x="48.8" y="${top - 13}" width="2.4" height="14" rx="1.2" fill="${mix(P.body, INK, 0.35)}"/>
        <circle class="acc-blink" cx="50" cy="${top - 15}" r="4.2" fill="${a}"/><circle cx="48.6" cy="${top - 16.4}" r="1.3" fill="#fff" opacity=".85"/>
        <rect x="16" y="${g.eyeY - 6}" width="7" height="14" rx="3" fill="${mix(P.body, INK, 0.25)}"/><rect x="77" y="${g.eyeY - 6}" width="7" height="14" rx="3" fill="${mix(P.body, INK, 0.25)}"/></g>`;
    case "flower":
      return `<g class="acc acc-sway" style="transform-origin:64px ${top + 18}px"><g transform="translate(63 ${top + 16})">
        ${[0, 72, 144, 216, 288].map((r) => `<ellipse cx="0" cy="-5.2" rx="3.6" ry="5" fill="${a}" transform="rotate(${r})"/>`).join("")}
        <circle r="3.3" fill="${b}"/><circle cx="-1" cy="-1" r="1" fill="#fff" opacity=".8"/></g>
        <path d="M44 ${top + 12} C46 ${top + 6} 50 ${top + 4} 52 ${top + 1}" stroke="${P.shade}" stroke-width="2" fill="none" stroke-linecap="round" opacity=".8"/></g>`;
    case "halo":
      return `<g class="acc acc-bob"><ellipse cx="50" cy="${top - 12}" rx="14" ry="4.5" fill="none" stroke="${a}" stroke-width="3.4" opacity=".95"/><ellipse cx="50" cy="${top - 12}" rx="14" ry="4.5" fill="none" stroke="#fff" stroke-width="1.2" opacity=".6"/></g>`;
    case "bowtie":
      return `<g class="acc" transform="translate(50 ${g.mouthY + 14})"><path d="M0 0 L-11 -7 L-11 7 Z" fill="${a}"/><path d="M0 0 L11 -7 L11 7 Z" fill="${mix(a, INK, 0.12)}"/><circle r="3.4" fill="${b}" stroke="${mix(b, INK, 0.25)}" stroke-width="1"/></g>`;
    case "cap":
      return `<g class="acc"><path d="M28 ${top + 10} C30 ${top - 8} 70 ${top - 8} 72 ${top + 10} L72 ${top + 12} L28 ${top + 12} Z" fill="${a}"/><ellipse cx="50" cy="${top - 8}" rx="5" ry="3" fill="${b}"/><path d="M72 ${top + 10} q14 1 18 7 q-10 2 -18 -1 Z" fill="${mix(a, INK, 0.15)}"/></g>`;
    case "spark":
      return `<g class="acc acc-flicker" style="transform-origin:50px ${top + 2}px"><path d="M50 ${top - 14} C54 ${top - 6} 58 ${top - 2} 56 ${top + 4} C54 ${top + 8} 46 ${top + 8} 44 ${top + 4} C42 ${top - 2} 46 ${top - 6} 50 ${top - 14}Z" fill="${a}"/><path d="M50 ${top - 6} C52 ${top - 2} 54 ${top} 53 ${top + 3} C52 ${top + 5} 48 ${top + 5} 47 ${top + 3} C46 ${top} 48 ${top - 2} 50 ${top - 6}Z" fill="${b}"/></g>`;
    case "scarf":
      return `<g class="acc"><path d="M28 ${g.mouthY + 18} C40 ${g.mouthY + 12} 60 ${g.mouthY + 12} 72 ${g.mouthY + 18} L70 ${g.mouthY + 26} C58 ${g.mouthY + 20} 42 ${g.mouthY + 20} 30 ${g.mouthY + 26} Z" fill="${a}"/><path d="M62 ${g.mouthY + 22} L68 ${g.mouthY + 40} L58 ${g.mouthY + 40} Z" fill="${mix(a, INK, 0.15)}"/></g>`;
    case "beanie":
      return `<g class="acc"><path d="M30 ${top + 8} C32 ${top - 10} 68 ${top - 10} 70 ${top + 8} L70 ${top + 11} L30 ${top + 11} Z" fill="${a}"/><rect x="28" y="${top + 8}" width="44" height="7" rx="3.5" fill="${mix(a, INK, 0.2)}"/><circle cx="50" cy="${top - 12}" r="5" fill="${b}"/></g>`;
    case "bow":
      return `<g class="acc acc-sway" style="transform-origin:68px ${top + 4}px"><g transform="translate(68 ${top})"><path d="M0 0 L-12 -8 L-12 8 Z" fill="${a}"/><path d="M0 0 L12 -8 L12 8 Z" fill="${mix(a, INK, 0.12)}"/><circle r="3.6" fill="${b}"/></g></g>`;
    default: return "";
  }
}

let counter = 0;
/* opts: { id, variant, mini }  → returns an SVG string (no user data inside). */
export function characterSVG(opts) {
  const base = castOf(opts.id);
  const v = VARIANTS[(opts.variant || 0) % VARIANTS.length];
  const P = {};
  Object.entries(base.palette).forEach(([k, c]) => { P[k] = v.shift && k !== "cheek" ? hueShift(c, v.shift) : c; });
  const g = SHAPES[base.shape] || SHAPES.round;
  const uid = "tfc" + (++counter).toString(36);
  const light = mix(P.body, "#ffffff", 0.42), edge = mix(P.shade, INK, 0.28);
  const bodyAttrs = `fill="url(#${uid}b)" stroke="${edge}" stroke-width="1.4"`;
  const lx = 50 - g.eyeDx, rx = 50 + g.eyeDx, ey = g.eyeY, my = g.mouthY;
  const hipY = g.hipY, legEnd = Math.min(113, hipY + g.legLen);
  const [[slx, sly], [srx, sry]] = g.sh;

  const leg = (side, x) => `<g class="c-leg c-leg-${side}" style="transform-origin:${x}px ${hipY}px">
      <path d="M${x} ${hipY} L${x} ${legEnd - 2}" stroke="${P.limb}" stroke-width="7.5" stroke-linecap="round"/>
      <ellipse cx="${x + (side === "l" ? -1.5 : 1.5)}" cy="${legEnd + 0.5}" rx="7.2" ry="4" fill="${mix(P.limb, INK, 0.12)}"/></g>`;
  const arm = (side, x, y) => {
    const dir = side === "l" ? -1 : 1;
    return `<g class="c-arm c-arm-${side}" style="transform-origin:${x}px ${y}px">
      <path d="M${x} ${y} Q${x + dir * 8} ${y + 4} ${x + dir * 10} ${y + 13}" stroke="${P.limb}" stroke-width="6.5" stroke-linecap="round" fill="none"/>
      <circle cx="${x + dir * 10.4}" cy="${y + 14}" r="4.3" fill="${mix(P.limb, "#ffffff", 0.08)}"/></g>`;
  };
  const eye = (cx, side) => `<g class="c-eye c-eye-${side}">
      <clipPath id="${uid}c${side}"><ellipse cx="${cx}" cy="${ey}" rx="6.4" ry="7.4"/></clipPath>
      <ellipse cx="${cx}" cy="${ey}" rx="6.4" ry="7.4" fill="#fffdf9"/>
      <g clip-path="url(#${uid}c${side})">
        <g class="c-pupil"><circle cx="${cx}" cy="${ey + 0.6}" r="4.2" fill="${INK}"/><circle cx="${cx - 1.6}" cy="${ey - 1.3}" r="1.7" fill="#fff"/><circle cx="${cx + 1.5}" cy="${ey + 2}" r=".75" fill="#fff" opacity=".8"/></g>
        <rect class="c-lid" x="${cx - 8}" y="${ey - 8.5}" width="16" height="17" fill="${P.body}"/>
      </g></g>`;
  const browY = ey - 10.5;
  const svg = `<svg class="tfc" viewBox="0 0 100 120" data-mouth="smile" data-eyes="open" data-brows="calm" data-lids="open" data-fx="none" role="img" aria-label="${base.name}" style="--c-body:${P.body}">
  <defs>
    <radialGradient id="${uid}b" cx="36%" cy="30%" r="78%"><stop offset="0" stop-color="${light}"/><stop offset=".55" stop-color="${P.body}"/><stop offset="1" stop-color="${P.shade}"/></radialGradient>
  </defs>
  <ellipse class="c-shadow" cx="50" cy="114.5" rx="25" ry="4.2" fill="rgba(25,18,40,.2)"/>
  <g class="c-rig">
    ${leg("l", 50 - 9.5)}${leg("r", 50 + 9.5)}
    ${arm("l", slx, sly)}
    <g class="c-body-g">
      ${g.body(bodyAttrs)}
      ${g.belly ? `<ellipse cx="${g.belly[0]}" cy="${g.belly[1]}" rx="${g.belly[2]}" ry="${g.belly[3]}" fill="${P.belly}" opacity=".55"/>` : ""}
      ${g.plate ? `<rect x="${g.plate[0]}" y="${g.plate[1]}" width="${g.plate[2]}" height="${g.plate[3]}" rx="${g.plate[4]}" fill="${P.belly}" opacity=".9"/><rect x="${g.plate[0] + 3}" y="${g.plate[1] + 2.5}" width="12" height="3" rx="1.5" fill="#fff" opacity=".6"/>` : ""}
      <ellipse cx="38" cy="${g.top + 12}" rx="9" ry="5" fill="#fff" opacity=".22" transform="rotate(-24 38 ${g.top + 12})"/>
      ${base.acc !== "glasses" ? accessory(base.acc, P, g, uid) : ""}
      <g class="c-face">
        <g class="c-cheeks"><ellipse cx="${50 - g.cheekDx}" cy="${g.cheekY}" rx="4.6" ry="2.7" fill="${P.cheek}" opacity=".5"/><ellipse cx="${50 + g.cheekDx}" cy="${g.cheekY}" rx="4.6" ry="2.7" fill="${P.cheek}" opacity=".5"/></g>
        <g class="c-eyes">${eye(lx, "l")}${eye(rx, "r")}</g>
        <g class="c-eyes-happy" stroke="${INK}" stroke-width="2.6" fill="none" stroke-linecap="round"><path d="M${lx - 5} ${ey + 1.5} Q${lx} ${ey - 5} ${lx + 5} ${ey + 1.5}"/><path d="M${rx - 5} ${ey + 1.5} Q${rx} ${ey - 5} ${rx + 5} ${ey + 1.5}"/></g>
        <g class="c-eyes-closed" stroke="${INK}" stroke-width="2.4" fill="none" stroke-linecap="round"><path d="M${lx - 5} ${ey} Q${lx} ${ey + 4} ${lx + 5} ${ey}"/><path d="M${rx - 5} ${ey} Q${rx} ${ey + 4} ${rx + 5} ${ey}"/></g>
        <g class="c-brows" stroke="${mix(P.shade, INK, 0.55)}" stroke-width="2.4" stroke-linecap="round" fill="none">
          <path class="c-brow-l" d="M${lx - 4.5} ${browY} Q${lx} ${browY - 2} ${lx + 4.5} ${browY}"/>
          <path class="c-brow-r" d="M${rx - 4.5} ${browY} Q${rx} ${browY - 2} ${rx + 4.5} ${browY}"/></g>
        <g class="c-mouth" stroke-linecap="round" stroke-linejoin="round">
          <path class="m m-smile" d="M${50 - 6} ${my - 1} Q50 ${my + 5} ${50 + 6} ${my - 1}" stroke="${INK}" stroke-width="2.4" fill="none"/>
          <g class="m m-grin"><path d="M${50 - 7.5} ${my - 2} Q50 ${my + 10} ${50 + 7.5} ${my - 2} Z" fill="${INK}"/><ellipse cx="50" cy="${my + 3.6}" rx="3.8" ry="2" fill="#ff7c93"/></g>
          <ellipse class="m m-open" cx="50" cy="${my + 1}" rx="3.3" ry="4.2" fill="${INK}"/>
          <ellipse class="m m-small" cx="50" cy="${my + 0.5}" rx="2" ry="2.3" fill="${INK}"/>
          <path class="m m-flat" d="M${50 - 4.5} ${my + 0.5} L${50 + 4.5} ${my + 0.5}" stroke="${INK}" stroke-width="2.4"/>
          <path class="m m-frown" d="M${50 - 5.5} ${my + 3} Q50 ${my - 2.5} ${50 + 5.5} ${my + 3}" stroke="${INK}" stroke-width="2.4" fill="none"/>
          <path class="m m-wobble" d="M${50 - 7} ${my + 1.5} q1.75 -2.2 3.5 0 t3.5 0 t3.5 0 t3.5 0" stroke="${INK}" stroke-width="2.2" fill="none"/>
          <path class="m m-smirk" d="M${50 - 6} ${my + 1.5} Q${50 + 1} ${my + 3.5} ${50 + 6.5} ${my - 2.5}" stroke="${INK}" stroke-width="2.4" fill="none"/>
        </g>
        ${base.acc === "glasses" ? accessory(base.acc, P, g, uid) : ""}
      </g>
    </g>
    ${arm("r", srx, sry)}
    <g class="fx fx-sweat"><path d="M${rx + 12} ${ey - 14} C${rx + 15} ${ey - 9} ${rx + 17} ${ey - 6} ${rx + 14.5} ${ey - 3.5} C${rx + 12} ${ey - 1.5} ${rx + 9.5} ${ey - 4} ${rx + 10.5} ${ey - 7} Z" fill="#7cc8ff" stroke="#3d9be0" stroke-width=".8"/></g>
    <g class="fx fx-anger" transform="translate(${rx + 12} ${g.top + 2})"><path d="M-5 -1 Q-1 -1 -1 -5 M1 -5 Q1 -1 5 -1 M5 1 Q1 1 1 5 M-1 5 Q-1 1 -5 1" stroke="#ff4d5e" stroke-width="2.2" fill="none" stroke-linecap="round"/></g>
    <g class="fx fx-tear"><path d="M${lx - 2} ${ey + 6} C${lx - 1} ${ey + 9} ${lx + 1} ${ey + 11} ${lx - 1} ${ey + 13} C${lx - 3.5} ${ey + 14} ${lx - 4.5} ${ey + 11} ${lx - 2} ${ey + 6}Z" fill="#8fd3ff"/></g>
    <g class="fx fx-zzz" fill="${mix(P.shade, INK, 0.4)}" font-family="Fredoka, Inter, sans-serif" font-weight="700">
      <text class="z1" x="${rx + 8}" y="${g.top + 4}" font-size="9">z</text><text class="z2" x="${rx + 14}" y="${g.top - 4}" font-size="11">z</text><text class="z3" x="${rx + 21}" y="${g.top - 13}" font-size="13">Z</text></g>
    <g class="fx fx-spark">
      <path class="s1" d="M14 ${g.top + 6} l2 -5 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 Z" fill="#ffd34e"/>
      <path class="s2" d="M84 ${g.top - 4} l1.5 -4 l1.5 4 l4 1.5 l-4 1.5 l-1.5 4 l-1.5 -4 l-4 -1.5 Z" fill="#ff8fb5"/>
      <path class="s3" d="M88 ${g.top + 26} l1.2 -3 l1.2 3 l3 1.2 l-3 1.2 l-1.2 3 l-1.2 -3 l-3 -1.2 Z" fill="#7fd3ff"/></g>
    <g class="fx fx-q" font-family="Fredoka, Inter, sans-serif" font-weight="700" font-size="16" fill="${mix(P.shade, INK, 0.3)}"><text x="${rx + 10}" y="${g.top + 4}">?</text></g>
  </g>
</svg>`;
  return svg;
}

/* Expression presets → data-* attributes on the root svg. */
export const EXPRESSIONS = {
  neutral:      { mouth: "smile", eyes: "open", brows: "calm", lids: "open", fx: "none" },
  happy:        { mouth: "smile", eyes: "open", brows: "up", lids: "open", fx: "none" },
  excited:      { mouth: "grin", eyes: "open", brows: "high", lids: "open", fx: "spark" },
  celebrating:  { mouth: "grin", eyes: "happy", brows: "high", lids: "open", fx: "spark" },
  focused:      { mouth: "flat", eyes: "open", brows: "focus", lids: "low", fx: "none" },
  worried:      { mouth: "wobble", eyes: "open", brows: "worried", lids: "open", fx: "sweat" },
  annoyed:      { mouth: "smirk", eyes: "open", brows: "angry", lids: "half", fx: "anger" },
  disappointed: { mouth: "frown", eyes: "open", brows: "sad", lids: "half", fx: "tear" },
  sleepy:       { mouth: "small", eyes: "open", brows: "calm", lids: "sleepy", fx: "zzz" },
  asleep:       { mouth: "small", eyes: "closed", brows: "calm", lids: "open", fx: "zzz" },
  confused:     { mouth: "smirk", eyes: "open", brows: "quizzical", lids: "open", fx: "q" },
  surprised:    { mouth: "open", eyes: "open", brows: "high", lids: "open", fx: "none" }
};
export function applyExpression(svgEl, emotion) {
  const e = EXPRESSIONS[emotion] || EXPRESSIONS.neutral;
  const d = svgEl.dataset;
  if (d.mouthLock !== "1") d.mouth = e.mouth;
  d.eyes = e.eyes; d.brows = e.brows; d.lids = e.lids; d.fx = e.fx; d.emotion = emotion;
  d.baseMouth = e.mouth;
}
