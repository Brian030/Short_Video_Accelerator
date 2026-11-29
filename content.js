(() => {
  const DEFAULT_SPEED = 2;
  const MIN_SPEED = 1.25;
  const MAX_SPEED = 8;
  const HOLD_DELAY_MS = 200;
  const SPACE_DOWN = "short-video-accelerator:space-down";
  const SPACE_UP = "short-video-accelerator:space-up";
  const isYouTube = /(^|\.)youtube\.com$/.test(location.hostname);

  let speed = DEFAULT_SPEED;
  let press = null;
  let speeding = false;
  let holdTimer = null;
  let activeVideo = null;
  let originalSpeed = null;
  let updateTimer = null;
  let indicator = null;

  function validSpeed(value) {
    const number = Number(value);
    return Number.isFinite(number) && number >= MIN_SPEED && number <= MAX_SPEED
      ? number
      : DEFAULT_SPEED;
  }

  function visibleArea(video) {
    const rect = video.getBoundingClientRect();
    const width = Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0));
    const height = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0));
    return width * height;
  }

  function findCurrentVideo({ paused = false } = {}) {
    // YouTube can enter or leave Shorts without loading a new document.
    if (isYouTube && !/^\/shorts(?:\/|$)/.test(location.pathname)) return null;

    let best = null;
    let largestArea = 0;

    for (const video of document.querySelectorAll("video")) {
      if (!video.isConnected || video.paused !== paused || video.ended) continue;
      const area = visibleArea(video);
      if (area > largestArea) {
        largestArea = area;
        best = video;
      }
    }

    return best;
  }

  function restoreVideo() {
    if (activeVideo && originalSpeed !== null && activeVideo.isConnected) {
      activeVideo.playbackRate = originalSpeed;
    }
    activeVideo = null;
    originalSpeed = null;
  }

  function showIndicator() {
    if (!indicator || !indicator.isConnected) {
      indicator = document.createElement("div");
      indicator.id = "short-video-accelerator-indicator";
      indicator.setAttribute("role", "status");
      (document.body || document.documentElement).appendChild(indicator);
    }
    indicator.textContent = `Speed boost · ${speed}×`;
  }

  function hideIndicator() {
    if (indicator) indicator.remove();
    indicator = null;
  }

  function syncActiveVideo() {
    if (!speeding) return;

    const current = findCurrentVideo();
    if (current !== activeVideo) {
      restoreVideo();
      if (current) {
        activeVideo = current;
        originalSpeed = current.playbackRate;
      }
    }

    if (activeVideo && activeVideo.playbackRate !== speed) {
      activeVideo.playbackRate = speed;
    }
    if (activeVideo) showIndicator();
    else hideIndicator();
  }

  function stopSpeeding() {
    if (!press) return;
    press = null;
    speeding = false;
    clearTimeout(holdTimer);
    holdTimer = null;
    clearInterval(updateTimer);
    updateTimer = null;
    restoreVideo();
    hideIndicator();
  }

  window.addEventListener(SPACE_DOWN, (event) => {
    if (press) return;
    const video = findCurrentVideo() || findCurrentVideo({ paused: true });
    if (!video) return;

    event.preventDefault();
    press = { video, url: location.href, startedAt: performance.now() };
    holdTimer = setTimeout(() => {
      holdTimer = null;
      if (!press || !findCurrentVideo()) return;
      speeding = true;
      syncActiveVideo();
      updateTimer = setInterval(syncActiveVideo, 150);
    }, HOLD_DELAY_MS);
  });

  window.addEventListener(SPACE_UP, () => {
    const released = press;
    const tapped = released && !speeding && performance.now() - released.startedAt < HOLD_DELAY_MS;
    stopSpeeding();
    if (!tapped || location.href !== released.url) return;

    const { video } = released;
    if (!video.isConnected || video.ended || visibleArea(video) === 0) return;
    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  });

  window.addEventListener("blur", stopSpeeding);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopSpeeding();
  });

  chrome.storage.sync.get({ speed: DEFAULT_SPEED }, (settings) => {
    speed = validSpeed(settings.speed);
    syncActiveVideo();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync" || !changes.speed) return;
    speed = validSpeed(changes.speed.newValue);
    syncActiveVideo();
  });
})();
