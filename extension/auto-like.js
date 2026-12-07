(function () {
  "use strict";
  if (globalThis.__tubeOrderAutoLikeLoaded) return;
  globalThis.__tubeOrderAutoLikeLoaded = true;
  let enabled = false, navigating = false;
  const handled = new Set();

  function check() {
    if (!enabled || navigating || location.pathname.replace(/\/$/, "") !== "/watch") return;
    const id = new URL(location.href).searchParams.get("v");
    const watch = document.querySelector("ytd-watch-flexy");
    const avatar = document.querySelector("ytd-masthead #avatar-btn, #masthead #avatar-btn, ytd-masthead button#avatar");
    if (!id || handled.has(id) || !watch || watch.getAttribute("video-id") !== id || !avatar || avatar.closest("[hidden]")) return;
    const player = document.getElementById("movie_player");
    if (!player || player.classList.contains("ad-showing") || player.classList.contains("ad-interrupting") || player.classList.contains("ytp-live")) return;
    const video = player.querySelector("video.html5-main-video, video");
    let data;
    try { data = player.getVideoData?.(); } catch { return; }
    if (!video || (data?.video_id || data?.videoId) !== id || data.isLive || video.paused || video.seeking || video.readyState < 2 ||
        !Number.isFinite(video.duration) || video.duration <= 0 || !Number.isFinite(video.currentTime) || video.currentTime < video.duration * 0.5) return;

    const controls = watch.querySelector("ytd-watch-metadata segmented-like-dislike-button-view-model, ytd-watch-metadata ytd-segmented-like-dislike-button-renderer, #top-level-buttons-computed ytd-segmented-like-dislike-button-renderer");
    const like = controls?.querySelector("like-button-view-model button[aria-pressed], #segmented-like-button button[aria-pressed]");
    const dislike = controls?.querySelector("dislike-button-view-model button[aria-pressed], #segmented-dislike-button button[aria-pressed]");
    if (!like || !dislike || like.disabled || dislike.disabled) return;
    const likeState = like.getAttribute("aria-pressed"), dislikeState = dislike.getAttribute("aria-pressed");
    if (!["true", "false"].includes(likeState) || !["true", "false"].includes(dislikeState)) return;
    // Never toggle an existing reaction, or undo a later manual change.
    handled.add(id);
    if (likeState === "false" && dislikeState === "false") like.click();
  }

  document.addEventListener("timeupdate", check, true);
  document.addEventListener("playing", check, true);
  document.addEventListener("yt-navigate-start", () => { navigating = true; });
  document.addEventListener("yt-navigate-finish", () => { navigating = false; });
  window.addEventListener("tubeorder:auto-like-settings", event => { enabled = event.detail?.enabled === true; });
  window.dispatchEvent(new CustomEvent("tubeorder:auto-like-ready"));
})();
