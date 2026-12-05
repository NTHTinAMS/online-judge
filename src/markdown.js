import katex from '../public/vendor/katex/katex.mjs';
import { esc, raw } from './html.js';

const URL_OK = /^(\/files\/\S*|https?:\/\/\S+)$/;

export function renderMarkdown(src) {
  const stash = [];
  const hold = (h) => `\0${stash.push(h) - 1}\0`;
  const tex = (t, displayMode) => hold(katex.renderToString(t, { throwOnError: false, displayMode }));
  // Code and math come out first so `*` and `_` inside them are never formatted.
  const s = String(src).replaceAll('\0', '')
    .replace(/`([^`\n]+)`/g, (_, c) => hold(`<code>${esc(c)}</code>`))
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, t) => tex(t, true))
    .replace(/\$([^$\n]+?)\$/g, (_, t) => tex(t, false));
  const inline = (t) => esc(t)
    .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, url) => URL_OK.test(url) ? `<img alt="${alt}" src="${url}">` : m)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>');
  const out = s.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean).map((b) => {
    const ls = b.split('\n');
    for (const [re, tag] of [[/^\s*[-*] +/, 'ul'], [/^\s*\d+\. +/, 'ol']])
      if (ls.every((l) => re.test(l))) return `<${tag}>${ls.map((l) => `<li>${inline(l.replace(re, ''))}</li>`).join('')}</${tag}>`;
    return `<p>${inline(ls.join(' '))}</p>`;
  }).join('');
  return raw(out.replace(/\0(\d+)\0/g, (_, i) => stash[i]));
}
