<div align="center">
  <img src="assets/icon.svg" width="92" height="92" alt="PacePilot logo">
  <h1>PacePilot</h1>
  <p><strong>Control video speed and repeat a section in Chrome.</strong></p>
  <p>Start a video, open PacePilot and choose 1.5×. Select 1× to return to normal speed. The slider follows speeds from 0.25× to 16×, including speeds set with shortcuts.</p>

  [![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3)
  [![Validate extension](https://github.com/dcr6174/PacePilot/actions/workflows/validate.yml/badge.svg)](https://github.com/dcr6174/PacePilot/actions/workflows/validate.yml)
  [![License: MIT](https://img.shields.io/badge/License-MIT-8b5cf6.svg)](LICENSE)
</div>

![PacePilot — Your time. Your pace.](docs/store-assets/pacepilot-marquee-1400x560.png)

> PacePilot controls standard HTML5 video on websites such as video platforms, learning portals, news sites, and embedded media pages. It stores settings locally and never uploads browsing or audio data.

## Screenshots

| Popup | Settings | Floating controller |
|---|---|---|
| ![PacePilot popup](docs/screenshots/popup-light.png) | ![PacePilot settings](docs/screenshots/options-dark.png) | ![Floating controller on a video page](docs/screenshots/floating-controller.png) |

## Highlights

- Change playback speed from **0.25× to 16×**
- Remember a separate preferred speed for every website
- Use presets, a slider, buttons, or global keyboard shortcuts
- Create precise **A–B loops** for lessons, music, and demonstrations
- Move backward or forward one frame at a time
- Open supported videos in picture-in-picture mode
- Accelerate quiet sections with optional **Smart Silence**
- See the estimated viewing time remaining at the current speed
- Track total time saved and videos detected
- Use a compact, draggable floating controller
- Configure speed steps, frame rate, and silence sensitivity
- Keep all preferences and statistics inside Chrome

## Install locally

No build step or dependency installation is required.

1. Download this repository as a ZIP and extract it.
2. Open `chrome://extensions` in Google Chrome.
3. Enable **Developer mode** in the upper-right corner.
4. Select **Load unpacked**.
5. Choose the extracted `PacePilot` folder—the folder containing `manifest.json`.
6. Pin PacePilot from Chrome's Extensions menu.
7. Reload any video pages that were already open.

Chrome does not inject newly installed extensions into pages that were open before installation. If PacePilot says it cannot find the page, reload that tab once.

## Using PacePilot

Open a webpage containing an HTML5 video, then select the PacePilot toolbar icon.

| Control | What it does |
| --- | --- |
| Speed slider and presets | Sets the video's base playback speed |
| `−` / `+` | Changes speed using the configured step |
| Back / Forward | Seeks by 10 seconds |
| Previous / Next frame | Pauses and moves by one configured frame |
| Loop start `A` | Saves the current time as the loop beginning |
| Loop end `B` | Saves the current time as the loop ending |
| Smart Silence | Temporarily accelerates locally detected quiet sections |
| Mini player | Toggles picture-in-picture when supported |
| Floating controller | Shows or hides the draggable overlay |

### Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Alt` + `Shift` + `↑` | Increase speed |
| `Alt` + `Shift` + `↓` | Decrease speed |
| `Alt` + `Shift` + `0` | Reset speed to 1× |
| `Alt` + `Shift` + `V` | Show or hide the floating controller |

Shortcuts can be changed at `chrome://extensions/shortcuts`. Operating-system or other extension conflicts may prevent Chrome from assigning a suggested shortcut automatically.

## Smart Silence

Smart Silence samples the currently selected video's audio level inside the active webpage. When sound remains below the chosen threshold for the configured delay, PacePilot temporarily increases playback speed and restores the normal speed when sound returns.

Audio is processed in memory by Chrome. It is not recorded, saved, or transmitted. Some DRM-protected videos, cross-origin players, and custom players do not expose an audio stream; PacePilot will report that limitation without affecting normal speed control.

## Privacy and permissions

PacePilot requests:

- **Website access** through its content script so it can discover and control HTML5 `<video>` elements.
- **Storage** to save preferences, per-site speeds, and local statistics.

There are no analytics, advertisements, accounts, remote scripts, or external servers. See [PRIVACY.md](PRIVACY.md) for the full policy.

## Project structure

```text
PacePilot/
├── .github/                 GitHub Actions and issue templates
├── assets/                  Source and generated extension icons
├── docs/store-assets/       Chrome Web Store screenshots and promo media
├── scripts/validate.mjs     Dependency-free validation script
├── manifest.json            Manifest V3 configuration
├── background.js            Keyboard command service worker
├── content.js               Video engine and floating controller
├── popup.html/css/js        Toolbar interface
├── options.html/css/js      Settings interface
├── README.md                Project documentation
├── PRIVACY.md               Privacy policy
└── STORE_LISTING.md         Chrome Web Store listing copy
```

## Validate the extension

Node.js 18 or newer is optional and only needed to run repository validation:

```bash
npm test
```

The script validates the manifest, confirms every referenced extension file exists, and checks JavaScript syntax. The same command runs automatically on pushes and pull requests through GitHub Actions.

## Clone the repository

```bash
git clone https://github.com/dcr6174/PacePilot.git
cd PacePilot
npm test
```

## Create a GitHub release

1. Open the repository's **Releases** page.
2. Select **Draft a new release**.
3. Create the tag `v1.0.0` and title it `PacePilot 1.0.0`.
4. Copy the `1.0.0` section from [CHANGELOG.md](CHANGELOG.md).
5. Attach a ZIP containing the extension files.
6. Publish the release.

Do not include the repository's `.git` folder in the extension ZIP.

## Chrome Web Store preparation

The listing copy is in [STORE_LISTING.md](STORE_LISTING.md), and the finished screenshots, promotional tile, marquee image, and promo video are in [`docs/store-assets`](docs/store-assets). Before submission:

1. Test the unpacked extension on several video websites.
2. Select the five recommended `1280 × 800` screenshots from the store-assets guide.
3. Host `PRIVACY.md` publicly—your GitHub file URL can be used.
4. Create a ZIP whose root directly contains `manifest.json`.
5. Upload the ZIP to the Chrome Web Store Developer Dashboard.

## Known limitations

- Chrome internal pages such as `chrome://extensions` do not allow content scripts.
- Pages opened before installation must be reloaded once.
- Some sites use custom or protected players that restrict speed, audio capture, or picture-in-picture.
- Smart Silence is best-effort and disabled until the user activates it.
- The content script currently controls videos in the top-level page, not cross-origin iframe players.

## Roadmap

- [ ] Site exclusion list
- [ ] Custom user-defined speed presets
- [ ] Subtitle and chapter navigation
- [ ] Controller position persistence
- [ ] Optional support for cross-origin iframe players
- [ ] Automated browser integration tests
- [ ] Firefox compatibility package

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before submitting a change. Please report security-sensitive problems using [SECURITY.md](SECURITY.md), not a public issue.

## License

PacePilot is available under the [MIT License](LICENSE).
