/* global CMR_DEFAULTS, CMR_MD, cmrEffectiveTheme, cmrFont, cmrFontStack, cmrFontFaceCSS */
// Modern Medium: content script.
//
// Medium's class names are hashed and change often, so this script finds
// things by layout instead: the story <article> (or the feed of story cards
// on home/list pages), the columns sitting to its left/right, fixed bars at the top/bottom of the screen, and colors by their
// computed values. It only adds data-cmr-* attributes; content.css does the rest.
(() => {
  'use strict';

  // background.js may inject into a tab that already has the script.
  if (window.__cmrLoaded) return;
  window.__cmrLoaded = true;

  const CACHE_KEY = 'cmr-settings';
  const root = document.documentElement;
  let S = { ...CMR_DEFAULTS };
  const FLAGS = {
    hideSidebar: 'data-cmr-hide-sidebar',
    hideLeftNav: 'data-cmr-hide-leftnav',
    autoHideHeader: 'data-cmr-autohide',
    hideBottomBar: 'data-cmr-hide-bottombar',
    cleanFeed: 'data-cmr-clean-feed',
    hideRecommendations: 'data-cmr-hide-recs',
    hideSignInPrompts: 'data-cmr-hide-signin',
    progressBar: 'data-cmr-progress',
    justify: 'data-cmr-justify'
  };

  // Bundled fonts are only fetched when chosen.
  const loadedFonts = new Set();
  const onMediumCom = /(^|\.)medium\.com$/.test(location.hostname);
  function loadFont(id) {
    const f = cmrFont(id);
    if (loadedFonts.has(id) || !f.file) return;
    loadedFonts.add(id);
    if (onMediumCom) {
      const style = document.createElement('style');
      style.dataset.cmrFont = id;
      style.textContent = cmrFontFaceCSS(id);
      (document.head || root).appendChild(style);
      return;
    }
    // Custom domain: the font files are not web-accessible there, so the
    // background page sends their bytes (see background.js).
    const family = f.stack.match(/^"([^"]+)"/)[1];
    chrome.runtime.sendMessage({ type: 'cmr-font', file: f.file }, (res) => {
      if (chrome.runtime.lastError || !res || !res.faces) { loadedFonts.delete(id); return; }
      for (const { style, data } of res.faces) {
        const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
        const face = new FontFace(family, bytes.buffer, { style, weight: '400 700', display: 'swap' });
        document.fonts.add(face);
      }
    });
  }

  // Synchronous cache so the theme applies before first paint (no white flash).
  try {
    Object.assign(S, JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'));
  } catch (_) { /* ignore */ }
  applyRootState();

  function saveCache() {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(S)); } catch (_) { /* ignore */ }
  }

  // ---------------------------------------------------------------- root state

  function applyRootState() {
    if (!S.enabled) {
      root.removeAttribute('data-cmr');
      return;
    }
    root.setAttribute('data-cmr', '');
    root.setAttribute('data-cmr-theme', cmrEffectiveTheme(S));
    const stack = cmrFontStack(S);
    root.toggleAttribute('data-cmr-font', !!stack);
    if (stack) root.style.setProperty('--cmr-font', stack);
    loadFont(S.font);
    for (const [key, attr] of Object.entries(FLAGS)) root.toggleAttribute(attr, !!S[key]);
    root.style.setProperty('--cmr-fs', `${S.fontSize}px`);
    root.style.setProperty('--cmr-lh', String(S.lineHeight));
    root.style.setProperty('--cmr-width', `${S.width}px`);
  }

  // Auto theme: re-apply when the system switches light/dark.
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    applyRootState();
    schedule();
  });

  // ------------------------------------------------------------------ helpers
  function parseRGB(str) {
    const m = str && str.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  const lightness = (c) => (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255;
  const chroma = (c) => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);

  function isVisible(el) {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  // ---------------------------------------------------------- find the story
  function findArticle() {
    let best = null;
    let bestScore = 0;
    for (const art of document.querySelectorAll('article')) {
      // Feed cards are <article>s too; a story page has an h1 and real paragraphs.
      if (!art.querySelector('h1')) continue;
      const score = art.querySelectorAll('p').length;
      if (score >= 3 && score > bestScore) { best = art; bestScore = score; }
    }
    return best;
  }

  // Home, tag, profile and list pages: the column holding many story cards.
  function findFeed() {
    const cards = [...document.querySelectorAll('article, [data-testid="post-preview"]')]
      .filter((c) => !c.parentElement.closest('article, [data-testid="post-preview"]') && isVisible(c));
    if (cards.length < 3) return null;
    const sample = cards.slice(0, 5);
    let feed = sample[0].parentElement;
    while (feed && feed !== document.body && !sample.every((c) => feed.contains(c))) feed = feed.parentElement;
    if (!feed || feed === document.body) return null;
    // The feed is a column, not the whole page.
    return feed.getBoundingClientRect().width < window.innerWidth * 0.8 ? feed : null;
  }

  // ------------------------------------------------------------- layout pass
  const LAYOUT_ATTRS = ['data-cmr-side', 'data-cmr-row', 'data-cmr-center', 'data-cmr-feedmain'];

  function clearLayoutMarks() {
    for (const attr of LAYOUT_ATTRS) {
      for (const el of document.querySelectorAll(`[${attr}]`)) el.removeAttribute(attr);
    }
  }

  // mode 'article': stretch the chain up to the row; the inner text column
  // keeps the width. mode 'feed': keep the feed's own width, only center it.
  function markColumns(article, mode) {
    // Everything below runs in one task, so the page never paints with the
    // marks cleared; we just measure the original layout.
    clearLayoutMarks();
    const a = article.getBoundingClientRect();
    const vw = window.innerWidth;
    let el = article;
    while (el.parentElement && el.parentElement !== document.documentElement) {
      const parent = el.parentElement;
      let found = false;
      for (const sib of parent.children) {
        if (sib === el || sib.id === 'cmr-progress') continue;
        if (!isVisible(sib)) continue;
        const r = sib.getBoundingClientRect();
        const overlapsVertically = r.bottom > a.top && r.top < a.bottom;
        if (!overlapsVertically) continue;
        if (r.left >= a.right - 4 && r.width < vw * 0.5) {
          sib.setAttribute('data-cmr-side', 'right');
          found = true;
        } else if (r.right <= a.left + 4 && r.width < vw * 0.4) {
          sib.setAttribute('data-cmr-side', 'left');
          found = true;
        }
      }
      if (found) {
        parent.setAttribute('data-cmr-row', '');
        if (mode === 'feed') el.setAttribute('data-cmr-feedmain', '');
        else for (let c = article; c !== parent; c = c.parentElement) c.setAttribute('data-cmr-center', '');
      }
      el = parent;
    }
  }

  function markReadingColumn(article) {
    // Medium caps the text column with max-width (680px). Mark those boxes so
    // the width slider can override them. Wider boxes are outset images; skip.
    for (const el of article.querySelectorAll('div, section, figure, header')) {
      if (el.hasAttribute('data-cmr-col')) continue;
      const mw = parseFloat(getComputedStyle(el).maxWidth);
      if (mw >= 500 && mw <= 800) el.setAttribute('data-cmr-col', '');
    }
    for (const el of article.querySelectorAll('p, li, blockquote')) {
      if (el.hasAttribute('data-cmr-p') || el.closest('pre, figcaption')) continue;
      if (parseFloat(getComputedStyle(el).fontSize) >= 17) el.setAttribute('data-cmr-p', '');
    }
  }

  function markRecommendations(article) {
    const RECS = /^(more from|recommended from|recommended for you)/i;
    for (const h of document.querySelectorAll('h2, h3')) {
      if (!RECS.test(h.textContent.trim()) || article.contains(h)) continue;
      let box = h;
      while (box.parentElement && box.parentElement !== document.body) {
        const p = box.parentElement;
        if (p.contains(article)) break;
        const otherHeading = [...p.querySelectorAll('h2, h3')].some((x) => !RECS.test(x.textContent.trim()));
        if (otherHeading) break;
        box = p;
      }
      box.setAttribute('data-cmr-recs', '');
    }
  }

  function findBar(y, edge) {
    // Climb from the element at (center, y) to a full-width fixed/sticky bar.
    const hit = document.elementFromPoint(window.innerWidth / 2, y);
    for (let el = hit; el && el !== document.body; el = el.parentElement) {
      const cs = getComputedStyle(el);
      if (cs.position !== 'fixed' && cs.position !== 'sticky') continue;
      const r = el.getBoundingClientRect();
      if (r.width < window.innerWidth * 0.8 || r.height > 160) continue;
      if (edge === 'top' && r.top <= 1) return el;
      if (edge === 'bottom' && r.bottom >= window.innerHeight - 1) return el;
    }
    return null;
  }

  function markBars() {
    if (!document.querySelector('[data-cmr-topbar]')) {
      const top = findBar(2, 'top');
      if (top) top.setAttribute('data-cmr-topbar', '');
    }
    if (!document.querySelector('[data-cmr-bottombar]')) {
      const bottom = findBar(window.innerHeight - 2, 'bottom');
      if (bottom && !bottom.hasAttribute('data-cmr-topbar')) bottom.setAttribute('data-cmr-bottombar', '');
    }
  }

  function markSignInPrompts() {
    const sel = '#credentials-picker-container, iframe[src*="accounts.google.com/gsi"]';
    for (const el of document.querySelectorAll(sel)) el.setAttribute('data-cmr-signin', '');
  }

  // --------------------------------------------------------- color scanning
  // Themes recolor whatever Medium paints white / light grey / dark text,
  // found by computed color, so they keep working when Medium's CSS changes.
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'IMG', 'VIDEO', 'IFRAME', 'CANVAS', 'PICTURE', 'SOURCE']);
  // Inside an <svg>, only these are painted; the rest (g, defs, symbol…) are skipped.
  const SVG_SHAPES = new Set(['path', 'circle', 'rect', 'ellipse', 'line', 'polyline', 'polygon', 'use', 'text']);
  const pendingScan = new Set();
  const scanned = new WeakSet();

  // '1' for dark grey/black, '2' for mid grey, '' for anything else
  // (light, colored or transparent). Used for text, SVG fill and stroke.
  function darkLevel(str) {
    const c = parseRGB(str);
    if (!c || c.a === 0 || chroma(c) >= 40) return '';
    const l = lightness(c);
    return l < 0.3 ? '1' : l < 0.7 ? '2' : '';
  }

  // Whether the nearest opaque background above `el` is one the themes leave
  // as it is: a colored one, such as Medium's yellow promo banner. Whatever
  // sits on it keeps Medium's own colors, or light text would land on yellow.
  // Cached per ancestor: the value describes that ancestor's descendants.
  const keptContext = new WeakMap();
  function onKeptBackground(el) {
    const chain = [];
    let keep = false;
    for (let p = el.parentElement; p; p = p.parentElement) {
      if (keptContext.has(p)) { keep = keptContext.get(p); break; }
      chain.push(p);
      // Already recolored by a theme (sepia is a little colored itself).
      if (p === document.body || p === root || p.hasAttribute('data-cmr-bg')) break;
      const bg = parseRGB(getComputedStyle(p).backgroundColor);
      if (bg && bg.a > 0.5) { keep = chroma(bg) >= 24; break; }
    }
    for (const p of chain) keptContext.set(p, keep);
    return keep;
  }

  // Read phase only: returns the marks for one element, touches nothing.
  // (Reading and writing alternately would force a style recalc per element.)
  function classifyColors(el) {
    const marks = {};
    if (el.closest('pre') && el.tagName !== 'PRE') return marks; // keep code highlighting
    if (onKeptBackground(el)) return marks;
    const cs = getComputedStyle(el);

    // SVG shapes paint with fill/stroke, often a fixed dark grey (the Medium
    // logo is fill="#242424"), which `color` does not reach.
    if (el instanceof SVGElement && el.tagName !== 'svg') {
      if (!SVG_SHAPES.has(el.tagName)) return marks;
      const fill = darkLevel(cs.fill);
      const stroke = darkLevel(cs.stroke);
      if (fill) marks['data-cmr-fill'] = fill;
      if (stroke) marks['data-cmr-stroke'] = stroke;
      return marks;
    }

    const bg = parseRGB(cs.backgroundColor);
    if (bg && bg.a > 0.5) {
      if (chroma(bg) >= 24) return marks; // a colored element: leave it and its text alone
      const l = lightness(bg);
      if (l > 0.94) marks['data-cmr-bg'] = '1';
      else if (l > 0.82) marks['data-cmr-bg'] = '2';
      else if (l < 0.2) {
        // A small black control (Write, Sign up, Follow) would vanish
        // against a dark theme's background; dark themes lift it.
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.width <= 360 && r.height <= 64) marks['data-cmr-solid'] = '';
      }
    }
    const fg = darkLevel(cs.color);
    if (fg) marks['data-cmr-fg'] = fg;
    for (const side of ['Top', 'Bottom', 'Left', 'Right']) {
      if (parseFloat(cs[`border${side}Width`]) > 0) {
        const bc = parseRGB(cs[`border${side}Color`]);
        if (bc && lightness(bc) > 0.8) { marks['data-cmr-bd'] = ''; break; }
      }
    }
    return marks;
  }

  function scanColors() {
    const elements = [];
    for (const node of pendingScan) {
      if (!node.isConnected) continue;
      for (const el of [node, ...node.querySelectorAll('*')]) {
        if (scanned.has(el) || SKIP.has(el.tagName)) continue;
        scanned.add(el);
        elements.push(el);
      }
    }
    pendingScan.clear();
    const results = elements.map(classifyColors); // all reads
    elements.forEach((el, i) => { // then all writes
      for (const [name, value] of Object.entries(results[i])) el.setAttribute(name, value);
    });
  }

  // ------------------------------------------------------------ progress bar
  let progressEl = null;
  let currentArticle = null;

  function ensureProgressBar() {
    if (progressEl && progressEl.isConnected) return;
    progressEl = document.createElement('div');
    progressEl.id = 'cmr-progress';
    document.body.appendChild(progressEl);
  }

  function updateProgress() {
    if (!progressEl || !currentArticle) return;
    const r = currentArticle.getBoundingClientRect();
    const total = r.height - window.innerHeight;
    const done = total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 1;
    progressEl.style.transform = `scaleX(${done})`;
  }

  // ------------------------------------------------------- auto-hide header
  // Listen in the capture phase so scrolling inside an inner container
  // (not only the window) also counts.
  let lastY = 0;
  function onScroll(e) {
    const t = e.target;
    const y = t === document || t === document.documentElement || t === document.body ? window.scrollY : t.scrollTop;
    if (typeof y !== 'number' || (t !== document && t.clientHeight < window.innerHeight * 0.5)) return;
    if (Math.abs(y - lastY) > 6) {
      root.toggleAttribute('data-cmr-scrolled-down', y > lastY && y > 120);
      lastY = y;
    }
    updateProgress();
  }
  document.addEventListener('scroll', onScroll, { capture: true, passive: true });

  // ------------------------------------------------------------- main pass
  let timer = 0;
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(run, 250);
  }

  function run() {
    if (!document.body) return;
    if (!S.enabled) {
      clearLayoutMarks();
      return;
    }
    currentArticle = findArticle();
    const feed = currentArticle ? null : findFeed();
    root.toggleAttribute('data-cmr-article', !!currentArticle);
    root.toggleAttribute('data-cmr-feed', !!feed);
    if (currentArticle) {
      markColumns(currentArticle, 'article');
      markReadingColumn(currentArticle);
      markRecommendations(currentArticle);
      ensureProgressBar();
      updateProgress();
    } else if (feed) {
      markColumns(feed, 'feed');
    } else {
      clearLayoutMarks();
    }
    markBars();
    markSignInPrompts();
    if (cmrEffectiveTheme(S) !== 'light' && !root.hasAttribute('data-cmr-scanned')) {
      root.setAttribute('data-cmr-scanned', '');
      pendingScan.add(document.body);
    }
    if (pendingScan.size) scanColors();
  }

  function start() {
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const n of m.addedNodes) {
          if (n.nodeType === 1 && n.id !== 'cmr-progress' && root.hasAttribute('data-cmr-scanned')) pendingScan.add(n);
        }
      }
      schedule();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', schedule);
    // Medium is a single-page app: catch client-side navigation too.
    window.addEventListener('popstate', schedule);
    run();
  }

  // Popup asks whether this tab is an article, and for its Markdown.
  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    const article = findArticle();
    if (msg.type === 'cmr-status') {
      reply({ isArticle: !!article });
    } else if (msg.type === 'cmr-markdown') {
      if (!article) reply({ error: 'No article found on this page.' });
      else {
        try { reply(CMR_MD.convert(article, S)); } catch (e) { reply({ error: String(e && e.message || e) }); }
      }
    }
  });

  // Load real settings last, after every binding above exists.
  chrome.storage.local.get(CMR_DEFAULTS, (stored) => {
    S = { ...CMR_DEFAULTS, ...stored };
    saveCache();
    applyRootState();
    schedule();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    for (const [k, { newValue }] of Object.entries(changes)) {
      S[k] = newValue === undefined ? CMR_DEFAULTS[k] : newValue;
    }
    saveCache();
    applyRootState();
    schedule();
  });

  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start, { once: true });
})();
