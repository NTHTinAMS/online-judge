import katex from '../public/vendor/katex/katex.mjs';
import { esc, raw } from './html.js';

const URL_OK = /^(\/files\/\S*|https?:\/\/\S+)$/;

export function renderMarkdown(src) {
  const stash = [], blocks = new Set();
  const hold = (h) => `\0${stash.push(h) - 1}\0`;
  // a block element sits alone between blank lines and is never wrapped in <p>
  const block = (h) => { const k = hold(h); blocks.add(k); return `\n\n${k}\n\n`; };
  const tex = (t, displayMode) => hold(katex.renderToString(t, { throwOnError: false, displayMode }));
  // \0 is excluded from alt and URLs so a stashed math/code placeholder is never restored inside an attribute
  const inline = (t) => esc(t)
    .replace(/!\[([^\]\0]*)\]\(([^)\s\0]+)\)/g, (m, alt, url) => URL_OK.test(url) ? `<img alt="${alt}" src="${url}">` : m)
    .replace(/\[([^\]]+)\]\(([^)\s\0]+)\)/g,(m, text, url) => URL_OK.test(url) ? `<a href="${url}" rel="noopener">${text}</a>` : m)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>');
  // Fenced code, then inline code and math come out first so `*`, `_` and `$` inside them are never formatted.
  const s = String(src).replaceAll('\0', '').replace(/\r\n?/g, '\n')
    .replace(/^```[^\n]*\n([\s\S]*?)\n?^```[ \t]*$/gm, (_, c) => block(`<pre class="block">${esc(c)}</pre>`))
    .replace(/`([^`\n]+)`/g, (_, c) => hold(`<code>${esc(c)}</code>`))
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, t) => tex(t, true))
    .replace(/\$([^$\n]+?)\$/g, (_, t) => tex(t, false))
    // the page's <h1> is the problem title, so # and ## both become <h2>
    .replace(/^ {0,3}(#{1,4})[ \t]+(.+?)[ \t]*$/gm, (_, h, t) => { const n = Math.max(2, h.length); return block(`<h${n}>${inline(t)}</h${n}>`); })
    .replace(/^ {0,3}-{3,}[ \t]*$/gm, () => block('<hr>'));
  const out = s.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean).map((b) => {
    if (blocks.has(b)) return b;
    const ls = b.split('\n');
    for (const [re, tag] of [[/^\s*[-*] +/, 'ul'], [/^\s*\d+\. +/, 'ol']])
      if (ls.every((l) => re.test(l))) return `<${tag}>${ls.map((l) => `<li>${inline(l.replace(re, ''))}</li>`).join('')}</${tag}>`;
    return `<p>${ls.map(inline).join('<br>')}</p>`;
  }).join('');
  // headings can hold code or math, so placeholders may nest
  const put = (h) => h.replace(/\0(\d+)\0/g, (_, i) => put(stash[i]));
  return raw(put(out));
}
