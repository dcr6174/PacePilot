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

const fields = {
  defaultSpeed: document.querySelector("#defaultSpeed"),
  speedStep: document.querySelector("#speedStep"),
  rememberPerSite: document.querySelector("#rememberPerSite"),
  showController: document.querySelector("#showController"),
  silenceSpeed: document.querySelector("#silenceSpeed"),
  silenceThreshold: document.querySelector("#silenceThreshold"),
  silenceDelay: document.querySelector("#silenceDelay"),
  frameRate: document.querySelector("#frameRate")
};

loadSettings();

async function loadSettings() {
  const { settings = {} } = await chrome.storage.sync.get("settings");
  const values = { ...DEFAULT_SETTINGS, ...settings };
  for (const [key, field] of Object.entries(fields)) {
    if (field.type === "checkbox") field.checked = Boolean(values[key]);
    else field.value = values[key];
  }
}

document.querySelector("#settingsForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const settings = {
    defaultSpeed: clamp(fields.defaultSpeed.value, 0.25, 16),
    speedStep: clamp(fields.speedStep.value, 0.05, 1),
    rememberPerSite: fields.rememberPerSite.checked,
    showController: fields.showController.checked,
    silenceSpeed: clamp(fields.silenceSpeed.value, 1.25, 16),
    silenceThreshold: clamp(fields.silenceThreshold.value, 0.002, 0.08),
    silenceDelay: clamp(fields.silenceDelay.value, 100, 3000),
    frameRate: clamp(fields.frameRate.value, 24, 60)
  };
  await chrome.storage.sync.set({ settings });
  showStatus("Settings saved. Reload open video pages to apply every change.");
});

document.querySelector("#customizeShortcuts").addEventListener("click", () => {
  chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
});

document.querySelector("#clearProfiles").addEventListener("click", async () => {
  await chrome.storage.sync.set({ profiles: {} });
  showStatus("Website speed profiles cleared.");
});

document.querySelector("#clearStats").addEventListener("click", async () => {
  await chrome.storage.local.set({ stats: { secondsSaved: 0, secondsWatched: 0, videosControlled: 0 } });
  showStatus("PacePilot statistics reset.");
});

function clamp(value, min, max) {
  const number = Number(value);
  return Math.min(max, Math.max(min, Number.isFinite(number) ? number : min));
}

let statusTimer;
function showStatus(message) {
  clearTimeout(statusTimer);
  const status = document.querySelector("#saveStatus");
  status.textContent = message;
  status.classList.add("success");
  statusTimer = setTimeout(() => {
    status.textContent = "Settings are saved locally in Chrome.";
    status.classList.remove("success");
  }, 3200);
}
