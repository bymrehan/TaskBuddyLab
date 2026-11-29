/* Runs first in <head> of the new tab page (classic script, tiny, no imports).
   If TaskBuddyLab is switched off, the user chose Chrome's own new tab, or the
   mode is Normal, hand the tab back to Chrome's native New Tab page before
   anything paints. Opening the dashboard (?surface=dash) or an explicit
   ?force=1 is never redirected. Reminders keep working either way (service worker). */
(function () {
  if (/[?&](surface=dash|force=1)/.test(location.search)) return;
  function goChrome() {
    try {
      chrome.tabs.getCurrent(function (tab) {
        if (tab && tab.id != null) chrome.tabs.update(tab.id, { url: "chrome://new-tab-page" }, function () { if (chrome.runtime.lastError) location.replace("about:blank"); });
      });
    } catch (e) { /* stay on the page */ }
  }
  try {
    chrome.storage.local.get(["tb.settings"], function (res) {
      var s = res && res["tb.settings"];
      if (s && (s.power === false || s.newTab === "chrome" || s.mode === "normal")) goChrome();
    });
  } catch (e) { /* not in an extension context */ }
})();
