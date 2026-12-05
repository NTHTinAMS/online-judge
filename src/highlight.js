import { raw } from './html.js';
import { highlightHtml } from '../public/js/highlight.js';

// One tokenizer for the submission page and the browser editor overlay.
export const highlight = (source, lang) => raw(highlightHtml(source, lang));
