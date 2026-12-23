/* global CMR_DEFAULTS, CMR_THEMES, CMR_FONTS, cmrFontStack, cmrFontFaceCSS, cmrEffectiveTheme */
(async () => {
  const store = chrome.storage.local;
  let S = { ...CMR_DEFAULTS, ...(await store.get(CMR_DEFAULTS)) };

  const $ = (id) => document.getElementById(id);
  const $$ = (sel) => document.querySelectorAll(sel);
  const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

  // Bundled fonts, so the cards and the preview show the real faces.
  const faces = document.createElement('style');
  faces.textContent = CMR_FONTS.map((f) => cmrFontFaceCSS(f.id)).join('\n');
  document.head.appendChild(faces);

  // ---------------------------------------------------------------- build
  for (const group of $$('.themes')) {
    for (const t of CMR_THEMES) {
      const b = document.createElement('button');
      b.dataset.theme = t.id;
      b.setAttribute('role', 'radio');
      b.innerHTML = '<i></i>';
      b.append(t.name);
      b.addEventListener('click', () => set({ [group.dataset.target]: t.id }));
      group.appendChild(b);
    }
  }

  for (const f of CMR_FONTS) {
    const b = document.createElement('button');
    b.className = 'font-card';
    b.dataset.font = f.id;
    b.setAttribute('role', 'radio');
    const sample = document.createElement('span');
    sample.className = 'font-sample';
    sample.textContent = f.id === 'custom' ? '+' : 'Aa';
    if (f.stack) sample.style.fontFamily = f.stack;
    const name = document.createElement('span');
    name.className = 'font-name';
    name.textContent = f.name;
    const kind = document.createElement('span');
    kind.className = 'font-kind';
    kind.textContent = { original: "Medium's own", serif: 'Serif', sans: 'Sans', custom: 'Your font' }[f.kind];
    b.append(sample, name, kind);
    b.addEventListener('click', () => {
      set({ font: f.id });
      if (f.id === 'custom') $('customFont').focus();
    });
    $('fonts').appendChild(b);
  }

  // --------------------------------------------------------------- render
  function render() {
    const theme = cmrEffectiveTheme(S);
    document.body.dataset.theme = theme;
    document.body.classList.toggle('off', !S.enabled);
    $('enabledLabel').textContent = S.enabled ? 'On' : 'Off';

    for (const input of $$('input[data-key]')) {
      const v = S[input.dataset.key];
      if (input.type === 'checkbox') input.checked = !!v;
      else input.value = v;
    }
    for (const out of $$('output[data-for]')) {
      const v = S[out.dataset.for];
      out.textContent = (out.dataset.for === 'lineHeight' ? Number(v).toFixed(2) : v) + (out.dataset.unit || '');
    }

    for (const b of $$('[data-mode]')) b.setAttribute('aria-checked', String((b.dataset.mode === 'auto') === S.autoTheme));
    $('fixedThemes').hidden = S.autoTheme;
    $('autoThemes').hidden = !S.autoTheme;
    $('systemNow').textContent = `Your system is in ${darkQuery.matches ? 'dark' : 'light'} mode right now, so Medium uses ${CMR_THEMES.find((t) => t.id === theme).name}.`;
    for (const group of $$('.themes')) {
      for (const b of group.children) b.setAttribute('aria-checked', String(b.dataset.theme === S[group.dataset.target]));
    }

    for (const b of $$('[data-font]')) b.setAttribute('aria-checked', String(b.dataset.font === S.font));
    $('customFontRow').hidden = S.font !== 'custom';
    if (document.activeElement !== $('customFont')) $('customFont').value = S.customFont;
    const customCard = document.querySelector('[data-font="custom"] .font-sample');
    customCard.style.fontFamily = S.customFont ? cmrFontStack({ font: 'custom', customFont: S.customFont }) : '';
    customCard.textContent = S.customFont ? 'Aa' : '+';

    const p = $('preview');
    p.style.setProperty('--pv-font', cmrFontStack(S) || 'Charter, Georgia, serif');
    p.style.setProperty('--pv-fs', `${S.fontSize}px`);
    p.style.setProperty('--pv-lh', String(S.lineHeight));
    p.classList.toggle('justify', S.justify);
  }

  let savedTimer = 0;
  function set(patch) {
    Object.assign(S, patch);
    render();
    store.set(patch);
    $('saved').textContent = 'Saved';
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => { $('saved').textContent = ''; }, 1200);
  }

  // --------------------------------------------------------------- events
  for (const input of $$('input[data-key]')) {
    input.addEventListener('input', () => {
      set({ [input.dataset.key]: input.type === 'checkbox' ? input.checked : Number(input.value) });
    });
  }
  for (const b of $$('[data-mode]')) {
    b.addEventListener('click', () => set({ autoTheme: b.dataset.mode === 'auto' }));
  }
  $('customFont').addEventListener('input', (e) => set({ customFont: e.target.value.slice(0, 80) }));
  $('reset').addEventListener('click', () => {
    if (confirm('Reset every setting to its default?')) set({ ...CMR_DEFAULTS });
  });
  $('editShortcut').addEventListener('click', () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }));

  chrome.commands.getAll((cmds) => {
    const c = cmds.find((x) => x.name === 'toggle-clean');
    $('shortcutText').textContent = c && c.shortcut ? c.shortcut : 'Not set';
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    for (const [k, { newValue }] of Object.entries(changes)) S[k] = newValue ?? CMR_DEFAULTS[k];
    render();
  });
  darkQuery.addEventListener('change', render);

  render();
  requestAnimationFrame(() => document.body.classList.add('ready'));
})();
