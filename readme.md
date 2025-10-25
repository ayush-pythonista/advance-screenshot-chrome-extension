# Advanced Screenshot Chrome Extension

A powerful Chrome extension for capturing screenshots with multiple capture modes and customization options.

## Features

- **Capture Visible Area**: Takes a screenshot of the currently visible portion of the webpage
- **Capture Full Page**: Automatically scrolls and captures the entire webpage, stitching images together
- **Scrolling Screenshot**: Performs an animated scroll through the page before capturing

### Customization Options

- **Timestamp in Filename**: Optionally add timestamps to screenshot filenames
- **Auto-Download**: Choose to automatically download or open screenshots in a new tab
- **Format Selection**: Save as PNG (lossless) or JPEG (compressed)

## Installation

1. Download or clone all the extension files:
   - `manifest.json`
   - `popup.html`
   - `popup.js`
   - `background.js`

2. Create icon images (or use placeholder icons):
   - `icon16.png` (16x16 pixels)
   - `icon48.png` (48x48 pixels)
   - `icon128.png` (128x128 pixels)

3. Open Chrome and navigate to `chrome://extensions/`

4. Enable "Developer mode" (toggle in top-right corner)

5. Click "Load unpacked" and select the folder containing your extension files

6. The extension icon should appear in your Chrome toolbar

## Usage

1. Click the extension icon in the Chrome toolbar
2. Select your preferred options (timestamp, auto-download, format)
3. Choose a capture mode:
   - **Capture Visible Area**: Instant screenshot of what you see
   - **Capture Full Page**: Captures entire webpage (works best on long pages)
   - **Scrolling Screenshot**: Shows animated scroll then captures

## Creating Icons

If you don't have icons, you can create simple ones or use any image editing tool to create:
- A 16x16px icon for the toolbar
- A 48x48px icon for the extension management page
- A 128x128px icon for the Chrome Web Store

You can use online tools like Canva, Figma, or even create simple colored squares as placeholders.

## Permissions

This extension requires:
- `activeTab`: To capture screenshots of the current tab
- `downloads`: To save screenshots to your computer
- `scripting`: To inject scripts for full-page capture

## Notes

- Full page screenshots work best on standard webpages
- Some websites with lazy-loading content may not capture correctly
- The scrolling screenshot feature includes a visual animation before capture

## License

Free to use and modify for personal or commercial projects.