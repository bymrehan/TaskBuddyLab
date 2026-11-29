/* Activity props, drawn in the character's own 100×120 space so they line up
   with any body shape. "back" props render behind the character, "front" ones
   on top. Moving parts use .pr-* classes animated in chars.css. */
const INK = "#3a3150";
const wheel = (cx, cy, r) => `<g class="pr-wheel" style="transform-origin:${cx}px ${cy}px"><circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${INK}" stroke-width="3.2"/>
  <path d="M${cx - r + 2} ${cy} H${cx + r - 2} M${cx} ${cy - r + 2} V${cy + r - 2} M${cx - r * 0.68} ${cy - r * 0.68} L${cx + r * 0.68} ${cy + r * 0.68} M${cx - r * 0.68} ${cy + r * 0.68} L${cx + r * 0.68} ${cy - r * 0.68}" stroke="${INK}" stroke-width="1" opacity=".55"/>
  <circle cx="${cx}" cy="${cy}" r="2.2" fill="${INK}"/></g>`;

export const PROPS = {
  bike: {
    back: `<g class="pr-bike">${wheel(20, 108, 13)}${wheel(82, 108, 13)}
      <path d="M20 108 L50 106 L42 88 Z M42 88 L74 84 L82 108 M50 106 L74 84" fill="none" stroke="#ff6b57" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round"/>
      <path d="M36 86 h13" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><path d="M74 84 l4 -8 h7" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>
      <g class="pr-crank" style="transform-origin:50px 106px"><path d="M44 106 H56" stroke="${INK}" stroke-width="3" stroke-linecap="round"/></g></g>`
  },
  skate: {
    back: `<g class="pr-skate"><path d="M14 112 Q16 117 24 117 H76 Q84 117 86 112" fill="none" stroke="#8b6cf6" stroke-width="4.5" stroke-linecap="round"/>
      <circle class="pr-sk-w" cx="28" cy="121" r="3.6" fill="${INK}"/><circle class="pr-sk-w" cx="72" cy="121" r="3.6" fill="${INK}"/></g>`
  },
  balloon: {
    front: `<g class="pr-balloon"><path d="M88 92 C92 70 86 50 94 22" stroke="#5d5570" stroke-width="1.2" fill="none"/>
      <g class="pr-bob"><ellipse cx="94" cy="6" rx="13" ry="16" fill="#ff6b8a"/><path d="M91 21 l3 4 l3 -4z" fill="#ff6b8a"/><ellipse cx="89" cy="0" rx="3.5" ry="5" fill="#fff" opacity=".5"/></g></g>`
  },
  balloons: {
    front: `<g class="pr-balloon"><path d="M86 90 C80 50 70 20 66 -8 M86 90 C88 50 92 10 96 -20 M86 90 C94 56 108 24 122 -4" stroke="#5d5570" stroke-width="1.1" fill="none"/>
      <g class="pr-bob"><ellipse cx="66" cy="-24" rx="15" ry="18" fill="#ffd34e"/><ellipse cx="96" cy="-38" rx="16" ry="19" fill="#ff6b8a"/><ellipse cx="122" cy="-20" rx="15" ry="18" fill="#7fd3ff"/>
      <ellipse cx="91" cy="-44" rx="4" ry="6" fill="#fff" opacity=".5"/><ellipse cx="61" cy="-30" rx="4" ry="5" fill="#fff" opacity=".5"/></g></g>`
  },
  jetpack: {
    back: `<g class="pr-jet"><rect x="22" y="56" width="14" height="34" rx="6" fill="#9fb0c8" stroke="${INK}" stroke-width="1.5"/><rect x="36" y="58" width="12" height="30" rx="5" fill="#b8c6da" stroke="${INK}" stroke-width="1.5"/>
      <g class="pr-flame"><path d="M24 90 Q29 112 34 90 Z" fill="#ffb13d"/><path d="M38 88 Q42 106 46 88 Z" fill="#ffb13d"/><path d="M26 90 Q29 102 32 90 Z" fill="#fff3b0"/><path d="M40 88 Q42 98 44 88 Z" fill="#fff3b0"/></g></g>`
  },
  umbrella: {
    front: `<g class="pr-umb"><path d="M88 92 V18" stroke="${INK}" stroke-width="2.2"/><path d="M88 92 q0 6 -5 6" stroke="${INK}" stroke-width="2.2" fill="none"/>
      <path d="M52 22 Q88 -14 124 22 Q115 16 106 22 Q97 15 88 22 Q79 15 70 22 Q61 16 52 22Z" fill="#ff6b57"/><path d="M88 -2 Q84 10 70 22 M88 -2 Q92 10 106 22" stroke="#d84a37" stroke-width="1.2" fill="none"/></g>`
  },
  parachute: {
    front: `<g class="pr-chute"><path d="M8 -46 Q50 -96 92 -46 Q81 -52 71 -46 Q61 -53 50 -46 Q39 -53 29 -46 Q19 -52 8 -46Z" fill="#4fd1c5"/>
      <path d="M50 -82 Q44 -62 29 -46 M50 -82 Q56 -62 71 -46" stroke="#2aa79c" stroke-width="1.2" fill="none"/>
      <path d="M8 -46 L26 70 M29 -46 L32 66 M71 -46 L68 66 M92 -46 L74 70" stroke="#5d5570" stroke-width=".9" fill="none"/></g>`
  },
  kite: {
    front: `<g class="pr-kite"><path d="M88 92 C120 40 150 0 168 -62" stroke="#5d5570" stroke-width="1" fill="none"/>
      <g class="pr-kbob" style="transform-origin:168px -62px"><path d="M168 -92 L184 -62 L168 -40 L152 -62 Z" fill="#ffd34e" stroke="#e0a63c" stroke-width="1.2"/><path d="M168 -92 V-40 M152 -62 H184" stroke="#e0a63c" stroke-width="1"/>
      <path d="M168 -40 q-6 10 0 16 q6 8 -2 16" stroke="#ff6b57" stroke-width="1.6" fill="none"/></g></g>`
  },
  juggle: {
    front: `<g class="pr-jug"><circle class="j1" cx="50" cy="30" r="4.6" fill="#ff6b57"/><circle class="j2" cx="50" cy="30" r="4.6" fill="#ffd34e"/><circle class="j3" cx="50" cy="30" r="4.6" fill="#4fd1c5"/></g>`
  }
};
export function propSVG(kind, layer) {
  const p = PROPS[kind];
  const body = p && p[layer];
  return body ? `<svg class="tfp tfp--${layer}" viewBox="0 0 100 120" aria-hidden="true">${body}</svg>` : "";
}
