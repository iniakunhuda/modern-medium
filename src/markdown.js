// Article → Markdown, used by the popup's Copy / Download buttons.
// eslint-disable-next-line no-unused-vars
const CMR_MD = (() => {
  'use strict';

  const BLOCKS = 'h1, h2, h3, h4, h5, h6, p, pre, blockquote, figure, ul, ol, hr, [role="separator"]';

  const abs = (href) => {
    try { return new URL(href, location.href).href; } catch (_) { return href; }
  };

  // Medium links often carry tracking: drop "source=" parameters.
  const cleanUrl = (href) => {
    try {
      const u = new URL(href, location.href);
      u.searchParams.delete('source');
      return u.href;
    } catch (_) { return href; }
  };

  const escapeText = (s) => s.replace(/([\\`*_[\]])/g, '\\$1');

  function inline(node) {
    let out = '';
    for (const n of node.childNodes) {
      if (n.nodeType === Node.TEXT_NODE) { out += escapeText(n.textContent); continue; }
      if (n.nodeType !== Node.ELEMENT_NODE) continue;
      const tag = n.tagName;
      if (tag === 'BR') { out += '  \n'; continue; }
      if (tag === 'BUTTON' || tag === 'svg' || tag === 'SVG') continue;
      const inner = inline(n);
      if (!inner.trim()) { out += inner; continue; }
      if (tag === 'STRONG' || tag === 'B') out += wrap(inner, '**');
      else if (tag === 'EM' || tag === 'I') out += wrap(inner, '*');
      else if (tag === 'CODE') out += '`' + n.textContent.replace(/`/g, '\\`') + '`';
      else if (tag === 'A' && n.getAttribute('href')) out += `[${inner}](${cleanUrl(n.getAttribute('href'))})`;
      else out += inner;
    }
    return out;
  }

  // Keep surrounding spaces outside the markers: "** bold**" is not bold.
  function wrap(text, mark) {
    const m = text.match(/^(\s*)([\s\S]*?)(\s*)$/);
    return `${m[1]}${mark}${m[2]}${mark}${m[3]}`;
  }

  function codeText(pre) {
    let out = '';
    const walk = (node) => {
      for (const n of node.childNodes) {
        if (n.nodeType === Node.TEXT_NODE) out += n.textContent;
        else if (n.tagName === 'BR') out += '\n';
        else if (n.nodeType === Node.ELEMENT_NODE) walk(n);
      }
    };
    walk(pre);
    return out.replace(/\n+$/, '');
  }

  function imageUrl(fig) {
    const img = fig.querySelector('img');
    // Pick the largest candidate from any srcset.
    const sets = [...fig.querySelectorAll('source[srcset], img[srcset]')].map((e) => e.getAttribute('srcset'));
    let best = null;
    let bestW = 0;
    for (const set of sets) {
      for (const part of set.split(',')) {
        const [url, w] = part.trim().split(/\s+/);
        const width = parseInt(w, 10) || 1;
        if (url && width >= bestW) { best = url; bestW = width; }
      }
    }
    if (best) return abs(best);
    if (img && (img.currentSrc || img.src)) return abs(img.currentSrc || img.src);
    return null;
  }

  function block(el, opts, ctx) {
    const tag = el.tagName;
    if (/^H[1-6]$/.test(tag)) {
      // Inside the body Medium uses h1 for big and h2 for small section titles.
      const level = Math.min(6, Number(tag[1]) + 1);
      return `${'#'.repeat(level)} ${inline(el).trim()}`;
    }
    if (tag === 'P') return inline(el).trim();
    if (tag === 'PRE') {
      const langEl = el.querySelector('[data-code-block-lang]');
      const lang = langEl ? langEl.getAttribute('data-code-block-lang') : '';
      const code = codeText(el);
      const fence = code.includes('```') ? '~~~' : '```';
      return `${fence}${lang}\n${code}\n${fence}`;
    }
    if (tag === 'BLOCKQUOTE') return inline(el).trim().split('\n').map((l) => `> ${l}`).join('\n');
    if (tag === 'UL' || tag === 'OL') {
      return [...el.children].filter((li) => li.tagName === 'LI')
        .map((li, i) => `${tag === 'OL' ? `${i + 1}.` : '-'} ${inline(li).trim()}`).join('\n');
    }
    if (tag === 'HR' || el.getAttribute('role') === 'separator') return '---';
    if (tag === 'FIGURE') {
      const caption = el.querySelector('figcaption');
      const capText = caption ? inline(caption).trim() : '';
      const iframe = el.querySelector('iframe');
      if (iframe) {
        const title = iframe.getAttribute('title') || 'Embedded content';
        return `[${title}](${abs(iframe.getAttribute('src') || '')})${capText ? `\n*${capText}*` : ''}`;
      }
      if (!opts.mdImages) return capText ? `*${capText}*` : '';
      const url = imageUrl(el);
      if (!url) return '';
      const alt = (el.querySelector('img') || {}).alt || caption?.textContent.trim() || '';
      ctx.images++;
      return `![${escapeText(alt)}](${url})${capText ? `\n*${capText}*` : ''}`;
    }
    return '';
  }

  function meta(name) {
    const m = document.querySelector(`meta[property="${name}"], meta[name="${name}"]`);
    return m ? m.getAttribute('content') : '';
  }

  function yaml(v) {
    return `"${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  }

  function convert(article, opts) {
    const titleEl = article.querySelector('[data-testid="storyTitle"]') || article.querySelector('h1');
    const title = titleEl ? titleEl.textContent.trim() : document.title;
    const subtitleEl = article.querySelector('.pw-subtitle-paragraph');
    const authorEl = article.querySelector('[data-testid="authorName"]');
    const author = (authorEl && authorEl.textContent.trim()) || meta('author');
    const published = meta('article:published_time');
    const url = cleanUrl(meta('og:url') || location.href);

    // Top-level blocks only (skip blocks nested in another block).
    const all = [...article.querySelectorAll(BLOCKS)];
    const blocks = all.filter((el) => !all.some((o) => o !== el && o.contains(el)));

    // Skip the byline area: start at the first real body block after the title.
    const isBody = (el) => el.matches('[data-selectable-paragraph], [data-cmr-p], pre, figure, blockquote, ul, ol') ||
      !!el.querySelector('[data-selectable-paragraph], [data-cmr-p]');
    let start = blocks.findIndex((el) => el !== titleEl && !el.contains(titleEl) && el !== subtitleEl && isBody(el));
    if (start < 0) start = 0;

    const ctx = { images: 0 };
    const parts = [];
    for (const el of blocks.slice(start)) {
      if (el === titleEl || el === subtitleEl) continue;
      const md = block(el, opts, ctx);
      if (md) parts.push(md);
    }

    const head = [];
    if (opts.mdFrontMatter) {
      head.push('---', `title: ${yaml(title)}`);
      if (author) head.push(`author: ${yaml(author)}`);
      if (published) head.push(`date: ${yaml(published.slice(0, 10))}`);
      head.push(`url: ${yaml(url)}`, '---', '');
    }
    head.push(`# ${title}`);
    if (subtitleEl) head.push('', `*${inline(subtitleEl).trim()}*`);

    const markdown = `${head.join('\n')}\n\n${parts.join('\n\n')}\n`;
    const filename = (title.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 80) || 'medium-article') + '.md';
    const words = parts.join(' ').split(/\s+/).filter(Boolean).length;
    return { markdown, filename, title, words, images: ctx.images };
  }

  return { convert };
})();
