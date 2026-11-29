/* UI designs for the homepage (Normal & Creative modes) — the TaskBuddyLab design
   system By MRehan.
   A design is more than colours: it sets the layout of every homepage block,
   the typography, the clock treatment, the search bar shape, shortcut tiles
   and panel style (see styles/looks.css, .ds-<id>). Wallpapers are chosen
   separately; their tone/accent feed into the design so text stays readable.

   Geometry is in % of the window. The bottom ~12% is kept free: it's the
   ground where the buddies walk. */

const NORMAL_BASE = {
  bookmarks: { x: 0, y: 0, w: 100, h: 4.6 },
  toolbar: { x: 50, y: 5.4, w: 49, h: 6 },
  clock: { x: 30, y: 15, w: 40, h: 14 },
  search: { x: 26, y: 33, w: 48, h: 7 },
  shortcuts: { x: 20, y: 44, w: 60, h: 16 },
  tasks: { x: 75.5, y: 13, w: 22.5, h: 50 },
  reminders: { x: 2, y: 13, w: 21, h: 30 },
  notes: { x: 2, y: 47, w: 18, h: 37 },
  nudges: { x: 75.5, y: 66, w: 22.5, h: 18 }
};
const clone = (o) => JSON.parse(JSON.stringify(o));
const withN = (patch) => Object.assign(clone(NORMAL_BASE), patch || {});

export const DESIGNS = [
  {
    id: "lumen", name: "Lumen", mood: "Light-filled glass — frosted panels, an airy clock and soft gradient accents.",
    clock: "airy", search: "glass", tiles: "glass", panel: "glass",
    normal: withN(),
    creative: withN({ clock: { x: 25, y: 10, w: 50, h: 18 }, search: { x: 28, y: 39, w: 44, h: 7 }, shortcuts: { x: 24, y: 50, w: 52, h: 15 }, tasks: { x: 2, y: 13, w: 21, h: 55 }, reminders: { x: 77, y: 13, w: 21, h: 30 }, notes: { x: 77, y: 42, w: 21, h: 42 }, nudges: { x: 2, y: 70, w: 21, h: 16 } })
  },
  {
    id: "paper", name: "Paper", mood: "Clean and familiar — the comfort of the browser's own new tab, on paper-white cards.",
    clock: "clean", search: "pill", tiles: "circle", panel: "card",
    normal: withN(),
    creative: withN({ tasks: { x: 2, y: 13, w: 22, h: 52 }, reminders: { x: 76, y: 13, w: 22, h: 30 }, notes: { x: 76, y: 40, w: 22, h: 44 }, nudges: { x: 2, y: 67, w: 22, h: 18 } })
  },
  {
    id: "noir", name: "Noir", mood: "Dark premium — hairline borders, amber details and refined uppercase micro-type.",
    clock: "elegant", search: "hairline", tiles: "hairline", panel: "noir",
    normal: withN(),
    creative: withN({ clock: { x: 28, y: 14, w: 44, h: 16 }, search: { x: 30, y: 34, w: 40, h: 6 }, shortcuts: { x: 26, y: 44, w: 48, h: 14 }, tasks: { x: 74, y: 13, w: 24, h: 54 }, reminders: { x: 2, y: 13, w: 21, h: 30 }, notes: { x: 2, y: 42, w: 20, h: 42 } })
  },
  {
    id: "pulse", name: "Pulse", mood: "A futuristic heads-up display — angular cuts, glowing accents, tech type.",
    clock: "digital", search: "hud", tiles: "hud", panel: "hud",
    normal: withN(),
    creative: withN({ clock: { x: 4, y: 11, w: 34, h: 14 }, search: { x: 4, y: 34, w: 38, h: 7 }, shortcuts: { x: 4, y: 45, w: 38, h: 20 }, tasks: { x: 67, y: 34, w: 30, h: 50 }, reminders: { x: 67, y: 12, w: 30, h: 20 }, notes: { x: 44, y: 41, w: 21, h: 40 }, nudges: { x: 4, y: 66, w: 30, h: 18 } })
  },
  {
    id: "folio", name: "Folio", mood: "Editorial magazine typography — a grand serif date, an underlined search, calm columns.",
    clock: "serif", search: "underline", tiles: "list", panel: "paper",
    normal: withN(),
    creative: withN({ clock: { x: 5, y: 12, w: 50, h: 18 }, search: { x: 5, y: 34, w: 42, h: 6 }, shortcuts: { x: 5, y: 44, w: 42, h: 18 }, tasks: { x: 60, y: 12, w: 35, h: 50 }, notes: { x: 60, y: 64, w: 35, h: 20 }, reminders: { x: 5, y: 66, w: 30, h: 18 }, nudges: { x: 36, y: 66, w: 22, h: 18 } })
  },
  {
    id: "drift", name: "Drift", mood: "Almost nothing — a quiet clock, a single line to search, room to breathe.",
    clock: "corner", search: "line", tiles: "dots", panel: "bare",
    normal: withN({ clock: { x: 3, y: 8, w: 30, h: 10 }, search: { x: 30, y: 40, w: 40, h: 6 }, shortcuts: { x: 30, y: 49, w: 40, h: 8 } }),
    creative: withN({ clock: { x: 3, y: 8, w: 30, h: 10 }, search: { x: 30, y: 42, w: 40, h: 6 }, shortcuts: { x: 30, y: 51, w: 40, h: 8 }, tasks: { x: 78, y: 13, w: 20, h: 42 }, reminders: { x: 78, y: 58, w: 20, h: 26 }, notes: { x: 3, y: 22, w: 17, h: 40 } })
  },
  {
    id: "mono", name: "Mono", mood: "Brutalist monochrome — thick black borders, hard offset shadows, zero blur.",
    clock: "bold", search: "block", tiles: "block", panel: "block",
    normal: withN(),
    creative: withN({ clock: { x: 4, y: 12, w: 40, h: 14 }, search: { x: 4, y: 34, w: 44, h: 7 }, shortcuts: { x: 4, y: 45, w: 44, h: 18 }, tasks: { x: 72, y: 13, w: 26, h: 52 }, reminders: { x: 72, y: 68, w: 26, h: 16 }, notes: { x: 50, y: 45, w: 20, h: 38 } })
  },
  {
    id: "aurora", name: "Aurora", mood: "Colour-drenched and vivid — gradient mesh panels, glowing accents, playful type.",
    clock: "glow", search: "glow", tiles: "glow", panel: "glow",
    normal: withN(),
    creative: withN({ clock: { x: 30, y: 12, w: 40, h: 16 }, search: { x: 27, y: 36, w: 46, h: 7 }, shortcuts: { x: 25, y: 47, w: 50, h: 16 }, tasks: { x: 2, y: 13, w: 23, h: 54 }, reminders: { x: 75, y: 13, w: 23, h: 30 }, notes: { x: 75, y: 42, w: 23, h: 42 }, nudges: { x: 2, y: 70, w: 23, h: 14 } })
  },
  {
    id: "terminal", name: "Terminal", mood: "Phosphor terminal — green-on-black monospace, scanlines, blinking cursor.",
    clock: "mono", search: "term", tiles: "term", panel: "term",
    normal: withN({ clock: { x: 6, y: 10, w: 44, h: 12 }, search: { x: 6, y: 30, w: 52, h: 7 }, shortcuts: { x: 6, y: 41, w: 52, h: 16 } }),
    creative: withN({ clock: { x: 6, y: 10, w: 44, h: 12 }, search: { x: 6, y: 32, w: 52, h: 7 }, shortcuts: { x: 6, y: 43, w: 52, h: 14 }, tasks: { x: 62, y: 10, w: 36, h: 56 }, reminders: { x: 62, y: 69, w: 36, h: 15 }, notes: { x: 6, y: 60, w: 30, h: 24 } })
  },
  {
    id: "candy", name: "Candy", mood: "Sweet pastel pop — chunky rounded shapes, confetti colours, bubbly type.",
    clock: "round", search: "candy", tiles: "candy", panel: "candy",
    normal: withN(),
    creative: withN({ clock: { x: 32, y: 12, w: 36, h: 15 }, search: { x: 28, y: 35, w: 44, h: 7 }, shortcuts: { x: 26, y: 46, w: 48, h: 16 }, tasks: { x: 74, y: 13, w: 24, h: 50 }, reminders: { x: 2, y: 13, w: 22, h: 30 }, notes: { x: 2, y: 42, w: 22, h: 42 }, nudges: { x: 74, y: 66, w: 24, h: 18 } })
  },
  {
    id: "retro", name: "Retro", mood: "80s synthwave — neon grid, chrome type, sunset glow.",
    clock: "neon", search: "neon", tiles: "neon", panel: "neon",
    normal: withN(),
    creative: withN({ clock: { x: 28, y: 12, w: 44, h: 16 }, search: { x: 27, y: 36, w: 46, h: 7 }, shortcuts: { x: 25, y: 47, w: 50, h: 16 }, tasks: { x: 2, y: 13, w: 23, h: 54 }, reminders: { x: 75, y: 13, w: 23, h: 30 }, nudges: { x: 2, y: 70, w: 23, h: 14 } })
  },
  {
    id: "linen", name: "Linen", mood: "Warm minimal paper — cream tones, soft serif, quiet luxury.",
    clock: "soft", search: "soft", tiles: "soft", panel: "soft",
    normal: withN(),
    creative: withN({ clock: { x: 30, y: 14, w: 40, h: 14 }, search: { x: 28, y: 36, w: 44, h: 7 }, shortcuts: { x: 26, y: 47, w: 48, h: 15 }, tasks: { x: 74, y: 13, w: 24, h: 52 }, reminders: { x: 2, y: 13, w: 22, h: 28 }, nudges: { x: 2, y: 44, w: 22, h: 20 } })
  },
  {
    id: "abyss", name: "Abyss", mood: "Deep ocean dark — bioluminescent teal glowing in the depths.",
    clock: "deep", search: "deep", tiles: "deep", panel: "deep",
    normal: withN({ clock: { x: 32, y: 14, w: 36, h: 14 }, search: { x: 28, y: 34, w: 44, h: 7 }, shortcuts: { x: 26, y: 45, w: 48, h: 16 } }),
    creative: withN({ clock: { x: 32, y: 14, w: 36, h: 14 }, search: { x: 28, y: 36, w: 44, h: 7 }, shortcuts: { x: 26, y: 47, w: 48, h: 15 }, tasks: { x: 2, y: 13, w: 23, h: 52 }, reminders: { x: 75, y: 13, w: 23, h: 30 }, nudges: { x: 75, y: 46, w: 23, h: 18 } })
  },
  {
    id: "ember", name: "Ember", mood: "Fiery dark — molten orange glow on charcoal.",
    clock: "bold", search: "glow", tiles: "glow", panel: "glow",
    normal: withN(),
    creative: withN({ clock: { x: 30, y: 12, w: 40, h: 15 }, search: { x: 28, y: 36, w: 44, h: 7 } })
  },
  {
    id: "frost", name: "Frost", mood: "Icy light — crisp blue-white minimalism.",
    clock: "clean", search: "glass", tiles: "glass", panel: "glass",
    normal: withN(),
    creative: withN({ clock: { x: 30, y: 12, w: 40, h: 15 }, search: { x: 28, y: 36, w: 44, h: 7 } })
  },
  {
    id: "matcha", name: "Matcha", mood: "Green tea calm — soft sage minimalism.",
    clock: "soft", search: "soft", tiles: "soft", panel: "soft",
    normal: withN(),
    creative: withN({ clock: { x: 30, y: 12, w: 40, h: 15 }, search: { x: 28, y: 36, w: 44, h: 7 } })
  },
  {
    id: "slate", name: "Slate", mood: "Professional cool gray with steel blue accents.",
    clock: "clean", search: "card", tiles: "card", panel: "card",
    normal: withN(),
    creative: withN({ clock: { x: 30, y: 12, w: 40, h: 15 }, search: { x: 28, y: 36, w: 44, h: 7 } })
  },
  {
    id: "rose", name: "Rosé", mood: "Romantic blush pink elegance.",
    clock: "elegant", search: "soft", tiles: "soft", panel: "soft",
    normal: withN(),
    creative: withN({ clock: { x: 30, y: 12, w: 40, h: 15 }, search: { x: 28, y: 36, w: 44, h: 7 } })
  },
  {
    id: "midnight", name: "Midnight", mood: "Deep navy dark with starlight accents.",
    clock: "glow", search: "deep", tiles: "deep", panel: "deep",
    normal: withN(),
    creative: withN({ clock: { x: 30, y: 12, w: 40, h: 15 }, search: { x: 28, y: 36, w: 44, h: 7 } })
  },
  {
    id: "sunset", name: "Sunset", mood: "Warm gradient dusk — peach to coral.",
    clock: "airy", search: "glass", tiles: "glass", panel: "glass",
    normal: withN(),
    creative: withN({ clock: { x: 30, y: 12, w: 40, h: 15 }, search: { x: 28, y: 36, w: 44, h: 7 } })
  },
  {
    id: "mint", name: "Mint", mood: "Fresh mint and teal energy.",
    clock: "round", search: "candy", tiles: "candy", panel: "candy",
    normal: withN(),
    creative: withN({ clock: { x: 30, y: 12, w: 40, h: 15 }, search: { x: 28, y: 36, w: 44, h: 7 } })
  },
  {
    id: "charcoal", name: "Charcoal", mood: "Dark minimal — near-black with white type.",
    clock: "mono", search: "block", tiles: "block", panel: "block",
    normal: withN(),
    creative: withN({ clock: { x: 30, y: 12, w: 40, h: 15 }, search: { x: 28, y: 36, w: 44, h: 7 } })
  },
  {
    id: "lavender", name: "Lavender", mood: "Soft purple dream.",
    clock: "soft", search: "soft", tiles: "soft", panel: "soft",
    normal: withN(),
    creative: withN({ clock: { x: 30, y: 12, w: 40, h: 15 }, search: { x: 28, y: 36, w: 44, h: 7 } })
  },
  {
    id: "ocean", name: "Ocean", mood: "Deep sea teal and blue.",
    clock: "deep", search: "deep", tiles: "deep", panel: "deep",
    normal: withN(),
    creative: withN({ clock: { x: 30, y: 12, w: 40, h: 15 }, search: { x: 28, y: 36, w: 44, h: 7 } })
  },
  {
    id: "cherry", name: "Cherry", mood: "Bold red playful pop.",
    clock: "bold", search: "glow", tiles: "glow", panel: "glow",
    normal: withN(),
    creative: withN({ clock: { x: 30, y: 12, w: 40, h: 15 }, search: { x: 28, y: 36, w: 44, h: 7 } })
  },
  {
    id: "sand", name: "Dune", mood: "Warm desert sand tones.",
    clock: "serif", search: "paper", tiles: "paper", panel: "paper",
    normal: withN(),
    creative: withN({ clock: { x: 30, y: 12, w: 40, h: 15 }, search: { x: 28, y: 36, w: 44, h: 7 } })
  },
  {
    id: "neon", name: "Neon", mood: "Cyberpunk neon overload.",
    clock: "neon", search: "neon", tiles: "neon", panel: "neon",
    normal: withN(),
    creative: withN({ clock: { x: 30, y: 12, w: 40, h: 15 }, search: { x: 28, y: 36, w: 44, h: 7 } })
  },
  {
    id: "vellum", name: "Vellum", mood: "Aged paper manuscript warmth.",
    clock: "serif", search: "paper", tiles: "paper", panel: "paper",
    normal: withN(),
    creative: withN({ clock: { x: 30, y: 12, w: 40, h: 15 }, search: { x: 28, y: 36, w: 44, h: 7 } })
  },
  {
    id: "storm", name: "Storm", mood: "Dark tempest gray with electric accents.",
    clock: "bold", search: "hud", tiles: "hud", panel: "hud",
    normal: withN(),
    creative: withN({ clock: { x: 30, y: 12, w: 40, h: 15 }, search: { x: 28, y: 36, w: 44, h: 7 } })
  },
  {
    id: "grape", name: "Grape", mood: "Juicy purple playful.",
    clock: "round", search: "candy", tiles: "candy", panel: "candy",
    normal: withN(),
    creative: withN({ clock: { x: 30, y: 12, w: 40, h: 15 }, search: { x: 28, y: 36, w: 44, h: 7 } })
  },
  {
    id: "borealis", name: "Borealis", mood: "Iridescent northern glow — gradient type, glass panels, grotesk type.",
    clock: "glow", search: "glass", tiles: "glass", panel: "glass",
    normal: withN(),
    creative: withN({ clock: { x: 25, y: 10, w: 50, h: 18 }, search: { x: 28, y: 39, w: 44, h: 7 } })
  },
  {
    id: "terra", name: "Terra", mood: "Warm clay and stone — grounded serif dates, earthen calm.",
    clock: "serif", search: "pill", tiles: "card", panel: "card",
    normal: withN(),
    creative: withN({ clock: { x: 27, y: 12, w: 46, h: 16 }, search: { x: 29, y: 37, w: 42, h: 7 } })
  },
  {
    id: "bistro", name: "Bistro", mood: "Parisian café — cream panels, elegant serif, brass details.",
    clock: "elegant", search: "hairline", tiles: "hairline", panel: "paper",
    normal: withN(),
    creative: withN({ clock: { x: 28, y: 13, w: 44, h: 16 }, search: { x: 30, y: 36, w: 40, h: 6 } })
  },
  {
    id: "arcade", name: "Arcade", mood: "Retro game cabinet — chunky tech type, bold primary glow.",
    clock: "digital", search: "hud", tiles: "hud", panel: "hud",
    normal: withN(),
    creative: withN({ clock: { x: 26, y: 11, w: 48, h: 16 }, search: { x: 28, y: 37, w: 44, h: 7 } })
  },
  {
    id: "frostline", name: "Frostline", mood: "Arctic minimal — hairline ice-blue borders, featherweight type.",
    clock: "airy", search: "line", tiles: "dots", panel: "bare",
    normal: withN(),
    creative: withN({ clock: { x: 25, y: 10, w: 50, h: 17 }, search: { x: 29, y: 38, w: 42, h: 6 } })
  },
  {
    id: "hearth", name: "Hearth", mood: "Fireside warmth — deep amber panels, soft rounded corners.",
    clock: "soft", search: "pill", tiles: "glass", panel: "glass",
    normal: withN(),
    creative: withN({ clock: { x: 26, y: 12, w: 48, h: 16 }, search: { x: 28, y: 38, w: 44, h: 7 } })
  },
  {
    id: "porcelain", name: "Porcelain", mood: "Blue-and-white ceramic — delicate lines, airy spacing.",
    clock: "clean", search: "pill", tiles: "circle", panel: "card",
    normal: withN(),
    creative: withN({ clock: { x: 27, y: 11, w: 46, h: 16 }, search: { x: 29, y: 37, w: 42, h: 7 } })
  },
  {
    id: "verdant", name: "Verdant", mood: "Botanical greenhouse — leaf greens, fresh grotesk type.",
    clock: "bold", search: "glass", tiles: "glass", panel: "glass",
    normal: withN(),
    creative: withN({ clock: { x: 25, y: 11, w: 50, h: 17 }, search: { x: 28, y: 38, w: 44, h: 7 } })
  },
  {
    id: "solstice", name: "Solstice", mood: "Midsummer gold — a grand round clock, sun-warm accents.",
    clock: "round", search: "candy", tiles: "candy", panel: "candy",
    normal: withN(),
    creative: withN({ clock: { x: 28, y: 11, w: 44, h: 17 }, search: { x: 29, y: 38, w: 42, h: 7 } })
  },
  {
    id: "cobalt", name: "Cobalt", mood: "Bold monochrome blue — strong grotesk, confident blocks.",
    clock: "bold", search: "hud", tiles: "hud", panel: "hud",
    normal: withN(),
    creative: withN({ clock: { x: 24, y: 11, w: 52, h: 16 }, search: { x: 27, y: 37, w: 46, h: 7 } })
  },
  {
    id: "rosewood", name: "Rosewood", mood: "Deep wood and rose — evening luxury, serif grace notes.",
    clock: "serif", search: "hairline", tiles: "hairline", panel: "noir",
    normal: withN(),
    creative: withN({ clock: { x: 27, y: 13, w: 46, h: 16 }, search: { x: 30, y: 36, w: 40, h: 6 } })
  },
  {
    id: "sorbet", name: "Sorbet", mood: "Pastel scoops — playful rounded type, candy-soft panels.",
    clock: "round", search: "candy", tiles: "candy", panel: "candy",
    normal: withN(),
    creative: withN({ clock: { x: 26, y: 11, w: 48, h: 17 }, search: { x: 28, y: 38, w: 44, h: 7 } })
  },
  {
    id: "onyx", name: "Onyx", mood: "Black gemstone — silver hairlines, gallery-dark panels.",
    clock: "elegant", search: "hairline", tiles: "hairline", panel: "noir",
    normal: withN(),
    creative: withN({ clock: { x: 28, y: 13, w: 44, h: 16 }, search: { x: 30, y: 36, w: 40, h: 6 } })
  },
  {
    id: "canvas", name: "Canvas", mood: "Artist's studio — expressive serif, splashes of colour.",
    clock: "serif", search: "underline", tiles: "list", panel: "paper",
    normal: withN(),
    creative: withN({ clock: { x: 5, y: 12, w: 50, h: 18 }, search: { x: 5, y: 34, w: 42, h: 6 } })
  },
  {
    id: "metro", name: "Metro", mood: "Transit-map clarity — bold grotesk, primary-colour wayfinding.",
    clock: "bold", search: "pill", tiles: "card", panel: "card",
    normal: withN(),
    creative: withN({ clock: { x: 24, y: 11, w: 52, h: 16 }, search: { x: 27, y: 37, w: 46, h: 7 } })
  },
  {
    id: "willow", name: "Willow", mood: "Soft sage calm — gentle serif, breathing-room layout.",
    clock: "soft", search: "line", tiles: "dots", panel: "bare",
    normal: withN(),
    creative: withN({ clock: { x: 26, y: 12, w: 48, h: 16 }, search: { x: 30, y: 39, w: 40, h: 6 } })
  },
  {
    id: "garnet", name: "Garnet", mood: "Deep red gemstone — dramatic dark panels, gold sparks.",
    clock: "deep", search: "hairline", tiles: "hairline", panel: "noir",
    normal: withN(),
    creative: withN({ clock: { x: 27, y: 12, w: 46, h: 17 }, search: { x: 29, y: 37, w: 42, h: 7 } })
  },
  {
    id: "lagoon", name: "Lagoon", mood: "Tropical shallows — teal glass, breezy rounded type.",
    clock: "airy", search: "glass", tiles: "glass", panel: "glass",
    normal: withN(),
    creative: withN({ clock: { x: 25, y: 10, w: 50, h: 18 }, search: { x: 28, y: 39, w: 44, h: 7 } })
  },
  {
    id: "marigold", name: "Marigold", mood: "Sunny marigold cream — cheerful rounded type, warm light.",
    clock: "round", search: "pill", tiles: "circle", panel: "card",
    normal: withN(),
    creative: withN({ clock: { x: 27, y: 11, w: 46, h: 17 }, search: { x: 29, y: 38, w: 42, h: 7 } })
  },
  {
    id: "vesper", name: "Vesper", mood: "Evening prayer calm — dusk violet, quiet elegant type.",
    clock: "elegant", search: "glass", tiles: "glass", panel: "glass",
    normal: withN(),
    creative: withN({ clock: { x: 26, y: 12, w: 48, h: 16 }, search: { x: 28, y: 38, w: 44, h: 7 } })
  },
];
export const designOf = (id) => DESIGNS.find((d) => d.id === id) || DESIGNS[0];

/* ---------- user-created designs ----------
   A custom design inherits a base design's layout & component styling and
   overrides a few variables (accent, font, corner radius). Stored in
   settings.designs as { id, name, base, accent, font, radius }. */
export const isCustomId = (id) => typeof id === "string" && id.startsWith("custom-");
export function customDesign(rec) {
  const base = DESIGNS.find((d) => d.id === rec.base) || DESIGNS[0];
  return Object.assign({}, base, {
    id: rec.id, name: rec.name || "My design",
    mood: "Your own design — " + base.name + " layout with your colours, font and corners.",
    custom: true, baseId: base.id, accent: rec.accent, font: rec.font, radius: rec.radius
  });
}
export const allDesigns = (customs) => DESIGNS.concat((customs || []).map(customDesign));
export const designOfAll = (id, customs) => allDesigns(customs).find((d) => d.id === id) || DESIGNS[0];
