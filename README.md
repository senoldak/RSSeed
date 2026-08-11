# RSSeed — RSS Reader for Chrome

A build-free RSS reader that lives in the Chrome side panel and offers a
distraction-free reader mode.

## Features

- Side-panel feed list with unread counters, search, and filters (All / Unread / Favorites)
- Reader mode: text-to-speech, light / dark / sepia themes, font and size control
- Full-content extraction (readability-style) with an "Open Original" link
- Periodic background refresh (default 15 min) with optional notifications
- Add feeds manually, detect feeds on the current page, import/export OPML
- All data stays local in IndexedDB — no account required

## Installation

1. Clone or copy this repository.
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select this folder.

No build step is needed — the extension runs directly from `src/`.

Open the panel from the toolbar icon or press `Alt+Shift+R`.

## Development

```bash
npm install   # install test dependencies
npm test      # run the Vitest suite
```

## Commands

- `npm test` — runs the unit test suite (Vitest)

## License

[MIT](./LICENSE)
