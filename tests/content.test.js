const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const guardSource = fs.readFileSync(path.join(__dirname, "..", "keyboard-guard.js"), "utf8");
const contentSource = fs.readFileSync(path.join(__dirname, "..", "content.js"), "utf8");

function setup(url = "https://www.instagram.com/reels/") {
  const location = new URL(url);
  const listeners = new Map();
  const intervals = new Map();
  const timeouts = new Map();
  const videos = [];
  const elements = [];
  let nextTimer = 1;
  let now = 0;
  let storageChanged;

  class Element {
    constructor(editable = false) { this.editable = editable; }
    closest() { return this.editable ? this : null; }
  }

  class Event {
    constructor(type, { cancelable = false } = {}) {
      this.type = type;
      this.cancelable = cancelable;
    }
    preventDefault() { if (this.cancelable) this.prevented = true; }
  }

  function addListener(type, handler) {
    if (!listeners.has(type)) listeners.set(type, []);
    listeners.get(type).push(handler);
  }

  function emit(event) {
    for (const handler of listeners.get(event.type) || []) {
      handler(event);
      if (event.stopped) break;
    }
    return !event.prevented;
  }

  const window = {
    innerWidth: 1000,
    innerHeight: 800,
    addEventListener: addListener,
    dispatchEvent: emit,
  };
  const body = {
    appendChild(element) {
      element.isConnected = true;
      elements.push(element);
    },
  };
  const document = {
    hidden: false,
    body,
    addEventListener: addListener,
    querySelectorAll: () => videos,
    createElement: () => ({
      isConnected: false,
      setAttribute() {},
      remove() { this.isConnected = false; },
    }),
  };
  const chrome = {
    storage: {
      sync: { get: (_defaults, callback) => callback({ speed: 2 }) },
      onChanged: { addListener: (callback) => { storageChanged = callback; } },
    },
  };
  const context = {
    window, document, chrome, Element, Event, location,
    performance: { now: () => now },
    setTimeout: (callback, delay) => {
      const id = nextTimer++;
      timeouts.set(id, { callback, due: now + delay });
      return id;
    },
    clearTimeout: (id) => timeouts.delete(id),
    setInterval: (callback) => {
      const id = nextTimer++;
      intervals.set(id, callback);
      return id;
    },
    clearInterval: (id) => intervals.delete(id),
  };

  vm.runInNewContext(guardSource, context);
  vm.runInNewContext(contentSource, context);

  return {
    videos,
    intervals,
    timeouts,
    Element,
    on: addListener,
    indicator: () => elements.find((element) => element.isConnected && element.id === "short-video-accelerator-indicator"),
    video({ left = 0, top = 0, right = 500, bottom = 500, rate = 1, paused = false } = {}) {
      const video = {
        isConnected: true, paused, ended: false, playbackRate: rate,
        getBoundingClientRect: () => ({ left, top, right, bottom }),
        pause() { this.paused = true; },
        play() { this.paused = false; return Promise.resolve(); },
      };
      videos.push(video);
      return video;
    },
    dispatch(type, overrides = {}) {
      const event = {
        type, code: "Space", key: " ", target: new Element(),
        prevented: false, stopped: false,
        preventDefault() { this.prevented = true; },
        stopImmediatePropagation() { this.stopped = true; },
        ...overrides,
      };
      emit(event);
      return event;
    },
    advance(ms) {
      now += ms;
      for (const [id, timer] of [...timeouts]) {
        if (timer.due <= now) {
          timeouts.delete(id);
          timer.callback();
        }
      }
    },
    tick() { for (const callback of intervals.values()) callback(); },
    navigate(pathname) { location.pathname = pathname; },
    changeSpeed(speed) { storageChanged({ speed: { newValue: speed } }, "sync"); },
  };
}

test("a short Space press pauses and the next tap resumes at the same rate", () => {
  const app = setup();
  const video = app.video({ rate: 1.5 });
  let nativeToggles = 0;
  app.on("keyup", () => { nativeToggles += 1; });

  const down = app.dispatch("keydown");
  const press = app.dispatch("keypress");
  assert.equal(down.prevented, true);
  assert.equal(press.prevented, true);
  assert.equal(video.paused, false);
  assert.equal(video.playbackRate, 1.5);
  assert.equal(app.indicator(), undefined);

  app.advance(199);
  const up = app.dispatch("keyup");
  assert.equal(up.prevented, true);
  assert.equal(up.stopped, true);
  assert.equal(video.paused, true);
  assert.equal(video.playbackRate, 1.5);

  app.dispatch("keydown");
  app.advance(50);
  app.dispatch("keyup");
  assert.equal(video.paused, false);
  assert.equal(video.playbackRate, 1.5);
  assert.equal(nativeToggles, 0);
  assert.equal(app.timeouts.size, 0);
});

test("a long Space hold speeds the video and release restores playback rate without pausing", () => {
  const app = setup();
  const video = app.video({ rate: 1.5 });
  app.on("keyup", () => { video.paused = true; });

  app.dispatch("keydown");
  assert.equal(video.playbackRate, 1.5);
  app.advance(200);
  assert.equal(video.playbackRate, 2);
  assert.equal(app.indicator().textContent, "Speed boost · 2×");
  assert.equal(app.intervals.size, 1);

  app.dispatch("keyup");
  assert.equal(video.playbackRate, 1.5);
  assert.equal(video.paused, false);
  assert.equal(app.indicator(), undefined);
  assert.equal(app.intervals.size, 0);
});

test("Space is left alone in editable fields or when no video is visible", () => {
  const app = setup();
  const video = app.video({ paused: true });
  assert.equal(app.dispatch("keydown", { target: new app.Element(true) }).prevented, false);
  assert.equal(app.dispatch("keyup", { target: new app.Element(true) }).prevented, false);
  assert.equal(video.playbackRate, 1);

  video.getBoundingClientRect = () => ({ left: 1200, top: 0, right: 1700, bottom: 500 });
  assert.equal(app.dispatch("keydown").prevented, false);
  assert.equal(app.timeouts.size, 0);
});

test("holding Space on a paused video keeps it paused", () => {
  const app = setup();
  const video = app.video({ paused: true });
  app.dispatch("keydown");
  app.advance(200);
  app.dispatch("keyup");
  assert.equal(video.paused, true);
  assert.equal(app.indicator(), undefined);
});

test("losing focus cancels a tap, including repeated keydown before release", () => {
  const app = setup();
  const video = app.video();
  app.dispatch("keydown");
  app.advance(50);
  app.dispatch("blur");
  assert.equal(app.dispatch("keydown", { repeat: true }).prevented, true);
  assert.equal(app.dispatch("keyup").prevented, true);
  assert.equal(video.paused, false);
  assert.equal(app.timeouts.size, 0);
});

test("switching the visible Reel during a hold restores the old Reel", () => {
  const app = setup();
  const first = app.video({ rate: 1.25 });
  const second = app.video({ left: 1200, right: 1700, rate: 1.5 });
  app.dispatch("keydown");
  app.advance(200);
  assert.equal(first.playbackRate, 2);

  first.getBoundingClientRect = () => ({ left: -600, top: 0, right: -100, bottom: 500 });
  second.getBoundingClientRect = () => ({ left: 0, top: 0, right: 500, bottom: 500 });
  app.tick();
  assert.equal(first.playbackRate, 1.25);
  assert.equal(second.playbackRate, 2);

  app.dispatch("blur");
  assert.equal(second.playbackRate, 1.5);
  assert.equal(app.indicator(), undefined);
  assert.equal(app.intervals.size, 0);
  assert.equal(app.dispatch("keyup").prevented, true);
});

test("a changed speed takes effect during a hold", () => {
  const app = setup();
  const video = app.video();
  app.dispatch("keydown");
  app.advance(200);
  app.changeSpeed(3);
  assert.equal(video.playbackRate, 3);
  assert.equal(app.indicator().textContent, "Speed boost · 3×");
  app.dispatch("keyup");
  assert.equal(video.playbackRate, 1);
});

test("the indicator disappears if the playing video leaves the viewport", () => {
  const app = setup();
  const video = app.video();
  app.dispatch("keydown");
  app.advance(200);
  video.getBoundingClientRect = () => ({ left: 1200, top: 0, right: 1700, bottom: 500 });
  app.tick();
  assert.equal(video.playbackRate, 1);
  assert.equal(app.indicator(), undefined);
});

test("YouTube acceleration follows Shorts navigation in the same document", () => {
  const app = setup("https://www.youtube.com/watch?v=regular");
  const video = app.video({ rate: 1.5 });

  assert.equal(app.dispatch("keydown").prevented, false);
  assert.equal(app.dispatch("keyup").prevented, false);
  assert.equal(app.timeouts.size, 0);

  app.navigate("/shorts/first");
  app.dispatch("keydown");
  app.navigate("/watch");
  app.dispatch("keyup");
  assert.equal(video.paused, false);

  app.navigate("/shorts/first");
  assert.equal(app.dispatch("keydown").prevented, true);
  app.advance(200);
  assert.equal(video.playbackRate, 2);
  assert.equal(app.indicator().textContent, "Speed boost · 2×");

  app.navigate("/shorts/second");
  app.tick();
  assert.equal(video.playbackRate, 2);

  app.navigate("/watch");
  app.tick();
  assert.equal(video.playbackRate, 1.5);
  assert.equal(app.indicator(), undefined);
  app.dispatch("keyup");

  app.navigate("/shorts-preview");
  assert.equal(app.dispatch("keydown").prevented, false);
  assert.equal(app.timeouts.size, 0);
});
