(() => {
  const SPACE_DOWN = "short-video-accelerator:space-down";
  const SPACE_UP = "short-video-accelerator:space-up";
  let capturingSpace = false;
  let suppressNextSpaceUp = false;

  function isSpace(event) {
    return event.code === "Space" || event.key === " " || event.key === "Spacebar";
  }

  function isTyping(target) {
    if (!(target instanceof Element)) return false;
    return Boolean(
      target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="textbox"]')
    );
  }

  function suppress(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  window.addEventListener("keydown", (event) => {
    if (!isSpace(event)) return;

    if (!capturingSpace && !event.repeat) {
      suppressNextSpaceUp = false;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
          event.isComposing || isTyping(event.target)) {
        return;
      }
      // The content script claims Space when it can control a visible video.
      capturingSpace = !window.dispatchEvent(new Event(SPACE_DOWN, { cancelable: true }));
    }

    if (capturingSpace || suppressNextSpaceUp) suppress(event);
  }, true);

  window.addEventListener("keypress", (event) => {
    if (isSpace(event) && (capturingSpace || suppressNextSpaceUp)) suppress(event);
  }, true);

  window.addEventListener("keyup", (event) => {
    if (!isSpace(event) || (!capturingSpace && !suppressNextSpaceUp)) return;
    suppress(event);
    const completedPress = capturingSpace;
    capturingSpace = false;
    suppressNextSpaceUp = false;
    if (completedPress) window.dispatchEvent(new Event(SPACE_UP));
  }, true);

  function releaseOnFocusLoss() {
    if (!capturingSpace) return;
    capturingSpace = false;
    suppressNextSpaceUp = true;
  }

  window.addEventListener("blur", releaseOnFocusLoss);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) releaseOnFocusLoss();
  });
})();
