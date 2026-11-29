/* Bookmarks bar — the real Chrome bookmarks (chrome.bookmarks API).
   • Bar items + folders (dropdown with nested folders), "All bookmarks" tree
   • Right-click: open in new tab / window / incognito / tab group, open all,
     edit / rename, cut / copy / paste, delete, add page / folder, bookmark manager
   • Drag & drop: reorder on the bar or inside menus, drop onto a folder to move
     it inside (a folder can never be moved into itself)
   Live-updates when bookmarks change anywhere in Chrome. */
import { h, clear } from "../ui/dom.js";
import { icon } from "../ui/icons.js";
import { modal, toast, menu, confirmDialog } from "../ui/overlay.js";

const isOpenable = (n) => n.url && !/^javascript:/i.test(n.url);
function normalizeUrl(u) {
  u = (u || "").trim();
  if (!u) return "";
  if (!/^[a-z][a-z0-9+.\-]*:/i.test(u)) u = "https://" + u;
  try { new URL(u); } catch (e) { return ""; }
  return u;
}
function fav(url) {
  const img = h("img.bmb__fav", { alt: "", width: "16", height: "16", loading: "lazy" });
  img.src = chrome.runtime.getURL("/_favicon/") + "?pageUrl=" + encodeURIComponent(url) + "&size=32";
  img.addEventListener("error", () => { img.style.visibility = "hidden"; });
  return img;
}
const collectUrls = (n, out = []) => { if (n.children) n.children.forEach((c) => collectUrls(c, out)); else if (isOpenable(n)) out.push(n.url); return out; };

export function bookmarksBar(app, opt = {}) {
  const el = h("nav.bmb" + (opt.cls ? "." + opt.cls : ""), { "aria-label": "Bookmarks bar" });
  const bar = h("div.bmb__bar");
  el.appendChild(bar);
  const drop = h("div.bmb__menu", { role: "menu", hidden: true });
  document.body.appendChild(drop);
  let alive = true, barId = "1", clip = null, dragId = null, suppress = false, marker = null, owner = null;

  const api = chrome.bookmarks;
  const safe = (fn) => async () => { try { await fn(); } catch (e) { toast((e && e.message) || "Something went wrong."); } };

  /* ---------- rendering ---------- */
  async function render() {
    if (!alive) return;
    clear(bar);
    if (!app.settings.widgets.bookmarks) { el.hidden = true; return; }
    el.hidden = false;
    if (!api) { bar.appendChild(h("span.bmb__empty", { text: "Bookmarks aren't available here." })); return; }
    const tree = await api.getTree();
    const roots = (tree[0] && tree[0].children) || [];
    const barNode = roots.find((n) => n.id === "1") || roots[0];
    const other = roots.find((n) => n.id === "2");
    barId = barNode ? barNode.id : "1";
    const all = h("button.bmb__item.bmb__all", { type: "button", title: "All bookmarks", html: icon("bookmark", 15) + "<span>All bookmarks</span>" });
    all.addEventListener("click", (e) => { if (!suppress) openMenu(all, tree[0]); });
    bar.appendChild(all);
    ((barNode && barNode.children) || []).forEach((n) => bar.appendChild(itemFor(n)));
    if (other && other.children && other.children.length) { const o = itemFor(other); o.classList.add("bmb__other"); bar.appendChild(o); }
    if (!(barNode && barNode.children && barNode.children.length)) bar.appendChild(h("span.bmb__empty", { text: "Your bookmarks bar is empty — press Ctrl+D on any page to add one." }));
    if (!drop.hidden && owner) refreshMenu();
  }
  function itemFor(n) {
    let node;
    if (n.children) {
      node = h("button.bmb__item.bmb__folder", { type: "button", title: n.title || "Folder", dataset: { bmid: n.id }, html: icon("folder", 15) });
      node.appendChild(h("span", { text: n.title || "Folder" }));
      node.addEventListener("click", () => { if (!suppress) openMenu(node, n); });
    } else {
      node = h("a.bmb__item", { href: n.url, title: (n.title || n.url) + "\n" + n.url, dataset: { bmid: n.id } }, fav(n.url), h("span", { text: n.title || n.url }));
    }
    draggable(node, n.id);
    return node;
  }

  /* ---------- folder dropdown (nested, expandable) ---------- */
  function fillMenu(box, children, depth, parentId) {
    children.forEach((n) => {
      if (n.children) {
        const row = h("div.bmb__mfolder", { dataset: { bmid: n.id }, style: { paddingLeft: 12 + depth * 14 + "px" }, html: icon("folder", 14) }, h("span", { text: n.title || "Folder" }));
        const sub = h("div.bmb__msub", { hidden: true });
        fillMenu(sub, n.children, depth + 1, n.id);
        menuDrop(sub, () => n.id);
        row.addEventListener("click", () => { if (!suppress) sub.hidden = !sub.hidden; row.classList.toggle("open", !sub.hidden); });
        draggable(row, n.id);
        box.append(row, sub);
      } else if (isOpenable(n)) {
        const a = h("a.bmb__mitem", { href: n.url, title: n.url, dataset: { bmid: n.id }, style: { paddingLeft: 12 + depth * 14 + "px" } }, fav(n.url), h("span", { text: n.title || n.url }));
        draggable(a, n.id);
        box.appendChild(a);
      }
    });
    if (!children.length) box.appendChild(h("div.bmb__mempty", { text: "(empty)" }));
    if (parentId && parentId !== "0") {
      box.appendChild(h("div.bmb__mfoot", null,
        h("button", { type: "button", text: "+ Bookmark", onclick: (e) => { e.stopPropagation(); addPage({ parentId }); } }),
        h("button", { type: "button", text: "+ Folder", onclick: (e) => { e.stopPropagation(); addFolder({ parentId }); } })));
    }
  }
  function openMenu(btn, node) {
    if (!drop.hidden && owner === node.id) { closeMenu(); return; }
    owner = node.id;
    clear(drop);
    fillMenu(drop, node.children || [], 0, node.id);
    const r = btn.getBoundingClientRect();
    drop.hidden = false;
    drop.style.top = r.bottom + 6 + "px";
    drop.style.left = Math.max(6, Math.min(r.left, innerWidth - drop.offsetWidth - 8)) + "px";
  }
  function closeMenu() { drop.hidden = true; owner = null; }
  async function refreshMenu() {
    try {
      const res = await api.getSubTree(owner);
      const st = drop.scrollTop;
      clear(drop);
      fillMenu(drop, res[0].children || [], 0, owner);
      drop.scrollTop = st;
    } catch (e) { closeMenu(); }
  }
  // clicks in the right-click menu / dialogs (overlay layer) keep the dropdown open
  const outside = (e) => { if (!drop.hidden && !drop.contains(e.target) && !e.target.closest(".bmb__folder, .bmb__all, .tb-overlays")) closeMenu(); };
  document.addEventListener("pointerdown", outside, true);
  const esc = (e) => { if (e.key === "Escape" && !drop.hidden) closeMenu(); };
  document.addEventListener("keydown", esc);

  /* ---------- dialogs ---------- */
  function dialog({ title, fields, okText = "Save", validate }) {
    return new Promise((resolve) => {
      const inputs = fields.map((f) => h("input.tb-input", { type: "text", value: f.value || "", placeholder: f.placeholder || "", autocomplete: "off", spellcheck: "false" }));
      const err = h("div.bmb__err");
      const form = h("form.bmb__form", null, ...fields.map((f, i) => h("label.bmb__field", null, h("span", { text: f.label }), inputs[i])), err);
      let result = null;
      const m = modal({ title, size: "sm", body: form, actions: [{ label: "Cancel" }, { label: okText, primary: true, onClick: () => submit() }], onClose: () => resolve(result) });
      function submit() {
        const vals = inputs.map((i) => i.value);
        const msg = validate ? validate(vals) : "";
        if (msg) { err.textContent = msg; return false; }
        result = vals;
        return true;
      }
      form.addEventListener("submit", (e) => { e.preventDefault(); if (submit()) m.close(); });
      setTimeout(() => { inputs[0].focus(); inputs[0].select(); }, 50);
    });
  }
  async function edit(node) {
    const folder = !!node.children;
    const v = await dialog({ title: folder ? "Rename folder" : "Edit bookmark", fields: folder ? [{ label: "Name", value: node.title }] : [{ label: "Name", value: node.title }, { label: "URL", value: node.url }], validate: (x) => (!folder && !normalizeUrl(x[1]) ? "Please enter a valid URL." : "") });
    if (!v) return;
    const ch = { title: v[0] };
    if (!folder) ch.url = normalizeUrl(v[1]);
    await api.update(node.id, ch);
  }
  async function addPage(target) {
    const v = await dialog({ title: "Add page", okText: "Add", fields: [{ label: "Name" }, { label: "URL", placeholder: "example.com" }], validate: (x) => (normalizeUrl(x[1]) ? "" : "Please enter a valid URL.") });
    if (!v) return;
    const url = normalizeUrl(v[1]);
    const info = { parentId: target.parentId, title: v[0].trim() || url, url };
    if (target.index !== undefined) info.index = target.index;
    await api.create(info);
  }
  async function addFolder(target) {
    const v = await dialog({ title: "Add folder", okText: "Add", fields: [{ label: "Name" }], validate: (x) => (x[0].trim() ? "" : "Please enter a folder name.") });
    if (!v) return;
    const info = { parentId: target.parentId, title: v[0].trim() };
    if (target.index !== undefined) info.index = target.index;
    await api.create(info);
  }
  async function remove(node) {
    if (node.children && node.children.length) {
      const n = collectUrls(node).length;
      if (!(await confirmDialog({ title: "Delete folder?", message: "“" + (node.title || "Folder") + "” and the " + n + " bookmark" + (n === 1 ? "" : "s") + " inside it will be deleted.", ok: "Delete", danger: true }))) return;
    }
    if (node.children) await api.removeTree(node.id); else await api.remove(node.id);
    if (clip && clip.id === node.id) clip = null;
  }
  async function paste(target) {
    if (!clip) return;
    const info = { parentId: target.parentId };
    if (target.index !== undefined) info.index = target.index;
    if (clip.mode === "cut") { await api.move(clip.id, info); clip = null; }
    else { const res = await api.getSubTree(clip.id); await cloneNode(res[0], target.parentId, target.index); }
  }
  async function cloneNode(n, parentId, index) {
    const info = { parentId, title: n.title };
    if (index !== undefined) info.index = index;
    if (!n.children) info.url = n.url;
    const c = await api.create(info);
    if (n.children) for (const k of n.children) await cloneNode(k, c.id);
  }
  async function openTabs(urls) { const ids = []; for (let i = 0; i < urls.length; i++) { const t = await chrome.tabs.create({ url: urls[i], active: i === 0 }); ids.push(t.id); } return ids; }
  async function openGroup(urls, title) {
    if (!urls.length) return;
    const ids = await openTabs(urls);
    const gid = await chrome.tabs.group({ tabIds: ids });
    if (chrome.tabGroups && chrome.tabGroups.update) await chrome.tabGroups.update(gid, { title: title || "" });
  }
  async function openWindow(urls, incognito) {
    if (!urls.length) return;
    try { await chrome.windows.create({ url: urls, incognito: !!incognito }); }
    catch (e) { if (incognito) toast("To open in Incognito, turn on “Allow in Incognito” for TaskBuddyLab at chrome://extensions."); else throw e; }
  }

  /* ---------- context menu ---------- */
  async function onContext(e) {
    e.preventDefault();
    const hit = e.target.closest("[data-bmid]");
    let node = null;
    if (hit) { try { node = (await api.getSubTree(hit.dataset.bmid))[0]; } catch (err) { node = null; } }
    const fromMenu = drop.contains(e.target);
    const fallback = fromMenu && owner ? owner : barId;
    const folder = !!(node && node.children);
    const locked = !!(node && (node.unmodifiable || node.parentId === "0"));
    const target = !node ? { parentId: fallback } : folder ? { parentId: node.id } : { parentId: node.parentId, index: node.index + 1 };
    const items = [];
    if (node && !folder) {
      const urls = isOpenable(node) ? [node.url] : [];
      items.push({ label: "Open in new tab", icon: "plus", disabled: !urls.length, onClick: safe(() => chrome.tabs.create({ url: node.url, active: false })) });
      items.push({ label: "Open in new window", icon: "maximize", disabled: !urls.length, onClick: safe(() => openWindow(urls, false)) });
      items.push({ label: "Open in incognito window", icon: "eyeOff", disabled: !urls.length, onClick: safe(() => openWindow(urls, true)) });
      items.push({ label: "Open in new tab group", icon: "layers", disabled: !urls.length, onClick: safe(() => openGroup(urls, node.title)) });
      items.push("sep", { label: "Edit…", icon: "edit", disabled: locked, onClick: safe(() => edit(node)) });
    } else if (folder) {
      const urls = collectUrls(node), n = " (" + urls.length + ")";
      items.push({ label: "Open all" + n, icon: "plus", disabled: !urls.length, onClick: safe(() => openTabs(urls)) });
      items.push({ label: "Open all in new window" + n, icon: "maximize", disabled: !urls.length, onClick: safe(() => openWindow(urls, false)) });
      items.push({ label: "Open all in new tab group" + n, icon: "layers", disabled: !urls.length, onClick: safe(() => openGroup(urls, node.title)) });
      items.push({ label: "Open all in incognito" + n, icon: "eyeOff", disabled: !urls.length, onClick: safe(() => openWindow(urls, true)) });
      items.push("sep", { label: "Rename…", icon: "edit", disabled: locked, onClick: safe(() => edit(node)) });
    }
    if (node) {
      items.push("sep", { label: "Cut", disabled: locked, onClick: () => { clip = { mode: "cut", id: node.id }; } });
      items.push({ label: "Copy", disabled: locked, onClick: () => { clip = { mode: "copy", id: node.id }; if (!folder && node.url && navigator.clipboard) navigator.clipboard.writeText(node.url).catch(() => {}); } });
    }
    items.push({ label: "Paste", disabled: !clip, onClick: safe(() => paste(target)) });
    if (node) items.push("sep", { label: "Delete", icon: "trash", danger: true, disabled: locked, onClick: safe(() => remove(node)) });
    items.push("sep", { label: "Add page…", icon: "link", onClick: safe(() => addPage(target)) }, { label: "Add folder…", icon: "folder", onClick: safe(() => addFolder(target)) });
    items.push("sep", { label: "Bookmark manager", icon: "bookmark", onClick: safe(() => chrome.tabs.create({ url: "chrome://bookmarks" + (folder ? "/?id=" + encodeURIComponent(node.id) : "") })) });
    items.push({ label: "Hide bookmarks bar", icon: "eyeOff", onClick: () => { app.actions.patchSettings({ widgets: { bookmarks: false } }); toast("Bookmarks bar hidden — turn it back on in Settings → Homepage."); } });
    menu({ x: e.clientX, y: e.clientY }, items, { focus: false });
  }
  bar.addEventListener("contextmenu", onContext);
  drop.addEventListener("contextmenu", onContext);

  /* ---------- drag & drop ---------- */
  function draggable(node, id) {
    node.draggable = true;
    node.addEventListener("dragstart", (e) => { dragId = id; suppress = true; e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", "bm:" + id); } catch (err) {} node.classList.add("is-dragging"); });
    node.addEventListener("dragend", () => { node.classList.remove("is-dragging"); clearHints(); setTimeout(() => { suppress = false; dragId = null; }, 0); });
  }
  function clearHints() { document.querySelectorAll(".bmb__target").forEach((x) => x.classList.remove("bmb__target")); if (marker) { marker.remove(); marker = null; } }
  async function moveInto(id, folderId) {
    try {
      const sub = await api.getSubTree(id);
      const ids = new Set();
      (function walk(n) { ids.add(n.id); (n.children || []).forEach(walk); })(sub[0]);
      if (ids.has(folderId)) { toast("A folder can't go inside itself."); return; }
      await api.move(id, { parentId: folderId });
    } catch (e) { toast((e && e.message) || "Couldn't move the bookmark."); }
  }
  const barKids = () => [...bar.querySelectorAll(":scope > [data-bmid]")].filter((x) => x.dataset.bmid !== dragId && !x.classList.contains("bmb__other"));
  function barIndexAt(x) { let i = 0; for (const k of barKids()) { const r = k.getBoundingClientRect(); if (x > r.left + r.width / 2) i++; else break; } return i; }
  bar.addEventListener("dragover", (e) => {
    if (!dragId) return;
    e.preventDefault();
    const f = e.target.closest(".bmb__folder");
    clearHints();
    if (f && f.dataset.bmid !== dragId) { f.classList.add("bmb__target"); return; }
    let left = null;
    for (const k of barKids()) { const r = k.getBoundingClientRect(), br = bar.getBoundingClientRect(); if (e.clientX > r.left + r.width / 2) left = r.right - br.left + bar.scrollLeft + 2; else { left = r.left - br.left + bar.scrollLeft - 2; break; } }
    marker = h("div.bmb__marker", { style: { left: (left == null ? 120 : left) + "px" } });
    bar.appendChild(marker);
  });
  bar.addEventListener("dragleave", (e) => { if (!bar.contains(e.relatedTarget)) clearHints(); });
  bar.addEventListener("drop", (e) => {
    if (!dragId) return;
    e.preventDefault();
    const id = dragId, f = e.target.closest(".bmb__folder");
    clearHints();
    if (f && f.dataset.bmid !== id) moveInto(id, f.dataset.bmid);
    else safe(() => api.move(id, { parentId: barId, index: barIndexAt(e.clientX) }))();
  });
  function menuDrop(box, parentOf) {
    box.addEventListener("dragover", (e) => { if (!dragId) return; e.preventDefault(); e.stopPropagation(); clearHints(); const f = e.target.closest(".bmb__mfolder"); if (f && f.dataset.bmid !== dragId) f.classList.add("bmb__target"); });
    box.addEventListener("drop", (e) => {
      if (!dragId) return;
      e.preventDefault(); e.stopPropagation();
      const id = dragId, f = e.target.closest(".bmb__mfolder"), parentId = parentOf();
      clearHints();
      if (f && f.dataset.bmid !== id) moveInto(id, f.dataset.bmid);
      else if (parentId) {
        const kids = [...box.querySelectorAll(":scope > [data-bmid]")].filter((x) => x.dataset.bmid !== id);
        let idx = 0; for (const k of kids) { const r = k.getBoundingClientRect(); if (e.clientY > r.top + r.height / 2) idx++; else break; }
        safe(() => api.move(id, { parentId, index: idx }))();
      }
    });
  }
  menuDrop(drop, () => owner);
  el.addEventListener("click", (e) => { if (suppress) { e.preventDefault(); e.stopPropagation(); } }, true);
  drop.addEventListener("click", (e) => { if (suppress) { e.preventDefault(); e.stopPropagation(); } }, true);
  bar.addEventListener("wheel", (e) => { if (e.deltaY && bar.scrollWidth > bar.clientWidth) { bar.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });

  let t = null;
  const schedule = () => { clearTimeout(t); t = setTimeout(render, 60); };
  const events = ["onCreated", "onRemoved", "onChanged", "onMoved", "onChildrenReordered", "onImportEnded"];
  if (api) events.forEach((ev) => api[ev] && api[ev].addListener(schedule));
  const off = app.on("change", (ch) => { if (ch.settings) render(); });
  render();
  return {
    el,
    destroy() {
      alive = false; off(); drop.remove();
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", esc);
      if (api) events.forEach((ev) => api[ev] && api[ev].removeListener(schedule));
    }
  };
}
