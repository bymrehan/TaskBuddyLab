/* Wallpaper library — original cinematic artwork created for TaskBuddyLab by
   By MRehan (AI-generated originals, bundled locally, no third-party
   images, works offline).
   Each wallpaper declares its tone (light/dark text), an accent colour the
   interface picks up, and a tint hint. In Creative mode the wallpaper gets a
   slow cinematic drift (see styles/looks.css .hw-wall:not(.no-ambient));
   it stops when ambient motion is off, motion is reduced, or the tab hides. */

export const WALLPAPERS = [
  { id: "valley-dawn", name: "Valley Dawn", cat: "Cinematic landscape", tone: "dark", accent: "#ffb45e", tint: "dawn", file: "valley-dawn.jpg" },
  { id: "neo-city", name: "Neon Metropolis", cat: "Futuristic city", tone: "dark", accent: "#36f1ff", tint: "neon", file: "neo-city.jpg" },
  { id: "deep-space", name: "Deep Space", cat: "Space & planets", tone: "dark", accent: "#c58bff", tint: "night", file: "deep-space.jpg" },
  { id: "forest-falls", name: "Forest Falls", cat: "Nature & atmosphere", tone: "dark", accent: "#5ff0c0", tint: "day", file: "forest-falls.jpg" },
  { id: "minimal-dune", name: "Soft Dune", cat: "Minimal premium", tone: "light", accent: "#b98a4e", tint: "day", file: "minimal-dune.jpg" },
  { id: "fluid-ribbons", name: "Fluid Ribbons", cat: "Abstract art", tone: "dark", accent: "#ff7ad9", tint: "night", file: "fluid-ribbons.jpg" },
  { id: "dark-gold", name: "Obsidian Gold", cat: "Dark premium", tone: "dark", accent: "#d6b26a", tint: "night", file: "dark-gold.jpg" },
  { id: "sunset-hills", name: "Sunset Hills", cat: "Colourful & creative", tone: "dark", accent: "#ff8a5c", tint: "dusk", file: "sunset-hills.jpg" },
  { id: "starry-desert", name: "Starry Desert", cat: "Space & planets", tone: "dark", accent: "#9db8ff", tint: "night", file: "starry-desert.jpg" },
  { id: "ocean-surf", name: "Ocean Surf", cat: "Nature & atmosphere", tone: "dark", accent: "#3ee6d8", tint: "day", file: "ocean-surf.jpg" },
  { id: "autumn-lane", name: "Autumn Lane", cat: "Cinematic landscape", tone: "dark", accent: "#ff9e4e", tint: "dusk", file: "autumn-lane.jpg" },
  { id: "lavender-dusk", name: "Lavender Dusk", cat: "Nature & atmosphere", tone: "dark", accent: "#c9a2ff", tint: "dusk", file: "lavender-dusk.jpg" },
  { id: "glacier-cave", name: "Glacier Cave", cat: "Nature & atmosphere", tone: "dark", accent: "#6fd8ff", tint: "night", file: "glacier-cave.jpg" },
  { id: "bamboo-grove", name: "Bamboo Grove", cat: "Nature & atmosphere", tone: "dark", accent: "#7dff9e", tint: "day", file: "bamboo-grove.jpg" },
  { id: "sakura-rain", name: "Sakura Rain", cat: "Colourful & creative", tone: "light", accent: "#ff8fb3", tint: "day", file: "sakura-rain.jpg" },
  { id: "volcano-night", name: "Volcano Night", cat: "Cinematic landscape", tone: "dark", accent: "#ff7a2f", tint: "night", file: "volcano-night.jpg" },
  { id: "city-rain", name: "City Rain", cat: "Futuristic city", tone: "dark", accent: "#ff4fd8", tint: "night", file: "city-rain.jpg" },
  { id: "northern-lights", name: "Northern Lights", cat: "Space & planets", tone: "dark", accent: "#5cff9d", tint: "night", file: "northern-lights.jpg" },
  { id: "tulip-dawn", name: "Tulip Dawn", cat: "Colourful & creative", tone: "light", accent: "#ff5d73", tint: "dawn", file: "tulip-dawn.jpg" },
  { id: "misty-lake", name: "Misty Lake", cat: "Minimal premium", tone: "dark", accent: "#9fd8e8", tint: "dawn", file: "misty-lake.jpg" },
  { id: "crystal-cavern", name: "Crystal Cavern", cat: "Fantasy-inspired artwork", tone: "dark", accent: "#b07cf0", tint: "night", file: "crystal-cavern.jpg" },
  { id: "zen-garden", name: "Zen Garden", cat: "Minimal premium", tone: "light", accent: "#8a9a7a", tint: "dawn", file: "zen-garden.jpg" },
  { id: "neon-grid", name: "Neon Grid", cat: "Abstract art", tone: "dark", accent: "#ff4fd8", tint: "night", file: "neon-grid.jpg" },
  { id: "paper-texture", name: "Paper Texture", cat: "Premium gradients & textures", tone: "light", accent: "#b3a48f", tint: "dawn", file: "paper-texture.jpg" },
  { id: "floating-islands", name: "Floating Islands", cat: "Fantasy-inspired artwork", tone: "light", accent: "#5cc8a8", tint: "dawn", file: "floating-islands.jpg" },
  { id: "brutalist-dawn", name: "Brutalist Dawn", cat: "Modern architectural", tone: "dark", accent: "#c9a86a", tint: "dawn", file: "brutalist-dawn.jpg" },
  { id: "ink-waves", name: "Ink Waves", cat: "Abstract art", tone: "dark", accent: "#40e0d0", tint: "night", file: "ink-waves.jpg" },
  { id: "meadow-mist", name: "Meadow Mist", cat: "Nature & atmospheric", tone: "light", accent: "#ffd34e", tint: "dawn", file: "meadow-mist.jpg" },
  { id: "saturn-rise", name: "Saturn Rise", cat: "Space & planets", tone: "dark", accent: "#e8b86a", tint: "night", file: "saturn-rise.jpg" },
  { id: "ember-forest", name: "Ember Forest", cat: "Dark cinematic", tone: "dark", accent: "#ff7a2f", tint: "night", file: "ember-forest.jpg" },
  { id: "aurora-lake", name: "Aurora Lake", cat: "Space & planets", tone: "dark", accent: "#7dffce", tint: "night", file: "aurora-lake.jpg" },
  { id: "coral-reef", name: "Coral Kingdom", cat: "Nature & atmosphere", tone: "dark", accent: "#ff8a5c", tint: "day", file: "coral-reef.jpg" },
  { id: "balloon-dawn", name: "Balloon Valley", cat: "Cinematic landscape", tone: "light", accent: "#ff7a59", tint: "dawn", file: "balloon-dawn.jpg" },
  { id: "sakura-avenue", name: "Sakura Avenue", cat: "Colourful & creative", tone: "light", accent: "#ff9ec4", tint: "day", file: "sakura-avenue.jpg" },
  { id: "gorge-falls", name: "Gorge Falls", cat: "Nature & atmosphere", tone: "dark", accent: "#4fd8c8", tint: "day", file: "gorge-falls.jpg" },
  { id: "rice-terraces", name: "Emerald Terraces", cat: "Cinematic landscape", tone: "light", accent: "#58c86e", tint: "dawn", file: "rice-terraces.jpg" },
  { id: "winter-cabin", name: "Winter Cabin", cat: "Cinematic landscape", tone: "dark", accent: "#a8c8ff", tint: "night", file: "winter-cabin.jpg" },
  { id: "lighthouse-cove", name: "Lighthouse Cove", cat: "Cinematic landscape", tone: "dark", accent: "#ffd27a", tint: "dusk", file: "lighthouse-cove.jpg" },
  { id: "sunflower-gold", name: "Sunflower Gold", cat: "Colourful & creative", tone: "light", accent: "#ffb400", tint: "day", file: "sunflower-gold.jpg" },
  { id: "jellyfish-glow", name: "Jellyfish Glow", cat: "Nature & atmosphere", tone: "dark", accent: "#b48cff", tint: "night", file: "jellyfish-glow.jpg" },
  { id: "firefly-woods", name: "Firefly Woods", cat: "Nature & atmosphere", tone: "dark", accent: "#ffe066", tint: "night", file: "firefly-woods.jpg" },
  { id: "canyon-bend", name: "Canyon Bend", cat: "Cinematic landscape", tone: "dark", accent: "#e2725b", tint: "dusk", file: "canyon-bend.jpg" },
  { id: "poppy-field", name: "Poppy Field", cat: "Colourful & creative", tone: "light", accent: "#ff4757", tint: "day", file: "poppy-field.jpg" },
  { id: "frozen-lake", name: "Frozen Silence", cat: "Minimal premium", tone: "dark", accent: "#9fd8ff", tint: "dusk", file: "frozen-lake.jpg" },
  { id: "santorini-dusk", name: "Santorini Dusk", cat: "Modern architectural", tone: "light", accent: "#ff9e7a", tint: "dusk", file: "santorini-dusk.jpg" },
  { id: "milkyway-arch", name: "Milkyway Arch", cat: "Space & planets", tone: "dark", accent: "#8fb8ff", tint: "night", file: "milkyway-arch.jpg" },
  { id: "maple-temple", name: "Maple Temple", cat: "Cinematic landscape", tone: "dark", accent: "#ff6b4a", tint: "dusk", file: "maple-temple.jpg" },
  { id: "desert-oasis", name: "Desert Oasis", cat: "Nature & atmosphere", tone: "light", accent: "#38c8a8", tint: "day", file: "desert-oasis.jpg" },
  { id: "glow-beach", name: "Glow Beach", cat: "Nature & atmosphere", tone: "dark", accent: "#4fe3ff", tint: "night", file: "glow-beach.jpg" },
  { id: "cloud-sea", name: "Sea of Clouds", cat: "Minimal premium", tone: "light", accent: "#ffb98a", tint: "dawn", file: "cloud-sea.jpg" }
];
export const wallpaperOf = (id) => WALLPAPERS.find((w) => w.id === id) || null;

/* Rendered artwork for a wallpaper id. Custom uploads are stored as
   "media:<id>" and handled by the caller via Store.getMedia. */
export function wallpaperArt(id) {
  const w = wallpaperOf(id);
  if (!w) return "";
  const src = chrome.runtime.getURL("assets/wallpapers/" + w.file);
  const safe = w.name.replace(/"/g, "&quot;");
  return `<div class="wp-img" role="img" aria-label="${safe} wallpaper" style="background-image:url(&quot;${src}&quot;)"></div>`;
}
