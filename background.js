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

chrome.runtime.onInstalled.addListener(async () => {
  const { settings, profiles } = await chrome.storage.sync.get(["settings", "profiles"]);

  await chrome.storage.sync.set({
    settings: { ...DEFAULT_SETTINGS, ...(settings || {}) },
    profiles: profiles || {}
  });

  const { stats } = await chrome.storage.local.get("stats");
  if (!stats) {
    await chrome.storage.local.set({
      stats: { secondsSaved: 0, secondsWatched: 0, videosControlled: 0 }
    });
  }
});

const COMMAND_ACTIONS = {
  "increase-speed": { action: "adjustSpeed", delta: 1 },
  "decrease-speed": { action: "adjustSpeed", delta: -1 },
  "reset-speed": { action: "setSpeed", speed: 1 },
  "toggle-controller": { action: "toggleController" }
};

chrome.commands.onCommand.addListener(async (command) => {
  const message = COMMAND_ACTIONS[command];
  if (!message) return;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;

  try {
    await chrome.tabs.sendMessage(tab.id, message);
    await flashBadge(tab.id);
  } catch {
    // Restricted Chrome pages and pages opened before installation cannot receive messages.
  }
});

async function flashBadge(tabId) {
  await chrome.action.setBadgeBackgroundColor({ color: "#7c3aed", tabId });
  await chrome.action.setBadgeText({ text: "✓", tabId });
  setTimeout(() => chrome.action.setBadgeText({ text: "", tabId }), 650);
}
