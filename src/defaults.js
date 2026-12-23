// Shared by the content script, the popup and the settings page.
/* eslint-disable no-unused-vars */
const CMR_DEFAULTS = Object.freeze({
  enabled: true,
  theme: 'light', // light | sepia | slate | dark | black
  autoTheme: false, // follow the system light/dark mode
  autoLight: 'light', // theme used when the system is light
  autoDark: 'dark', // theme used when the system is dark
  font: 'serif', // an id from CMR_FONTS
  customFont: '', // used when font === 'custom'
  fontSize: 20, // px
  lineHeight: 1.6,
  width: 720, // px, reading column width
  justify: false,
  hideSidebar: true, // right column on article pages
  hideLeftNav: true, // left navigation column, if any
  cleanFeed: true, // home / list pages: hide the right column, center the feed
  autoHideHeader: true, // slide a fixed top bar away when scrolling down
  hideBottomBar: false, // floating bars stuck to the bottom of the screen
  hideRecommendations: false, // "More from …" / "Recommended from Medium"
  hideSignInPrompts: true, // Google one-tap and similar pop-ups
  progressBar: true,
  mdFrontMatter: true, // Markdown export: YAML header with title, author, url
  mdImages: true // Markdown export: keep images
});

const CMR_THEMES = Object.freeze([
  { id: 'light', name: 'Light' },
  { id: 'sepia', name: 'Sepia' },
  { id: 'slate', name: 'Slate' },
  { id: 'dark', name: 'Dark' },
  { id: 'black', name: 'Black' }
]);

// file: bundled in /fonts as <file>-normal.woff2 and <file>-italic.woff2
const CMR_FONTS = Object.freeze([
  { id: 'original', name: 'Original', kind: 'original', stack: '' },
  { id: 'serif', name: 'Charter', kind: 'serif', stack: 'Charter, "Bitstream Charter", "Source Serif Pro", Georgia, Cambria, serif' },
  { id: 'sans', name: 'System sans', kind: 'sans', stack: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif' },
  { id: 'literata', name: 'Literata', kind: 'serif', file: 'literata', stack: '"CMR Literata", Georgia, serif' },
  { id: 'merriweather', name: 'Merriweather', kind: 'serif', file: 'merriweather', stack: '"CMR Merriweather", Georgia, serif' },
  { id: 'lora', name: 'Lora', kind: 'serif', file: 'lora', stack: '"CMR Lora", Georgia, serif' },
  { id: 'source-serif-4', name: 'Source Serif 4', kind: 'serif', file: 'source-serif-4', stack: '"CMR Source Serif 4", Georgia, serif' },
  { id: 'inter', name: 'Inter', kind: 'sans', file: 'inter', stack: '"CMR Inter", system-ui, sans-serif' },
  { id: 'ibm-plex-sans', name: 'IBM Plex Sans', kind: 'sans', file: 'ibm-plex-sans', stack: '"CMR IBM Plex Sans", system-ui, sans-serif' },
  { id: 'atkinson-next', name: 'Atkinson Hyperlegible', kind: 'sans', file: 'atkinson-next', stack: '"CMR Atkinson Hyperlegible", system-ui, sans-serif' },
  { id: 'custom', name: 'Custom', kind: 'custom', stack: '' }
]);

function cmrFont(id) {
  return CMR_FONTS.find((f) => f.id === id) || CMR_FONTS[0];
}

// CSS font-family for the settings, or '' for "keep Medium's font".
function cmrFontStack(settings) {
  if (settings.font === 'custom') {
    const name = (settings.customFont || '').replace(/["\\;{}]/g, '').trim();
    return name ? `"${name}", Georgia, serif` : '';
  }
  return cmrFont(settings.font).stack;
}

// @font-face rules for a bundled font (variable weight 400–700).
function cmrFontFaceCSS(id) {
  const f = cmrFont(id);
  if (!f.file) return '';
  const family = f.stack.match(/^"([^"]+)"/)[1];
  return ['normal', 'italic'].map((style) => `@font-face{font-family:"${family}";font-style:${style};font-weight:400 700;font-display:swap;src:url("${chrome.runtime.getURL(`fonts/${f.file}-${style}.woff2`)}") format("woff2");}`).join('\n');
}

// The theme actually shown, after "auto" is resolved.
function cmrEffectiveTheme(settings) {
  if (!settings.autoTheme) return settings.theme;
  const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  return dark ? settings.autoDark : settings.autoLight;
}
