/* Dev-only stand-in for the chrome.* APIs TaskBuddyLab uses, so pages can run over
   http://localhost (dev/serve.ps1) and in headless Chrome screenshots/tests.
   Storage persists in localStorage ("tfstub"). URL params:
     ?seed=demo      load demo tasks (relative to now)     ?tpl=<id>  pick a template
     ?fresh=1        start empty (shows onboarding)        ?scheme=dark|light
   Not part of the shipped extension. */
(function () {
  if (globalThis.chrome && globalThis.chrome.storage && globalThis.chrome.storage.local) return;
  const P = new URLSearchParams(location.search);
  const LS = "tfstub";
  let data = {};
  try { data = JSON.parse(localStorage.getItem(LS) || "{}"); } catch (e) { data = {}; }
  const listeners = [];
  const persist = () => { try { localStorage.setItem(LS, JSON.stringify(data)); } catch (e) {} };
  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  function fireChange(changes) { setTimeout(() => listeners.forEach((fn) => fn(changes, "local")), 0); }

  const today = new Date();
  const ds = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const at = (min) => { const d = new Date(Date.now() + min * 60000); return { dueDate: ds(d), dueTime: String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0") }; };
  if (P.get("fresh") === "1") data = {};
  if (P.get("seed") === "demo" || P.get("seed") === "many") {
    const now = Date.now();
    let seq = 0; const T = (o) => Object.assign({ id: "d" + (++seq), createdAt: now - 864e5, updatedAt: now - 3600e3, notes: "", tags: [], category: "" }, o);
    let tasks = [
      T(Object.assign({ title: "Send the quarterly report", priority: "urgent", category: "Work", tags: ["finance"], characterId: "rex", pinned: true }, at(22))),
      T(Object.assign({ title: "Call the dentist", priority: "high", category: "Health", characterId: "bix" }, at(-35))),
      T(Object.assign({ title: "Prepare slides for Monday", priority: "normal", category: "Work", characterId: "ori", notes: "<p>Intro, <strong>roadmap</strong>, demo.</p><ul><li>Agenda</li><li>Metrics</li></ul>" }, at(60 * 26))),
      T(Object.assign({ title: "Buy groceries", priority: "low", category: "Errands", tags: ["home"], characterId: "pip" }, at(60 * 5))),
      T({ title: "Read 20 pages", priority: "normal", category: "Learning", characterId: "mochi" }),
      T(Object.assign({ title: "Water the plants", done: true, completedAt: now - 1800e3, characterId: "fern" }, at(-120))),
      T(Object.assign({ title: "Book flights for June", priority: "high", category: "Personal", characterId: "duchess" }, at(60 * 50))),
      T(Object.assign({ title: "Review pull requests", category: "Work", characterId: "bolt" }, at(8)))
    ];
    tasks[0].pinned = true; tasks[2].pinned = true; tasks[3].pinned = true; tasks[3].color = "green";
    if (P.get("seed") === "many") for (let i = 0; i < 240; i++) tasks.push(T(Object.assign({ title: "Bulk task #" + (i + 1), priority: ["low", "normal", "high", "urgent"][i % 4], done: i % 5 === 0 }, at(i * 37 - 400))));
    data["tf.tasks"] = tasks;
    data["tf.meta"] = { schema: 1, installedAt: now - 864e5 * 3, lastOpenedAt: now - 60000 };
    const s = data["tf.settings"] || {};
    s.onboarded = true;
    data["tf.settings"] = s;
  }
  if (P.get("mode") || P.get("scheme") || P.get("design") || P.get("wp")) {
    const s = data["tf.settings"] || {};
    if (P.get("mode")) s.mode = P.get("mode");
    if (P.get("scheme")) s.scheme = P.get("scheme");
    const m = P.get("mode") === "normal" ? "normal" : P.get("mode") === "dashboard" ? "dashboard" : "creative";
    s.looks = s.looks || {};
    s.looks[m] = Object.assign({}, s.looks[m] || {}, P.get("design") ? { design: P.get("design") } : {}, P.get("wp") ? { wallpaper: P.get("wp") } : {});
    if (P.get("fresh") !== "1") s.onboarded = true;
    data["tf.settings"] = s;
  }
  persist();

  const ev = () => { const ls = []; return { addListener: (f) => ls.push(f), removeListener: (f) => { const i = ls.indexOf(f); if (i >= 0) ls.splice(i, 1); }, _fire: (...a) => ls.forEach((f) => f(...a)) }; };
  const local = {
    get(keys, cb) {
      let out = {};
      if (keys == null) out = clone(data);
      else (Array.isArray(keys) ? keys : typeof keys === "string" ? [keys] : Object.keys(keys)).forEach((k) => { if (k in data) out[k] = clone(data[k]); });
      const p = Promise.resolve(out);
      if (cb) setTimeout(() => cb(out), 0);
      return p;
    },
    set(obj, cb) {
      const changes = {};
      Object.keys(obj).forEach((k) => { changes[k] = { oldValue: data[k], newValue: clone(obj[k]) }; data[k] = clone(obj[k]); });
      persist(); fireChange(changes);
      if (cb) setTimeout(cb, 0);
      return Promise.resolve();
    },
    remove(keys, cb) {
      const changes = {};
      (Array.isArray(keys) ? keys : [keys]).forEach((k) => { if (k in data) { changes[k] = { oldValue: data[k] }; delete data[k]; } });
      persist(); fireChange(changes);
      if (cb) setTimeout(cb, 0);
      return Promise.resolve();
    }
  };
  const granted = new Set();
  globalThis.chrome = {
    __stub: true,
    __reset: () => { Object.keys(data).forEach((k) => delete data[k]); persist(); },
    __dump: () => clone(data),
    storage: { local, onChanged: { addListener: (f) => listeners.push(f), removeListener: (f) => { const i = listeners.indexOf(f); if (i >= 0) listeners.splice(i, 1); } } },
    runtime: {
      id: "stub", lastError: null,
      getURL: (p) => location.origin + "/" + String(p).replace(/^\//, ""),
      getManifest: () => ({ version: "2.0.0", version_name: "2.0.0 (Phase 2)", name: "TaskBuddyLab" }),
      sendMessage: (msg, cb) => { console.log("[stub] sendMessage", JSON.stringify(msg)); if (cb) setTimeout(() => cb({ ok: true }), 0); },
      onMessage: ev(), openOptionsPage: () => {}
    },
    tabs: { create: (o) => { console.log("[stub] tabs.create", o && o.url); return Promise.resolve({ id: Math.floor(Math.random() * 1e6) }); }, group: () => Promise.resolve(7), getCurrent: (cb) => cb && cb({ id: 1 }), update: (id, o, cb) => { if (typeof cb === "function") cb(); return Promise.resolve(); } },
    permissions: {
      contains: (p, cb) => { const ok = (p.permissions || []).every((x) => granted.has(x)) && (p.origins || []).every((x) => granted.has(x)); cb ? cb(ok) : null; return Promise.resolve(ok); },
      request: (p, cb) => { (p.permissions || []).concat(p.origins || []).forEach((x) => granted.add(x)); cb ? cb(true) : null; return Promise.resolve(true); },
      remove: (p, cb) => { (p.permissions || []).concat(p.origins || []).forEach((x) => granted.delete(x)); cb ? cb(true) : null; return Promise.resolve(true); }
    },
    notifications: { create: (id, o, cb) => { console.log("[stub] notify", o.title, o.message); cb && cb(id); }, getPermissionLevel: (cb) => cb("granted") },
    action: { setBadgeText() {}, setBadgeBackgroundColor() {} },
    bookmarks: makeBookmarks(),
    topSites: { get: () => Promise.resolve([{ title: "GitHub", url: "https://github.com/" }, { title: "Stack Overflow", url: "https://stackoverflow.com/" }, { title: "MDN", url: "https://developer.mozilla.org/" }, { title: "Figma", url: "https://www.figma.com/" }]) },
    tabGroups: { update: () => Promise.resolve() },
    windows: { create: (o) => { console.log("[stub] windows.create", JSON.stringify(o)); return Promise.resolve({}); } }
  };

  function makeBookmarks() {
    let seq = 100;
    const root = { id: "0", title: "", children: [
      { id: "1", title: "Bookmarks bar", parentId: "0", children: [
        { id: "10", parentId: "1", title: "Google", url: "https://www.google.com/" },
        { id: "11", parentId: "1", title: "YouTube", url: "https://www.youtube.com/" },
        { id: "12", parentId: "1", title: "Work", children: [
          { id: "13", parentId: "12", title: "Docs", url: "https://docs.google.com/" },
          { id: "14", parentId: "12", title: "Jira", url: "https://www.atlassian.com/" },
          { id: "15", parentId: "12", title: "Design", children: [{ id: "16", parentId: "15", title: "Dribbble", url: "https://dribbble.com/" }] }] },
        { id: "17", parentId: "1", title: "News", url: "https://news.ycombinator.com/" },
        { id: "18", parentId: "1", title: "Weather", url: "https://weather.com/" }] },
      { id: "2", title: "Other bookmarks", parentId: "0", children: [{ id: "20", parentId: "2", title: "Recipes", url: "https://www.allrecipes.com/" }] }] };
    const ls = []; const evt = () => ({ addListener: (f) => ls.push(f), removeListener: () => {} });
    const fire = () => setTimeout(() => ls.forEach((f) => f()), 0);
    const find = (id, n = root) => { if (n.id === id) return n; for (const c of n.children || []) { const r = find(id, c); if (r) return r; } return null; };
    const parentOf = (id) => { const n = find(id); return n && find(n.parentId); };
    const cl = (o) => JSON.parse(JSON.stringify(o));
    const reindex = (p) => (p.children || []).forEach((c, i) => { c.index = i; c.parentId = p.id; });
    (function walk(n) { reindex(n); (n.children || []).forEach(walk); })(root);
    const api = {
      getTree: () => Promise.resolve([cl(root)]),
      getSubTree: (id) => { const n = find(id); return n ? Promise.resolve([cl(n)]) : Promise.reject(new Error("Can't find bookmark")); },
      create: (info) => { const p = find(info.parentId || "1"); const n = { id: String(++seq), parentId: p.id, title: info.title || "" }; if (info.url) n.url = info.url; else n.children = []; p.children.splice(info.index != null ? info.index : p.children.length, 0, n); reindex(p); fire(); return Promise.resolve(cl(n)); },
      update: (id, ch) => { Object.assign(find(id), ch); fire(); return Promise.resolve(); },
      move: (id, dest) => { const n = find(id), from = parentOf(id); from.children = from.children.filter((c) => c.id !== id); reindex(from); const to = find(dest.parentId); to.children.splice(dest.index != null ? Math.min(dest.index, to.children.length) : to.children.length, 0, n); reindex(to); fire(); return Promise.resolve(cl(n)); },
      remove: (id) => { const p = parentOf(id); p.children = p.children.filter((c) => c.id !== id); reindex(p); fire(); return Promise.resolve(); }
    };
    api.removeTree = api.remove;
    ["onCreated", "onRemoved", "onChanged", "onMoved", "onChildrenReordered", "onImportEnded"].forEach((e) => { api[e] = evt(); });
    return api;
  }
})();