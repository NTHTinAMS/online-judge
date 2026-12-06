// Syntax colouring shared by the server (submission page, via src/highlight.js) and the browser editor overlay.
// No imports: it runs unchanged in both. Returns escaped HTML, one <span class="l"> per line.
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const words = (s) => new Set(s.split(' '));
const LANG = {
  cpp: {
    re: /(?<cm>\/\/.*|\/\*[\s\S]*?(?:\*\/|$))|(?<str>"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|(?<=#\s*include\s*)<[^>\n]*>)|(?<pp>#\s*\w+)|(?<num>\b\d[\w.]*)|(?<id>[A-Za-z_]\w*)/g,
    kw: words('alignas auto break case catch class const constexpr continue default delete do else enum explicit extern false for friend goto if inline namespace new noexcept nullptr operator private protected public return sizeof static struct switch template this throw true try typedef typename union using virtual while'),
    ty: words('int long short char bool float double void unsigned signed size_t string vector map set pair'),
  },
  py: {
    re: /(?<cm>#.*)|(?<str>"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|(?<num>\b\d[\w.]*)|(?<id>[A-Za-z_]\w*)/g,
    kw: words('and as assert async await break class continue def del elif else except finally for from global if import in is lambda None nonlocal not or pass raise return True False try while with yield'),
    ty: words('int str float bool list dict set tuple bytes object'),
  },
};

export function highlightHtml(source, lang) {
  const L = lang === 'py3' ? LANG.py : LANG.cpp;
  const toks = []; // [class|'', text]
  let last = 0;
  for (const m of source.matchAll(L.re)) {
    if (m.index > last) toks.push(['', source.slice(last, m.index)]);
    const g = m.groups;
    const cls = g.cm != null ? 'cm' : g.str != null ? 'str' : g.num != null ? 'num' : g.pp != null ? 'kw' : L.kw.has(m[0]) ? 'kw' : L.ty.has(m[0]) ? 'ty' : '';
    toks.push([cls, m[0]]);
    last = m.index + m[0].length;
  }
  toks.push(['', source.slice(last)]);
  const lines = [''];
  for (const [cls, text] of toks)
    text.split('\n').forEach((part, i) => {
      if (i) lines.push('');
      if (part) lines[lines.length - 1] += cls ? `<span class="${cls}">${esc(part)}</span>` : esc(part);
    });
  return lines.map((l) => `<span class="l">${l}</span>`).join('');
}
