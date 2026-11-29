# short video accelerator

A Chrome extension for Instagram videos, YouTube Shorts, and videos on the Threads website. No build tools are required. While a video is playing, hold down the spacebar to temporarily apply your chosen playback speed. The original speed returns when you release the spacebar, switch tabs, or the page loses focus. Chrome syncs your settings.

The extension icon shows two fast-forward triangles on an indigo background. The original vector artwork is in `icons/icon.svg`. Chrome uses the PNG icons in the same folder.

## Installation

1. Open `chrome://extensions` in Chrome.
2. Turn on **Developer mode** in the upper-right corner.
3. Click **Load unpacked** and select the project folder containing `manifest.json`.
4. Open or refresh an Instagram, YouTube Shorts, or Threads page and play a video.

## Usage

- Tap the spacebar to pause or resume playback. While a video is playing, hold the spacebar for about 0.2 seconds to speed it up and display the current playback speed. Release the spacebar to return to the original speed while the video keeps playing.
- Click the extension icon in the Chrome toolbar and use the slider to set a playback speed from **1.25× to 8×**. The default is **2×**.
- When a text field, comment box, or other editable area has focus, the spacebar still types a space.
- If you already have an older version installed, go to `chrome://extensions`, click the extension's **Reload** button, and refresh the video tab.

Run the keyboard behavior tests with `node --test tests/content.test.js`.
