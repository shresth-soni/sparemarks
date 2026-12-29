# Sparemarks

**Find duplicate Chrome bookmarks and put the extras somewhere you can see.** Sparemarks keeps one copy per folder by default. If you filed the same article under both Work and Reading, both folders keep it.

[Try a sample collection](https://shresth-soni.github.io/sparemarks/extension/) · [Download the extension](https://github.com/shresth-soni/sparemarks/releases/latest) · [Privacy](PRIVACY.md)

![Review duplicate groups and see which folder keeps each link](assets/review.png)

## Try it in Chrome

1. Download **sparemarks-1.0.0.zip** from [Releases](https://github.com/shresth-soni/sparemarks/releases/latest) and extract it to a folder you can leave in place.
2. Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select the folder containing `manifest.json`. From a source checkout, select `extension/`.
3. Click Sparemarks in Chrome's extensions menu. Open a row to choose a different copy, or uncheck it to leave the whole group alone.
4. Choose **Review move** and confirm. The extras move into **Sparemarks Archive**. To return them, choose **Undo last move** in the same browser profile.

The browser demo uses made-up data. The extension reads real bookmarks with Chrome's bookmarks permission. Unpacked installs need manual updates. Keep the install folder in place to retain the extension identity.

## What to expect

- Only identical HTTP or HTTPS addresses match. Different query strings, fragments, protocols and paths stay separate. Managed bookmarks and folders named **Sparemarks Archive** are excluded.
- **Across folders** compares within each top-level location. It can move copies out of intentionally different folders. Search selects entire groups and includes all matching groups beyond the first screen. Switching modes or rescanning resets your selection.
- Nothing is deleted. Total bookmark count stays the same. This does not repair sync problems or reduce a sync quota. Chrome can sync the moves. Before a large cleanup, consider exporting bookmarks from Chrome's Bookmark Manager.
- Undo works newest batch first. It needs the local records, archive entries and original parent folders. Edited collections can change positions. If a destination disappears, check the archive manually. Uninstalling clears local undo history and leaves the archive in Chrome.

## Development

The extension uses Manifest V3 and plain JavaScript with no build step. The service worker opens a tab on demand. The only declared permission is `bookmarks`. No account, API keys, analytics, remote fonts or backend.

Run `node --test` for matching and recovery tests. To run the isolated browser test, install Python Playwright and its Chromium binary, then run `python tests/browser.py`. Set `TEST_CHROME` to a Chrome for Testing executable to use an existing installation. The test refreshes the screenshots in `assets/` using synthetic bookmarks. Optional icon generation uses Pillow in `tests/brand.py`.

## Help improve Sparemarks

[Report a problem or suggest a change](https://github.com/shresth-soni/sparemarks/issues). Include your Chrome version, approximate collection size and whether you used Same folder or Across folders. Replace personal links and folder names with examples. If this saved you time, sharing it with someone who has just imported bookmarks helps.

[MIT license](LICENSE)
