/* global CMR_DEFAULTS, CMR_THEMES, cmrFont, cmrEffectiveTheme */
(async () => {
  const store = chrome.storage.local;
  let S = { ...CMR_DEFAULTS, ...(await store.get(CMR_DEFAULTS)) };

  const $ = (id) => document.getElementById(id);
  const $$ = (sel) => document.querySelectorAll(sel);
  const themeName = (id) => (CMR_THEMES.find((t) => t.id === id) || {}).name || id;

  function render() {
    const theme = cmrEffectiveTheme(S);
    document.body.dataset.theme = theme;
    document.body.classList.toggle('off', !S.enabled);
    for (const input of $$('input[data-key]')) {
      const v = S[input.dataset.key];
      if (input.type === 'checkbox') input.checked = !!v;
      else input.value = v;
    }
    for (const out of $$('output[data-for]')) {
      const v = S[out.dataset.for];
      out.textContent = (out.dataset.for === 'lineHeight' ? Number(v).toFixed(2) : v) + (out.dataset.unit || '');
    }
    for (const b of $$('[data-theme]')) b.setAttribute('aria-checked', String(b.dataset.theme === theme));
    for (const b of $$('[data-font]')) b.setAttribute('aria-checked', String(b.dataset.font === S.font));
    for (const b of $$('[role=radiogroup] button')) b.setAttribute('role', 'radio');

    $('autoNote').hidden = !S.autoTheme;
    $('autoNote').textContent = `Auto: follows the system (${themeName(S.autoLight)} / ${themeName(S.autoDark)}). Pick a theme to turn auto off.`;

    const custom = !['original', 'serif', 'sans'].includes(S.font);
    $('fontNote').hidden = !custom;
    const fontLabel = S.font === 'custom' ? (S.customFont || 'Custom') : cmrFont(S.font).name;
    $('fontNote').textContent = `Using ${fontLabel}, chosen in All settings.`;
  }

  function set(patch) {
    Object.assign(S, patch);
    render();
    store.set(patch);
  }

  for (const input of $$('input[data-key]')) {
    input.addEventListener('input', () => {
      const key = input.dataset.key;
      set({ [key]: input.type === 'checkbox' ? input.checked : Number(input.value) });
    });
  }
  for (const b of $$('[data-theme]')) b.addEventListener('click', () => set({ theme: b.dataset.theme, autoTheme: false }));
  for (const b of $$('[data-font]')) b.addEventListener('click', () => set({ font: b.dataset.font }));
  $('reset').addEventListener('click', () => set({ ...CMR_DEFAULTS }));
  $('openOptions').addEventListener('click', () => chrome.runtime.openOptionsPage());

  // Keep in sync with the settings page and the keyboard shortcut.
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    for (const [k, { newValue }] of Object.entries(changes)) S[k] = newValue ?? CMR_DEFAULTS[k];
    render();
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', render);

  render(); // before the tab round-trip below, so the popup never shows unset controls

  // ------------------------------------------------------- Markdown export
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const ask = (type) => chrome.tabs.sendMessage(tab.id, { type });

  try {
    const status = await ask('cmr-status');
    $('export').hidden = !(status && status.isArticle);
  } catch (_) {
    // Not a Medium tab (no content script there): keep the export bar hidden.
  }

  async function getMarkdown() {
    $('exportStatus').textContent = '';
    for (const b of $$('.chip')) b.disabled = true;
    try {
      const res = await ask('cmr-markdown');
      if (!res || res.error) throw new Error(res ? res.error : 'No response from the page.');
      return res;
    } catch (e) {
      $('exportStatus').textContent = `Export failed: ${e.message}`;
      return null;
    } finally {
      for (const b of $$('.chip')) b.disabled = false;
    }
  }

  const summary = (r) => `${r.words.toLocaleString()} words${r.images ? `, ${r.images} images` : ''}`;

  $('copyMd').addEventListener('click', async () => {
    const r = await getMarkdown();
    if (!r) return;
    await navigator.clipboard.writeText(r.markdown);
    $('exportStatus').textContent = `Copied (${summary(r)}).`;
  });

  $('downloadMd').addEventListener('click', async () => {
    const r = await getMarkdown();
    if (!r) return;
    const url = URL.createObjectURL(new Blob([r.markdown], { type: 'text/markdown' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: r.filename });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    $('exportStatus').textContent = `Saved ${r.filename} (${summary(r)}).`;
  });

  render();
  requestAnimationFrame(() => document.body.classList.add('ready'));
})();
