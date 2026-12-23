# Modern Medium

A Chrome extension that gives Medium a cleaner reading view. It hides the side columns, centers the article, and adds themes, fonts, typography controls and Markdown export.

> Modern Medium is an independent project. It is not affiliated with, endorsed by, or sponsored by Medium.

![Modern Medium](docs/screenshots/cover.png)

## Features

### Quick settings popup

Theme, font, sizes and layout toggles from the toolbar icon, with export buttons on article pages.

<img src="docs/screenshots/cover1.png" width="800">

### Settings page

Every option on one page, with a live preview of the theme and font.

![Settings page](docs/screenshots/cover-setting.png)


### Hide right sidebar

On article pages, the right column is removed and the article moves to the center of the page.

| Before | After |
| --- | --- |
| <img src="docs/screenshots/before.png" width="400"> | <img src="docs/screenshots/after.png" width="400"> |

### Clean home feed

On home, tag, profile and list pages, the right column is hidden and the feed is centered.

| Before | After |
| --- | --- |
| <img src="docs/screenshots/feed-before.png" width="400"> | <img src="docs/screenshots/feed-after.png" width="400"> |

### Themes

Five reading themes: Light, Sepia, Slate, Dark and Black. Medium's backgrounds, text and borders are recolored to match.

| Light | Sepia | Slate |
| --- | --- | --- |
| <img src="docs/screenshots/after.png" width="260"> | <img src="docs/screenshots/theme-sepia.png" width="260"> | <img src="docs/screenshots/theme-slate.png" width="260"> |
| **Dark** | **Black** | |
| <img src="docs/screenshots/theme-dark.png" width="260"> | <img src="docs/screenshots/theme-black.png" width="260"> | |

### Typography controls

Font size, line height, reading column width and justified text.

| Default (Charter, 720px column) | Literata, 820px column |
| --- | --- |
| <img src="docs/screenshots/after.png" width="400"> | <img src="docs/screenshots/typography.png" width="400"> |

### Auto-hide header and reading progress bar

The top bar slides away when you scroll down and comes back when you scroll up. A thin bar at the top of the page shows how far you are through the article.

| Top of the article | Scrolled to the middle |
| --- | --- |
| <img src="docs/screenshots/after.png" width="400"> | <img src="docs/screenshots/autohide-progress.png" width="400"> |

### Hide distractions

Optionally hide floating bottom bars, the "More from…" and "Recommended from Medium" sections, and "Sign in with Google" pop-ups.

### Markdown export

Copy an article as Markdown or download it as a `.md` file. The export includes an optional YAML front matter (title, author, date, URL), headings, lists, quotes, code blocks with their language, and images with captions.

### Keyboard shortcut

<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd> turns the extension on or off. You can change it at `chrome://extensions/shortcuts`.

### Auto theme

Follows your system's light/dark mode. You choose which theme to use for light mode and which for dark mode.

### Fonts

Original, Charter and System sans, plus seven bundled fonts: Literata, Merriweather, Lora, Source Serif 4, Inter, IBM Plex Sans and Atkinson Hyperlegible. You can also use any font installed on your computer. See Literata in the example under [Typography controls](#typography-controls).


## Installation

The extension is not on the Chrome Web Store yet. Load it from source:

1. Clone the repository:
   ```bash
   git clone https://github.com/iniakunhuda/modern-medium.git
   ```
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the `modern-medium` folder.
5. Open any Medium article.

It should also work in other Chromium-based browsers that support Manifest V3, such as Edge and Brave.

### Updating

Pull the latest changes, then click the reload button ↻ on the extension's card in `chrome://extensions` and refresh your Medium tabs.

## Usage

- **Popup**: click the toolbar icon to switch themes and fonts, adjust sizes and toggle layout options. On an article page, the popup also shows **Copy Markdown** and **Download .md**.
- **Settings page**: click **All settings →** in the popup, or right-click the toolbar icon and choose **Options**. This page holds every option, including auto theme, all fonts, a custom font name and the Markdown export options.
- **Turn it off**: use the switch at the top of the popup or press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd>.
- **Publications on their own domain** (for example `medium.engineering`): open a story there and click the toolbar icon. The popup offers **Enable on &lt;domain&gt;**, and Chrome asks you to allow access to that one site. To undo it, open the popup on that site and click **Turn off here**.

Changes apply right away. You don't need to reload the page.

## How it works

Medium's CSS class names are generated and change often, so Modern Medium does not rely on them. Instead, the content script finds elements by layout and computed style:

- **Article pages**: it finds the story's `<article>` (the one with an `<h1>` and real paragraphs). Elements that sit to its right or left are treated as side columns.
- **Feed pages**: it finds the column that holds the story cards, and the columns next to it.
- **Themes**: it marks elements by the color Medium actually renders (white or light grey backgrounds, dark or grey text, light borders), then recolors those.
- **Header and bottom bars**: it finds full-width fixed or sticky bars at the top and bottom edges of the screen.

The script only adds `data-cmr-*` attributes to the page. All styling is in `src/content.css`. Medium is a single-page app, so a `MutationObserver` re-runs the detection when the page changes.

## Privacy

- The extension makes **no network requests**. The fonts are bundled with it.
- Settings are stored locally with `chrome.storage.local`.
- It runs on `medium.com` and `*.medium.com`, plus any publication domain you enable yourself from the popup. Chrome asks you before each one.
- Permissions: `storage` for settings; `activeTab` and `scripting` so the popup can check whether the current tab is a Medium publication on its own domain and run there once you enable it. Access to such a domain is an optional permission, requested per site only when you click **Enable**.

## Project structure

```
manifest.json      Manifest V3 configuration
background.js      Keyboard shortcut, custom-domain sites, fonts for those sites
src/defaults.js    Default settings, theme and font lists (shared)
src/content.js     Layout detection (article / feed), theme and font application
src/content.css    Styles: themes, reading column, hidden elements
src/markdown.js    Article to Markdown conversion
popup/             Quick settings popup and export buttons
options/           Full settings page with live preview
fonts/             Bundled fonts (woff2, Latin subset)
icons/             Extension icons
```

## Known limitations

- Publications on their own custom domain have to be enabled one by one from the popup (see Usage).
- Medium changes its layout from time to time. If something stops working, please [open an issue](https://github.com/iniakunhuda/modern-medium/issues) with the page URL and a screenshot.

## Credits

- Inspired by [Modern for Hacker News](https://chromewebstore.google.com/detail/modern-for-hacker-news/dabkegjlekdcmefifaolmdhnhdcplklo).
- The bundled fonts come from [Google Fonts](https://fonts.google.com/) and are licensed under the [SIL Open Font License 1.1](https://openfontlicense.org/): Literata, Merriweather, Lora, Source Serif 4, Inter, IBM Plex Sans and Atkinson Hyperlegible Next. See [`fonts/OFL.txt`](fonts/OFL.txt).

## License

The extension's code is released under the [MIT License](LICENSE). The bundled fonts keep their own license, the [SIL Open Font License 1.1](fonts/OFL.txt).
