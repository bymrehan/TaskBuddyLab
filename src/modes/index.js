/* The modes. Normal has no custom UI — it redirects to Chrome's native New Tab.
   Creative and Dashboard share the same tasks, reminders and settings. */
import { homeMode } from "./home.js";
import { dashboardMode } from "./dashboard.js";

export const MODE_DEFS = { creative: homeMode("creative"), dashboard: dashboardMode };
export const modeOf = (id) => MODE_DEFS[id] || MODE_DEFS.creative;
/* Customize layouts are stored per mode + design. */
export function layoutKeyFor(app, modeId) {
  return modeId === "dashboard" ? "dashboard" : modeId + "." + app.settings.looks[modeId].design;
}
