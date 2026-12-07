(function () {
  "use strict";
  if (globalThis.__tubeOrderAutoLikeSettingsLoaded) return;
  globalThis.__tubeOrderAutoLikeSettingsLoaded = true;
  let ready = false, enabled = false;
  function publish() {
    if (ready) window.dispatchEvent(new CustomEvent("tubeorder:auto-like-settings", { detail: { enabled } }));
  }
  window.addEventListener("tubeorder:auto-like-ready", publish);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes.autoLike) return;
    enabled = typeof changes.autoLike.newValue === "boolean" ? changes.autoLike.newValue : true;
    ready = true;
    publish();
  });
  chrome.storage.local.get("autoLike").then(saved => {
    if (ready) return;
    enabled = typeof saved.autoLike === "boolean" ? saved.autoLike : true;
    ready = true;
    publish();
  }).catch(() => {});
})();
