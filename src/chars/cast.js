/* The TaskBuddyLab cast — original characters By MRehan.
   Pure data (no DOM): safe to import from the service worker.

   Each character has a body shape, a palette, an accessory, a default personality
   ("role") and motion traits. Roles drive dialogue; traits drive animation style.
   When there are more tasks than cast members, colour variants are generated
   (see variantPalette), so every task can still have its own individual. */

export const ROLES = {
  motivator:  { id: "motivator",  name: "Motivator",   blurb: "Cheers you on and keeps the energy up." },
  joker:      { id: "joker",      name: "Joker",       blurb: "Cracks jokes — especially about overdue tasks." },
  coach:      { id: "coach",      name: "Focus coach", blurb: "Calm, serious, keeps you on track." },
  sleepy:     { id: "sleepy",     name: "Dozer",       blurb: "Naps a lot. Wakes up when things get real." },
  competitor: { id: "competitor", name: "Competitor",  blurb: "Treats every task like a championship final." },
  drama:      { id: "drama",      name: "Drama star",  blurb: "Reacts to deadlines like a stage tragedy." },
  planner:    { id: "planner",    name: "Planner",     blurb: "Loves schedules, lists and tidy calendars." },
  dreamer:    { id: "dreamer",    name: "Dreamer",     blurb: "Gentle, kind and quietly encouraging." }
};

export const CAST = [
  {
    id: "pip", name: "Pip", role: "motivator", shape: "round", acc: "sprout",
    palette: { body: "#ffb347", shade: "#f08a24", belly: "#ffe0a8", cheek: "#ff8a7a", limb: "#e9832a", acc: "#4cc38a", acc2: "#2e9c6a" },
    traits: { bounce: 1.25, speed: 1.2, idle: "hop" },
    bio: "A sunny little sprout who believes every task is a tiny adventure."
  },
  {
    id: "bix", name: "Bix", role: "joker", shape: "bean", acc: "propeller",
    palette: { body: "#4fd1c5", shade: "#2aa79c", belly: "#c8f5ef", cheek: "#ff9db0", limb: "#24968c", acc: "#ff5d73", acc2: "#ffd34e" },
    traits: { bounce: 1.1, speed: 1.1, idle: "wiggle" },
    bio: "Professional prankster. Has a joke ready for every overdue task."
  },
  {
    id: "ori", name: "Ori", role: "coach", shape: "tall", acc: "glasses",
    palette: { body: "#6c7cf5", shade: "#4b57d1", belly: "#d6dbff", cheek: "#ff9fb2", limb: "#4350c4", acc: "#1e1b2e", acc2: "#ffd34e" },
    traits: { bounce: 0.7, speed: 0.9, idle: "nod" },
    bio: "Calm and precise. Believes in deep work and one thing at a time."
  },
  {
    id: "mochi", name: "Mochi", role: "sleepy", shape: "mochi", acc: "nightcap",
    palette: { body: "#f4b8d8", shade: "#dc8fb9", belly: "#fff0f7", cheek: "#ff8fb5", limb: "#d685b1", acc: "#8b6cf6", acc2: "#ffffff" },
    traits: { bounce: 0.55, speed: 0.7, idle: "doze" },
    bio: "Soft, sleepy and surprisingly reliable — once fully awake."
  },
  {
    id: "rex", name: "Rex", role: "competitor", shape: "square", acc: "headband",
    palette: { body: "#ff6b57", shade: "#e04a37", belly: "#ffd2c9", cheek: "#ffb199", limb: "#cf4130", acc: "#ffffff", acc2: "#3d7bff" },
    traits: { bounce: 1.35, speed: 1.4, idle: "stretch" },
    bio: "Every checkbox is a trophy. Every deadline is a race."
  },
  {
    id: "duchess", name: "Duchess", role: "drama", shape: "pear", acc: "crown",
    palette: { body: "#b07cf0", shade: "#8b54d6", belly: "#eedcff", cheek: "#ff9ccf", limb: "#7d48c6", acc: "#ffcc3d", acc2: "#ff5d8f" },
    traits: { bounce: 0.95, speed: 0.95, idle: "pose" },
    bio: "Treats every deadline like the final act of an opera."
  },
  {
    id: "bolt", name: "Bolt", role: "planner", shape: "bot", acc: "antenna",
    palette: { body: "#9fb7cc", shade: "#7591aa", belly: "#e6eef5", cheek: "#ff9e7a", limb: "#6d879e", acc: "#ffcc3d", acc2: "#ff6b57" },
    traits: { bounce: 0.8, speed: 1.0, idle: "scan" },
    bio: "A tidy little robot who files every task in perfect order."
  },
  {
    id: "fern", name: "Fern", role: "dreamer", shape: "drop", acc: "flower",
    palette: { body: "#8fd694", shade: "#5fb868", belly: "#e3f7e2", cheek: "#ffa4a4", limb: "#56a85e", acc: "#ff8fb5", acc2: "#ffe066" },
    traits: { bounce: 0.85, speed: 0.85, idle: "sway" },
    bio: "A gentle forest sprite who hums while you work."
  },
  {
    id: "wisp", name: "Wisp", role: "dreamer", shape: "round", acc: "halo",
    palette: { body: "#cdd6ff", shade: "#9aa8ec", belly: "#f2f4ff", cheek: "#ffb3c7", limb: "#8b98d8", acc: "#ffe066", acc2: "#ffffff" },
    traits: { bounce: 0.7, speed: 0.9, idle: "float" },
    bio: "A soft little ghost who drifts by with quiet encouragement."
  },
  {
    id: "tango", name: "Tango", role: "joker", shape: "bean", acc: "bowtie",
    palette: { body: "#ff9e7a", shade: "#e07a52", belly: "#ffe8d9", cheek: "#ff7a9e", limb: "#d16a45", acc: "#2ec4b6", acc2: "#ffcc3d" },
    traits: { bounce: 1.4, speed: 1.25, idle: "dance" },
    bio: "Dances through deadlines. Physically incapable of standing still."
  },
  {
    id: "pebble", name: "Pebble", role: "coach", shape: "square", acc: "cap",
    palette: { body: "#a8b8c8", shade: "#7d92a8", belly: "#eef3f8", cheek: "#ffb08a", limb: "#6d879e", acc: "#ff5d5d", acc2: "#ffffff" },
    traits: { bounce: 0.75, speed: 1.0, idle: "nod" },
    bio: "A steady little rock. Keeps your plan — and your cap — on straight."
  },
  {
    id: "ember", name: "Ember", role: "motivator", shape: "drop", acc: "spark",
    palette: { body: "#ff8a5c", shade: "#e06a38", belly: "#ffd9bd", cheek: "#ff6b6b", limb: "#cf5a30", acc: "#ffcc3d", acc2: "#fff3b0" },
    traits: { bounce: 1.3, speed: 1.3, idle: "flicker" },
    bio: "A tiny flame that never goes out. Neither will you."
  },
  {
    id: "nimbus", name: "Nimbus", role: "dreamer", shape: "puff", acc: "none",
    palette: { body: "#e8f0ff", shade: "#b8c8e8", belly: "#ffffff", cheek: "#ffb3c7", limb: "#a8b8d8", acc: "#8ab8ff", acc2: "#ffffff" },
    traits: { bounce: 0.6, speed: 0.8, idle: "float" },
    bio: "A sleepy little cloud. Drifts through your todo list."
  },
  {
    id: "jolt", name: "Jolt", role: "competitor", shape: "gem", acc: "headband",
    palette: { body: "#ffd34e", shade: "#e0a82e", belly: "#fff3c9", cheek: "#ff9a7a", limb: "#cf8a20", acc: "#ff5d5d", acc2: "#ffffff" },
    traits: { bounce: 1.4, speed: 1.5, idle: "stretch" },
    bio: "A lightning-fast gem. First to the finish line, always."
  },
  {
    id: "bramble", name: "Bramble", role: "joker", shape: "round", acc: "beanie",
    palette: { body: "#9a8ac8", shade: "#7a6aa8", belly: "#e8e0f8", cheek: "#ff9db0", limb: "#6a5a98", acc: "#ff8a5c", acc2: "#ffd34e" },
    traits: { bounce: 1.15, speed: 1.1, idle: "wiggle" },
    bio: "Wears a beanie indoors. Tells jokes outdoors."
  },
  {
    id: "coral", name: "Coral", role: "motivator", shape: "puff", acc: "flower",
    palette: { body: "#ff9db0", shade: "#e07a90", belly: "#ffe8ee", cheek: "#ff7a9e", limb: "#cf6a80", acc: "#ffd34e", acc2: "#ff5d8f" },
    traits: { bounce: 1.2, speed: 1.15, idle: "hop" },
    bio: "A cheerful coral puff. Believes in you loudly."
  },
  {
    id: "onyx", name: "Onyx", role: "coach", shape: "gem", acc: "glasses",
    palette: { body: "#4a4a5c", shade: "#2e2e3c", belly: "#8a8a9c", cheek: "#7a7a8c", limb: "#3a3a4a", acc: "#e8e8f0", acc2: "#ffd34e" },
    traits: { bounce: 0.65, speed: 0.9, idle: "nod" },
    bio: "A sharp obsidian gem. Sees through procrastination."
  },
  {
    id: "poppy", name: "Poppy", role: "joker", shape: "bean", acc: "bow",
    palette: { body: "#ff7a9e", shade: "#e05a7e", belly: "#ffd6e2", cheek: "#ff5d8f", limb: "#cf4a6e", acc: "#ffd34e", acc2: "#ff5d5d" },
    traits: { bounce: 1.35, speed: 1.2, idle: "dance" },
    bio: "Pops with confetti energy. Cannot be serious for long."
  },
  {
    id: "frost", name: "Frost", role: "planner", shape: "gem", acc: "scarf",
    palette: { body: "#b8e0f0", shade: "#8ab8d8", belly: "#f0f8ff", cheek: "#a8d8f0", limb: "#7aa8c8", acc: "#ff8a7a", acc2: "#ffffff" },
    traits: { bounce: 0.7, speed: 0.95, idle: "nod" },
    bio: "Cool, crisp and organized. Has a scarf for every season."
  },
  {
    id: "miso", name: "Miso", role: "sleepy", shape: "mochi", acc: "beanie",
    palette: { body: "#f0c8a8", shade: "#d8a878", belly: "#fff0e0", cheek: "#ff9a8a", limb: "#c89868", acc: "#6a9a5a", acc2: "#ffd34e" },
    traits: { bounce: 0.5, speed: 0.65, idle: "doze" },
    bio: "A warm soup dumpling. Naps between tasks."
  },
  {
    id: "volt", name: "Volt", role: "competitor", shape: "bot", acc: "spark",
    palette: { body: "#8ae0ff", shade: "#5ab8e0", belly: "#e0f4ff", cheek: "#ff9a7a", limb: "#4a9ac8", acc: "#ffd34e", acc2: "#ff7a5c" },
    traits: { bounce: 1.3, speed: 1.45, idle: "scan" },
    bio: "Runs on pure electricity and deadlines."
  },
  {
    id: "willow", name: "Willow", role: "dreamer", shape: "tall", acc: "flower",
    palette: { body: "#a8d8a8", shade: "#7ab878", belly: "#eef8ee", cheek: "#ffb3a7", limb: "#6aa868", acc: "#ff9ecf", acc2: "#ffe066" },
    traits: { bounce: 0.75, speed: 0.85, idle: "sway" },
    bio: "Sways gently. Thinks deeply. Waters your ideas."
  },
  {
    id: "pep", name: "Pep", role: "motivator", shape: "round", acc: "propeller",
    palette: { body: "#ff6b6b", shade: "#e04a4a", belly: "#ffd0d0", cheek: "#ff8a7a", limb: "#cf3a3a", acc: "#4fd1c5", acc2: "#ffd34e" },
    traits: { bounce: 1.45, speed: 1.35, idle: "hop" },
    bio: "A propeller-powered pep talk in a tiny body."
  },
  {
    id: "sable", name: "Sable", role: "drama", shape: "pear", acc: "bow",
    palette: { body: "#6a5a7a", shade: "#4a3a5a", belly: "#c8b8d8", cheek: "#c88aa8", limb: "#5a4a6a", acc: "#ff5d8f", acc2: "#ffd34e" },
    traits: { bounce: 0.9, speed: 0.9, idle: "pose" },
    bio: "Dramatic and mysterious. Every task is a plot twist."
  },
  {
    id: "tinker", name: "Tinker", role: "planner", shape: "bot", acc: "glasses",
    palette: { body: "#c8a878", shade: "#a88858", belly: "#f0e0c8", cheek: "#e89a7a", limb: "#987848", acc: "#4a6a8a", acc2: "#ffd34e" },
    traits: { bounce: 0.75, speed: 1.0, idle: "scan" },
    bio: "A brass clockwork buddy. Ticks through your schedule."
  },
  {
    id: "breeze", name: "Breeze", role: "dreamer", shape: "puff", acc: "scarf",
    palette: { body: "#c8e8f0", shade: "#98c8d8", belly: "#f4fcff", cheek: "#a8d8e8", limb: "#88b8c8", acc: "#7ac8a8", acc2: "#ffffff" },
    traits: { bounce: 0.65, speed: 1.1, idle: "float" },
    bio: "Floats by with fresh ideas and a fluttering scarf."
  },
  {
    id: "cocoa", name: "Cocoa", role: "sleepy", shape: "square", acc: "nightcap",
    palette: { body: "#8a5a3a", shade: "#6a422a", belly: "#d8b898", cheek: "#c88a6a", limb: "#5a3822", acc: "#4a6a9a", acc2: "#ffffff" },
    traits: { bounce: 0.55, speed: 0.7, idle: "doze" },
    bio: "Warm like hot chocolate. Best enjoyed slowly."
  },
  {
    id: "zippy", name: "Zippy", role: "joker", shape: "drop", acc: "propeller",
    palette: { body: "#7ae0c8", shade: "#4ab898", belly: "#d8f8ee", cheek: "#ff9db0", limb: "#3a9888", acc: "#ff5d73", acc2: "#ffd34e" },
    traits: { bounce: 1.4, speed: 1.4, idle: "wiggle" },
    bio: "Zooms in with a joke and zooms out before you answer."
  },
  {
    id: "luna", name: "Luna", role: "coach", shape: "round", acc: "halo",
    palette: { body: "#8a9ac8", shade: "#6a7aa8", belly: "#d8e0f8", cheek: "#a8b8e8", limb: "#5a6a98", acc: "#e8e0ff", acc2: "#ffd34e" },
    traits: { bounce: 0.8, speed: 0.95, idle: "nod" },
    bio: "A moonlit mentor. Calm guidance, one phase at a time."
  },
  {
    id: "fig", name: "Fig", role: "planner", shape: "pear", acc: "glasses",
    palette: { body: "#7a9a6a", shade: "#5a7a4a", belly: "#d8e8c8", cheek: "#a8c898", limb: "#4a6a3a", acc: "#3a5a7a", acc2: "#ffd34e" },
    traits: { bounce: 0.7, speed: 0.9, idle: "nod" },
    bio: "A thoughtful fig. Plans in seasons, not days."
  }
];

export const CAST_IDS = CAST.map((c) => c.id);
export const castOf = (id) => CAST.find((c) => c.id === id) || CAST[0];

/* Colour variants for repeat characters (2nd Pip, 3rd Pip...). Hue offsets in degrees. */
export const VARIANTS = [
  { shift: 0, label: "" }, { shift: 150, label: "Mint" }, { shift: -110, label: "Berry" },
  { shift: 60, label: "Lime" }, { shift: -45, label: "Rose" }, { shift: 200, label: "Sky" }
];

/* Choose the least-used character for a new task (stable tie-break by cast order). */
export function autoAssign(tasks, prefer) {
  const live = tasks.filter((t) => !t.done);
  const count = new Map(CAST_IDS.map((id) => [id, 0]));
  live.forEach((t) => { if (count.has(t.characterId)) count.set(t.characterId, count.get(t.characterId) + 1); });
  if (prefer && count.has(prefer)) return prefer;
  let best = CAST_IDS[0];
  for (const id of CAST_IDS) if (count.get(id) < count.get(best)) best = id;
  return best;
}
