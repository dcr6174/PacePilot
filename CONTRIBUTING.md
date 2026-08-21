# Contributing to PacePilot

Thank you for helping improve PacePilot.

## Before starting

1. Search existing issues to avoid duplicates.
2. Open an issue for substantial feature or architecture changes.
3. Keep each pull request focused on one change.
4. Never add analytics, advertisements, remote scripts, or unnecessary permissions.

## Development setup

1. Fork and clone the repository.
2. Open `chrome://extensions`.
3. Enable Developer mode.
4. Select **Load unpacked** and choose the repository root.
5. After changing extension code, select **Reload** on the PacePilot extension card and reload the test webpage.

Run static validation before committing:

```bash
npm test
```

## Testing checklist

- Speed presets and custom slider values work.
- Speed stays within 0.25×–16×.
- A–B looping returns to the correct start time.
- Frame stepping pauses the video and changes time.
- Picture-in-picture succeeds or reports a useful error.
- Smart Silence can be enabled on a compatible playing video.
- The floating controller remains usable and visually isolated from page styles.
- Per-site speeds and settings survive a page reload.
- Chrome internal pages fail gracefully.
- No errors appear in popup, service-worker, or page console logs.

Test at minimum on a plain HTML5 video page and two major video websites. Do not use private or copyrighted media in bug reports.

## Code style

- Use modern, dependency-free JavaScript where practical.
- Keep extension scripts compatible with Manifest V3.
- Prefer explicit names and small functions.
- Maintain keyboard accessibility and visible focus states.
- Request the narrowest Chrome permissions required for a feature.
- Update documentation and `CHANGELOG.md` when behaviour changes.

## Pull requests

Include:

- A clear explanation of the problem and solution.
- Manual testing steps and results.
- Screenshots for interface changes.
- Any permission or privacy impact.

By contributing, you agree that your contribution is provided under the repository's MIT License.
