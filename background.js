// Keyboard shortcut (Alt+Shift+M by default): toggle Modern Medium.
chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-clean') return;
  const { enabled = true } = await chrome.storage.local.get('enabled');
  await chrome.storage.local.set({ enabled: !enabled });
});

// ------------------------------------------------------------ custom domains
// Publications on their own domain (medium.engineering, …) are enabled one
// site at a time from the popup, which asks Chrome for access to that site
// only. Every granted site gets the same content script as medium.com.
const SCRIPT_ID = 'cmr-custom-domains';
const CONTENT = {
  js: ['src/defaults.js', 'src/markdown.js', 'src/content.js'],
  css: ['src/content.css'],
  runAt: 'document_start'
};
const isMediumCom = (pattern) => /^https:\/\/(\*\.)?medium\.com\//.test(pattern);

// Site patterns the user granted, as "https://host/*". Broad grants (for
// example "on all sites" in chrome://extensions) are left out on purpose:
// the script must not run on every website.
async function customOrigins() {
  const { origins = [] } = await chrome.permissions.getAll();
  return origins.filter((o) => /^https:\/\/[^*/]+\/\*$/.test(o) && !isMediumCom(o));
}

async function syncContentScripts() {
  const matches = await customOrigins();
  const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [SCRIPT_ID] });
  if (!matches.length) {
    if (existing.length) await chrome.scripting.unregisterContentScripts({ ids: [SCRIPT_ID] });
    return;
  }
  const script = { id: SCRIPT_ID, matches, ...CONTENT };
  if (existing.length) await chrome.scripting.updateContentScripts([script]);
  else await chrome.scripting.registerContentScripts([script]);
}

chrome.runtime.onInstalled.addListener(() => { syncContentScripts(); });
chrome.runtime.onStartup.addListener(() => { syncContentScripts(); });
chrome.permissions.onRemoved.addListener(() => { syncContentScripts(); });

// A site was just enabled: register it, then apply to its tabs that are
// already open so the reader does not have to reload.
chrome.permissions.onAdded.addListener(async ({ origins = [] }) => {
  await syncContentScripts();
  const granted = new Set(await customOrigins());
  const added = origins.filter((o) => granted.has(o));
  if (!added.length) return;
  for (const tab of await chrome.tabs.query({ url: added })) {
    const target = { tabId: tab.id };
    try {
      await chrome.scripting.insertCSS({ target, files: CONTENT.css });
      await chrome.scripting.executeScript({ target, files: CONTENT.js });
    } catch (_) { /* tab closed or not scriptable */ }
  }
});

// ------------------------------------------------------------------- fonts
// On medium.com the bundled fonts load through web_accessible_resources.
// That list cannot name sites granted later, so on custom domains the
// content script asks here and builds a FontFace from the bytes instead.
async function fontAsBase64(file, style) {
  const res = await fetch(chrome.runtime.getURL(`fonts/${file}-${style}.woff2`));
  const bytes = new Uint8Array(await res.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg && msg.type === 'cmr-font' && /^[a-z0-9-]+$/.test(msg.file)) {
    Promise.all(['normal', 'italic'].map(async (style) => ({ style, data: await fontAsBase64(msg.file, style) })))
      .then((faces) => reply({ faces }), (e) => reply({ error: String(e) }));
    return true; // reply is async
  }
  return false;
});
