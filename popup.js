const elements = {
  pageStatus: document.querySelector("#pageStatus"),
  statusText: document.querySelector("#statusText"),
  speedValue: document.querySelector("#speedValue"),
  speedSlider: document.querySelector("#speedSlider"),
  remainingTime: document.querySelector("#remainingTime"),
  playIcon: document.querySelector("#playIcon"),
  playLabel: document.querySelector("#playLabel"),
  loopA: document.querySelector("#loopA"),
  loopB: document.querySelector("#loopB"),
  loopATime: document.querySelector("#loopATime"),
  loopBTime: document.querySelector("#loopBTime"),
  smartSilence: document.querySelector("#smartSilence"),
  silenceStatus: document.querySelector("#silenceStatus"),
  floatingController: document.querySelector("#floatingController"),
  controllerStatus: document.querySelector("#controllerStatus"),
  timeSaved: document.querySelector("#timeSaved"),
  videosControlled: document.querySelector("#videosControlled"),
  toast: document.querySelector("#toast")
};

let activeTabId = null;
let currentStatus = null;
let pollingTimer = null;

initialize();

async function initialize() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  activeTabId = tab?.id || null;
  bindEvents();
  await Promise.all([refreshStatus(), refreshStats()]);
  pollingTimer = setInterval(refreshStatus, 800);
}

function bindEvents() {
  document.querySelector("#slower").addEventListener("click", () => send({ action: "adjustSpeed", delta: -1 }));
  document.querySelector("#faster").addEventListener("click", () => send({ action: "adjustSpeed", delta: 1 }));

  elements.speedSlider.addEventListener("input", () => {
    elements.speedValue.textContent = `${Number(elements.speedSlider.value).toFixed(2)}×`;
  });
  elements.speedSlider.addEventListener("change", () => send({ action: "setSpeed", speed: Number(elements.speedSlider.value) }));

  document.querySelectorAll("[data-speed]").forEach((button) => {
    button.addEventListener("click", () => send({ action: "setSpeed", speed: Number(button.dataset.speed) }));
  });

  document.querySelector('[data-action="frame-back"]').addEventListener("click", () => send({ action: "frameStep", direction: -1 }));
  document.querySelector('[data-action="back"]').addEventListener("click", () => send({ action: "seek", seconds: -10 }));
  document.querySelector('[data-action="play"]').addEventListener("click", () => send({ action: "togglePlay" }));
  document.querySelector('[data-action="forward"]').addEventListener("click", () => send({ action: "seek", seconds: 10 }));
  document.querySelector('[data-action="frame-forward"]').addEventListener("click", () => send({ action: "frameStep", direction: 1 }));

  elements.loopA.addEventListener("click", () => send({ action: "setLoopA" }));
  elements.loopB.addEventListener("click", () => send({ action: "setLoopB" }));
  document.querySelector("#clearLoop").addEventListener("click", () => send({ action: "clearLoop" }));
  document.querySelector("#pictureInPicture").addEventListener("click", () => send({ action: "pictureInPicture" }, false));
  elements.smartSilence.addEventListener("click", () => send({ action: "toggleSilence" }, false));
  elements.floatingController.addEventListener("click", () => send({ action: "toggleController" }));

  document.querySelector("#openOptions").addEventListener("click", () => chrome.runtime.openOptionsPage());
  document.querySelector("#openShortcuts").addEventListener("click", () => chrome.tabs.create({ url: "chrome://extensions/shortcuts" }));
  document.querySelector("#resetStats").addEventListener("click", resetStats);

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.stats) renderStats(changes.stats.newValue);
  });

  addEventListener("unload", () => clearInterval(pollingTimer));
}

async function send(message, autoToast = true) {
  if (!activeTabId) return showToast("No active tab found.", true);
  try {
    const response = await chrome.tabs.sendMessage(activeTabId, message);
    if (!response?.ok) throw new Error(response?.error || "The command could not be completed.");
    currentStatus = { ...(currentStatus || {}), ...response };
    renderStatus(currentStatus);
    if (autoToast && message.action !== "getStatus") showToast(successMessage(message, response));
    setTimeout(refreshStatus, 80);
  } catch (error) {
    showToast(friendlyError(error), true);
  }
}

async function refreshStatus() {
  if (!activeTabId) return renderUnavailable("No active tab");
  try {
    const response = await chrome.tabs.sendMessage(activeTabId, { action: "getStatus" });
    if (!response?.ok) throw new Error(response?.error);
    currentStatus = response;
    renderStatus(response);
  } catch {
    renderUnavailable("Open a page with a video to start");
  }
}

function renderStatus(status) {
  const hasVideo = Boolean(status.hasVideo);
  elements.pageStatus.className = `page-status ${hasVideo ? "ready" : "error"}`;
  elements.statusText.textContent = hasVideo
    ? `${status.videoCount} video${status.videoCount === 1 ? "" : "s"} on ${status.host}`
    : `No video found on ${status.host}`;

  if (!elements.speedSlider.matches(":active")) {
    elements.speedValue.textContent = `${Number(status.speed || 1).toFixed(2)}×`;
    elements.speedSlider.value = String(status.speed || 1);
  }
  elements.remainingTime.textContent = status.hasVideo && status.duration
    ? `${formatDuration(Math.max(0, status.duration - status.currentTime) / Math.max(status.actualSpeed, 0.25))} remaining`
    : "— remaining";

  elements.playIcon.dataset.state = status.paused ? "paused" : "playing";
  elements.playLabel.textContent = status.paused ? "Play" : "Pause";
  elements.loopATime.textContent = status.loopA === null ? "Not set" : formatClock(status.loopA);
  elements.loopBTime.textContent = status.loopB === null ? "Not set" : formatClock(status.loopB);
  elements.loopA.classList.toggle("active", status.loopA !== null);
  elements.loopB.classList.toggle("active", status.loopB !== null);

  elements.smartSilence.classList.toggle("active", status.silenceEnabled);
  elements.smartSilence.setAttribute("aria-checked", String(Boolean(status.silenceEnabled)));
  elements.silenceStatus.textContent = status.silenceBoosting
    ? "Quiet section: accelerating now"
    : status.silenceEnabled
      ? "Listening locally for quiet sections"
      : status.silenceError || "Speed through quiet sections";

  elements.floatingController.classList.toggle("active", status.controllerVisible);
  elements.floatingController.setAttribute("aria-checked", String(Boolean(status.controllerVisible)));
  elements.controllerStatus.textContent = status.controllerVisible ? "Visible over the webpage" : "Hidden on this webpage";

  document.querySelectorAll(".transport button, .feature-grid button:not(#floatingController), #slower, #faster, .presets button").forEach((button) => {
    button.disabled = !hasVideo;
  });
  elements.floatingController.disabled = false;
  elements.speedSlider.disabled = !hasVideo;
  document.querySelectorAll("[data-speed]").forEach((button) => {
    button.classList.toggle("active", Number(button.dataset.speed) === Number(status.speed));
  });
}

function renderUnavailable(message) {
  elements.pageStatus.className = "page-status error";
  elements.statusText.textContent = message;
  document.querySelectorAll(".transport button, .feature-grid button, #slower, #faster, .presets button").forEach((button) => {
    button.disabled = true;
  });
  elements.speedSlider.disabled = true;
}

async function refreshStats() {
  const { stats = {} } = await chrome.storage.local.get("stats");
  renderStats(stats);
}

function renderStats(stats = {}) {
  elements.timeSaved.textContent = formatDuration(stats.secondsSaved || 0);
  elements.videosControlled.textContent = Math.round(stats.videosControlled || 0).toLocaleString();
}

async function resetStats() {
  await chrome.storage.local.set({ stats: { secondsSaved: 0, secondsWatched: 0, videosControlled: 0 } });
  renderStats({});
  showToast("PacePilot statistics reset.");
}

function successMessage(message, response) {
  if (["setSpeed", "adjustSpeed"].includes(message.action)) return `Speed set to ${Number(response.speed).toFixed(2)}×`;
  if (message.action === "setLoopA") return "Loop start set.";
  if (message.action === "setLoopB") return "Loop end set.";
  if (message.action === "clearLoop") return "A–B loop cleared.";
  if (message.action === "toggleController") return response.controllerVisible ? "Floating controller shown." : "Floating controller hidden.";
  return "Done.";
}

function friendlyError(error) {
  const message = String(error?.message || error || "Unknown error");
  if (message.includes("Receiving end does not exist")) return "Reload this webpage, then try again.";
  if (message.includes("Cannot access")) return "Chrome does not allow extensions on this page.";
  return message;
}

let toastTimer;
function showToast(message, isError = false) {
  clearTimeout(toastTimer);
  elements.toast.textContent = message;
  elements.toast.className = `toast show${isError ? " error" : ""}`;
  toastTimer = setTimeout(() => { elements.toast.className = "toast"; }, 2300);
}

function formatDuration(seconds) {
  const rounded = Math.max(0, Math.round(Number(seconds) || 0));
  if (rounded < 60) return `${rounded} sec`;
  if (rounded < 3600) return `${Math.round(rounded / 60)} min`;
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.round((rounded % 3600) / 60);
  return minutes ? `${hours} hr ${minutes} min` : `${hours} hr`;
}

function formatClock(seconds) {
  const rounded = Math.max(0, Math.floor(Number(seconds) || 0));
  const minutes = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${minutes}:${String(secs).padStart(2, "0")}`;
}
