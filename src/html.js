class SafeHtml {
  constructor(s) { this.s = s; }
  toString() { return this.s; }
}
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const raw = (s) => new SafeHtml(String(s));
const part = (v) => (v == null || v === false) ? '' : Array.isArray(v) ? v.map(part).join('') : v instanceof SafeHtml ? v.s : esc(v);
export const html = (strings, ...vals) => new SafeHtml(strings.reduce((out, s, i) => out + s + (i < vals.length ? part(vals[i]) : ''), ''));
