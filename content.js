(() => {
  "use strict";

  if (window.__pacePilotLoaded) return;
  window.__pacePilotLoaded = true;

  const DEFAULT_SETTINGS = {
    defaultSpeed: 1,
    speedStep: 0.25,
    rememberPerSite: true,
    showController: true,
    silenceSpeed: 4,
    silenceThreshold: 0.012,
    silenceDelay: 450,
    frameRate: 30
  };

  const state = {
    settings: { ...DEFAULT_SETTINGS },
    profiles: {},
    rate: 1,
    selectedVideo: null,
    loopA: null,
    loopB: null,
    controllerHost: null,
    controllerRoot: null,
    controllerVisible: true,
    ignoreRateEventsUntil: 0,
    observedVideos: new WeakSet(),
    pendingStats: { secondsSaved: 0, secondsWatched: 0, videosControlled: 0 },
    silence: {
      enabled: false,
      boosting: false,
      quietSince: 0,
      context: null,
      source: null,
      stream: null,
      analyser: null,
      data: null,
      frame: null,
      error: ""
    }
  };

  initialize();

  async function initialize() {
    const stored = await chrome.storage.sync.get(["settings", "profiles"]);
    state.settings = { ...DEFAULT_SETTINGS, ...(stored.settings || {}) };
    state.profiles = stored.profiles || {};
    state.controllerVisible = state.settings.showController;

    const remembered = state.settings.rememberPerSite
      ? state.profiles[location.hostname]
      : undefined;
    state.rate = sanitizeRate(remembered ?? state.settings.defaultSpeed);

    discoverVideos();
    applyRate(state.rate, false);
    if (state.controllerVisible) createController();
    watchForVideos();
    startStatsClock();
  }

  function getVideos() {
    return [...document.querySelectorAll("video")].filter((video) => video.isConnected);
  }

  function discoverVideos() {
    for (const video of getVideos()) {
      if (state.observedVideos.has(video)) continue;
      state.observedVideos.add(video);
      state.pendingStats.videosControlled += 1;

      video.addEventListener("play", () => {
        state.selectedVideo = video;
        applyRateToVideo(video, state.rate);
        updateController();
      });

      video.addEventListener("ratechange", () => {
        if (Date.now() < state.ignoreRateEventsUntil || state.silence.boosting) return;
        if (video === chooseVideo()) {
          state.rate = sanitizeRate(video.playbackRate);
          persistProfile();
          updateController();
        }
      });

      video.addEventListener("timeupdate", () => {
        if (video !== chooseVideo()) return;
        if (state.loopA !== null && state.loopB !== null && video.currentTime >= state.loopB) {
          video.currentTime = state.loopA;
          void video.play();
        }
        updateController();
      });

      applyRateToVideo(video, state.rate);
    }

    if (!state.selectedVideo) state.selectedVideo = chooseVideo();
    updateController();
  }

  function watchForVideos() {
    const observer = new MutationObserver((mutations) => {
      if (mutations.some((mutation) => mutation.addedNodes.length > 0)) discoverVideos();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  function chooseVideo() {
    const videos = getVideos();
    if (!videos.length) return null;
    if (state.selectedVideo?.isConnected && !state.selectedVideo.paused) return state.selectedVideo;

    return videos
      .map((video) => ({ video, score: videoScore(video) }))
      .sort((a, b) => b.score - a.score)[0].video;
  }

  function videoScore(video) {
    const rect = video.getBoundingClientRect();
    const width = Math.max(0, Math.min(rect.right, innerWidth) - Math.max(rect.left, 0));
    const height = Math.max(0, Math.min(rect.bottom, innerHeight) - Math.max(rect.top, 0));
    const visibleArea = width * height;
    return visibleArea + (!video.paused && !video.ended ? 1_000_000_000 : 0);
  }

  function sanitizeRate(value) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return 1;
    return Math.round(Math.min(16, Math.max(0.25, parsed)) * 100) / 100;
  }

  function applyRate(rate, persist = true) {
    state.rate = sanitizeRate(rate);
    state.ignoreRateEventsUntil = Date.now() + 350;
    for (const video of getVideos()) applyRateToVideo(video, state.rate);
    if (persist) persistProfile();
    updateController();
    return state.rate;
  }

  function applyRateToVideo(video, rate) {
    try {
      const effectiveRate = state.silence.boosting && video === chooseVideo()
        ? Math.max(state.rate, state.settings.silenceSpeed)
        : rate;
      video.defaultPlaybackRate = state.rate;
      video.playbackRate = effectiveRate;
    } catch {
      // Some protected media players reject programmatic playback changes.
    }
  }

  async function persistProfile() {
    if (!state.settings.rememberPerSite) return;
    state.profiles = { ...state.profiles, [location.hostname]: state.rate };
    await chrome.storage.sync.set({ profiles: state.profiles });
  }

  function setLoopPoint(point) {
    const video = chooseVideo();
    if (!video) return false;
    if (point === "A") {
      state.loopA = video.currentTime;
      if (state.loopB !== null && state.loopB <= state.loopA) state.loopB = null;
    } else {
      if (state.loopA === null) state.loopA = 0;
      state.loopB = Math.max(video.currentTime, state.loopA + 0.1);
    }
    updateController();
    return true;
  }

  function clearLoop() {
    state.loopA = null;
    state.loopB = null;
    updateController();
  }

  function frameStep(direction) {
    const video = chooseVideo();
    if (!video) return false;
    video.pause();
    video.currentTime = Math.max(0, video.currentTime + direction / state.settings.frameRate);
    updateController();
    return true;
  }

  async function togglePictureInPicture() {
    const video = chooseVideo();
    if (!video || !document.pictureInPictureEnabled) {
      throw new Error("Picture-in-picture is unavailable for this video.");
    }
    if (document.pictureInPictureElement) {
      await document.exitPictureInPicture();
    } else {
      await video.requestPictureInPicture();
    }
    return Boolean(document.pictureInPictureElement);
  }

  async function toggleSmartSilence() {
    if (state.silence.enabled) {
      await disableSmartSilence();
      return { enabled: false, error: "" };
    }

    const video = chooseVideo();
    if (!video) throw new Error("No video found on this page.");
    if (typeof video.captureStream !== "function") {
      throw new Error("This player does not expose audio for silence detection.");
    }

    let stream = null;
    let context = null;
    try {
      stream = video.captureStream();
      if (!stream.getAudioTracks().length) {
        throw new Error("Start the video, then enable Smart Silence again.");
      }

      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) throw new Error("Web Audio is unavailable in this browser.");

      context = new AudioContextClass();
      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.25;
      source.connect(analyser);
      await context.resume();
      if (context.state !== "running") {
        throw new Error("Use the S button on the floating controller to activate Smart Silence.");
      }

      state.silence = {
        enabled: true,
        boosting: false,
        quietSince: 0,
        context,
        source,
        stream,
        analyser,
        data: new Uint8Array(analyser.fftSize),
        frame: null,
        error: ""
      };

      monitorSilence();
      updateController();
      return { enabled: true, error: "" };
    } catch (error) {
      if (stream) {
        for (const track of stream.getTracks()) track.stop();
      }
      if (context && context.state !== "closed") await context.close();
      state.silence.error = error.message;
      await disableSmartSilence(false);
      throw error;
    }
  }

  function monitorSilence() {
    if (!state.silence.enabled) return;
    const video = chooseVideo();

    if (video && !video.paused && !video.ended) {
      state.silence.analyser.getByteTimeDomainData(state.silence.data);
      let sumSquares = 0;
      for (const sample of state.silence.data) {
        const normalized = (sample - 128) / 128;
        sumSquares += normalized * normalized;
      }
      const rms = Math.sqrt(sumSquares / state.silence.data.length);

      if (rms < state.settings.silenceThreshold) {
        if (!state.silence.quietSince) state.silence.quietSince = performance.now();
        const quietFor = performance.now() - state.silence.quietSince;
        if (!state.silence.boosting && quietFor >= state.settings.silenceDelay) {
          state.silence.boosting = true;
          state.ignoreRateEventsUntil = Date.now() + 350;
          applyRateToVideo(video, state.rate);
          updateController();
        }
      } else {
        state.silence.quietSince = 0;
        if (state.silence.boosting) {
          state.silence.boosting = false;
          state.ignoreRateEventsUntil = Date.now() + 350;
          applyRateToVideo(video, state.rate);
          updateController();
        }
      }
    }

    state.silence.frame = requestAnimationFrame(monitorSilence);
  }

  async function disableSmartSilence(clearError = true) {
    if (state.silence.frame) cancelAnimationFrame(state.silence.frame);
    if (state.silence.stream) {
      for (const track of state.silence.stream.getTracks()) track.stop();
    }
    if (state.silence.context && state.silence.context.state !== "closed") {
      await state.silence.context.close();
    }

    const existingError = clearError ? "" : state.silence.error;
    state.silence = {
      enabled: false,
      boosting: false,
      quietSince: 0,
      context: null,
      source: null,
      stream: null,
      analyser: null,
      data: null,
      frame: null,
      error: existingError
    };
    applyRate(state.rate, false);
    updateController();
  }

  function startStatsClock() {
    let lastTick = performance.now();
    setInterval(() => {
      const now = performance.now();
      const elapsed = Math.min(2, (now - lastTick) / 1000);
      lastTick = now;
      const video = chooseVideo();

      if (video && !video.paused && !video.ended) {
        state.pendingStats.secondsWatched += elapsed;
        if (video.playbackRate > 1) {
          state.pendingStats.secondsSaved += elapsed * (video.playbackRate - 1);
        }
      }
    }, 1000);

    setInterval(flushStats, 10_000);
    addEventListener("pagehide", flushStats);
  }

  async function flushStats() {
    const pending = { ...state.pendingStats };
    state.pendingStats = { secondsSaved: 0, secondsWatched: 0, videosControlled: 0 };
    if (!pending.secondsSaved && !pending.secondsWatched && !pending.videosControlled) return;

    try {
      const { stats = {} } = await chrome.storage.local.get("stats");
      await chrome.storage.local.set({
        stats: {
          secondsSaved: (stats.secondsSaved || 0) + pending.secondsSaved,
          secondsWatched: (stats.secondsWatched || 0) + pending.secondsWatched,
          videosControlled: (stats.videosControlled || 0) + pending.videosControlled
        }
      });
    } catch {
      state.pendingStats.secondsSaved += pending.secondsSaved;
      state.pendingStats.secondsWatched += pending.secondsWatched;
      state.pendingStats.videosControlled += pending.videosControlled;
    }
  }

  function getStatus() {
    const video = chooseVideo();
    return {
      ok: true,
      host: location.hostname,
      videoCount: getVideos().length,
      hasVideo: Boolean(video),
      speed: state.rate,
      actualSpeed: video?.playbackRate || state.rate,
      paused: video?.paused ?? true,
      currentTime: video?.currentTime || 0,
      duration: Number.isFinite(video?.duration) ? video.duration : 0,
      loopA: state.loopA,
      loopB: state.loopB,
      controllerVisible: state.controllerVisible,
      silenceEnabled: state.silence.enabled,
      silenceBoosting: state.silence.boosting,
      silenceError: state.silence.error
    };
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    handleMessage(message)
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  });

  async function handleMessage(message) {
    const video = chooseVideo();
    switch (message.action) {
      case "getStatus":
        return getStatus();
      case "setSpeed":
        return { speed: applyRate(message.speed) };
      case "adjustSpeed": {
        const direction = Number(message.delta) || 0;
        return { speed: applyRate(state.rate + direction * state.settings.speedStep) };
      }
      case "togglePlay":
        if (!video) throw new Error("No video found on this page.");
        if (video.paused) await video.play();
        else video.pause();
        return getStatus();
      case "seek":
        if (!video) throw new Error("No video found on this page.");
        video.currentTime = Math.max(0, Math.min(video.duration || Infinity, video.currentTime + Number(message.seconds || 0)));
        return getStatus();
      case "setLoopA":
        return { set: setLoopPoint("A"), ...getStatus() };
      case "setLoopB":
        return { set: setLoopPoint("B"), ...getStatus() };
      case "clearLoop":
        clearLoop();
        return getStatus();
      case "frameStep":
        return { stepped: frameStep(Number(message.direction) || 1), ...getStatus() };
      case "pictureInPicture":
        return { pictureInPicture: await togglePictureInPicture() };
      case "toggleSilence":
        return await toggleSmartSilence();
      case "toggleController":
        setControllerVisible(!state.controllerVisible);
        return { controllerVisible: state.controllerVisible };
      case "showController":
        setControllerVisible(Boolean(message.visible));
        return { controllerVisible: state.controllerVisible };
      default:
        throw new Error("Unknown PacePilot action.");
    }
  }

  function setControllerVisible(visible) {
    state.controllerVisible = visible;
    if (visible) createController();
    else removeController();
  }

  function createController() {
    if (state.controllerHost?.isConnected) {
      state.controllerHost.hidden = false;
      updateController();
      return;
    }

    const host = document.createElement("div");
    host.id = "pacepilot-controller";
    host.style.cssText = "position:fixed;right:20px;bottom:20px;z-index:2147483647;display:block;";
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = `
      <style>
        :host { all: initial; }
        .panel { display:flex; align-items:center; gap:5px; padding:7px; color:#f8fafc; background:rgba(15,23,42,.96); border:1px solid rgba(148,163,184,.28); border-radius:14px; box-shadow:0 14px 38px rgba(2,6,23,.42); font:600 12px/1.2 Inter,ui-sans-serif,system-ui,sans-serif; backdrop-filter:blur(12px); user-select:none; }
        button { display:grid; place-items:center; min-width:30px; height:30px; padding:0 8px; color:#e2e8f0; background:#1e293b; border:1px solid #334155; border-radius:9px; font:inherit; cursor:pointer; }
        button:hover { color:white; background:#334155; border-color:#64748b; }
        button.active { color:white; background:#7c3aed; border-color:#8b5cf6; }
        .speed { min-width:52px; color:white; background:linear-gradient(135deg,#7c3aed,#2563eb); border-color:transparent; font-variant-numeric:tabular-nums; }
        .drag { padding:0 3px; color:#94a3b8; cursor:grab; font-size:16px; }
        .drag:active { cursor:grabbing; }
        .time { min-width:52px; padding:0 4px; color:#94a3b8; text-align:center; font-variant-numeric:tabular-nums; }
        .close { min-width:26px; width:26px; color:#94a3b8; background:transparent; border-color:transparent; }
        .divider { width:1px; height:20px; background:#334155; }
      </style>
      <div class="panel" role="toolbar" aria-label="PacePilot video controls">
        <span class="drag" title="Drag PacePilot">⋮⋮</span>
        <button data-action="slower" title="Slower (Alt+Shift+Down)">−</button>
        <button class="speed" data-action="reset" title="Reset to 1×">1.00×</button>
        <button data-action="faster" title="Faster (Alt+Shift+Up)">+</button>
        <span class="divider"></span>
        <button data-action="loop-a" title="Set loop start">A</button>
        <button data-action="loop-b" title="Set loop end">B</button>
        <button data-action="clear-loop" title="Clear loop">↻</button>
        <button data-action="silence" title="Accelerate quiet sections">S</button>
        <button data-action="pip" title="Picture in picture">PiP</button>
        <span class="time">--:--</span>
        <button class="close" data-action="close" title="Hide controller">×</button>
      </div>`;

    root.querySelector(".panel").addEventListener("click", async (event) => {
      const button = event.target.closest("button[data-action]");
      if (!button) return;
      const action = button.dataset.action;
      try {
        if (action === "slower") applyRate(state.rate - state.settings.speedStep);
        if (action === "faster") applyRate(state.rate + state.settings.speedStep);
        if (action === "reset") applyRate(1);
        if (action === "loop-a") setLoopPoint("A");
        if (action === "loop-b") setLoopPoint("B");
        if (action === "clear-loop") clearLoop();
        if (action === "silence") await toggleSmartSilence();
        if (action === "pip") await togglePictureInPicture();
        if (action === "close") setControllerVisible(false);
      } catch (error) {
        showControllerError(error.message);
      }
    });

    makeDraggable(host, root.querySelector(".drag"));
    document.documentElement.append(host);
    state.controllerHost = host;
    state.controllerRoot = root;
    updateController();
  }

  function removeController() {
    state.controllerHost?.remove();
    state.controllerHost = null;
    state.controllerRoot = null;
  }

  function makeDraggable(host, handle) {
    let drag = null;
    handle.addEventListener("pointerdown", (event) => {
      const rect = host.getBoundingClientRect();
      drag = { offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top };
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener("pointermove", (event) => {
      if (!drag) return;
      const left = Math.max(0, Math.min(innerWidth - host.offsetWidth, event.clientX - drag.offsetX));
      const top = Math.max(0, Math.min(innerHeight - host.offsetHeight, event.clientY - drag.offsetY));
      host.style.left = `${left}px`;
      host.style.top = `${top}px`;
      host.style.right = "auto";
      host.style.bottom = "auto";
    });
    handle.addEventListener("pointerup", () => { drag = null; });
    handle.addEventListener("pointercancel", () => { drag = null; });
  }

  function updateController() {
    if (!state.controllerRoot) return;
    const video = chooseVideo();
    const speed = state.controllerRoot.querySelector(".speed");
    const time = state.controllerRoot.querySelector(".time");
    const loopA = state.controllerRoot.querySelector('[data-action="loop-a"]');
    const loopB = state.controllerRoot.querySelector('[data-action="loop-b"]');
    const silence = state.controllerRoot.querySelector('[data-action="silence"]');

    speed.textContent = `${state.rate.toFixed(2)}×`;
    const remaining = video && Number.isFinite(video.duration)
      ? Math.max(0, video.duration - video.currentTime) / Math.max(video.playbackRate, 0.25)
      : 0;
    time.textContent = video ? formatTime(remaining) : "No video";
    loopA.classList.toggle("active", state.loopA !== null);
    loopB.classList.toggle("active", state.loopB !== null);
    silence.classList.toggle("active", state.silence.enabled);
    silence.textContent = state.silence.boosting ? "S⚡" : "S";
  }

  function showControllerError(message) {
    if (!state.controllerRoot) return;
    const time = state.controllerRoot.querySelector(".time");
    const original = time.textContent;
    time.textContent = "Error";
    time.title = message;
    setTimeout(() => {
      time.textContent = original;
      time.title = "";
      updateController();
    }, 2200);
  }

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "--:--";
    const rounded = Math.ceil(seconds);
    const hours = Math.floor(rounded / 3600);
    const minutes = Math.floor((rounded % 3600) / 60);
    const secs = rounded % 60;
    return hours
      ? `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
      : `${minutes}:${String(secs).padStart(2, "0")}`;
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    if (changes.settings) {
      state.settings = { ...DEFAULT_SETTINGS, ...changes.settings.newValue };
      if (state.settings.showController && state.controllerVisible) createController();
      if (!state.settings.showController) setControllerVisible(false);
    }
    if (changes.profiles) state.profiles = changes.profiles.newValue || {};
  });
})();
