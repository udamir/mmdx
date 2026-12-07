// Links in label text (core/text/rich.ts draws them, the editor's ops/format.ts writes them): `<a href="…">text</a>`
// in any label (the HTML Mermaid draws as a link) and `[text](url)` in a markdown string. Small and dependency-free,
// so a renderer decides whether to load the media kit (the lazy chunk that draws rich text) without loading it.

/** Whether a label writes a link: an `<a …>` tag, or `[text](url)` in a markdown string. */
export const hasLinkMarkup = (label: string, markdown = false): boolean => /<a[\s>]/i.test(label) || (markdown && label.includes(']('));

/** `<a …>` (its attributes up to the first `>`) and `</a>`. */
const A_OPEN = /^<a(?:\s[^<>]*)?>/i;
const A_CLOSE = /^<\/a\s*>/i;
/** An `<a>`'s target: `href="…"`, `href='…'` or `href=…`. */
const HREF = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+))/i;
/** How far an `<a …>` tag is looked for (its target is at most a link policy's 2048 characters). */
const A_MAX = 2200;

/** An anchor tag at `i`: its length and, for a start, its target (null: an `<a>` without one). */
export function anchorAt(s: string, i: number): { len: number; link: { link: string | null; end: boolean } } | null {
  if (s[i] !== '<' || (s[i + 1] !== 'a' && s[i + 1] !== 'A' && s[i + 1] !== '/')) return null;
  const head = s.slice(i, i + A_MAX);
  const close = A_CLOSE.exec(head);
  if (close) return { len: close[0].length, link: { link: null, end: true } };
  const open = A_OPEN.exec(head);
  if (!open) return null;
  const h = HREF.exec(open[0]);
  return { len: open[0].length, link: { link: h ? (h[1] ?? h[2] ?? h[3] ?? '').trim() : null, end: false } };
}

/** The `)` closing the target that starts at `from` (after `](`), parentheses inside it balanced; -1 for none within A_MAX. */
function targetEnd(s: string, from: number): number {
  let depth = 0;
  for (let j = from, n = Math.min(s.length, from + A_MAX); j < n; j++) {
    const c = s[j]!;
    if (c === '\\') j++;
    else if (c === '(') depth++;
    else if (c === ')' && depth-- === 0) return j;
  }
  return -1;
}

/**
 * The markdown links of a string, by the index of their `[`: where the text ends (`]`), where the link ends (after
 * its `)`) and its target (up to the first space: a title is dropped; parentheses in it balanced, as CommonMark's).
 * One pass from the end; a link's text holds no `[`.
 */
export function markdownLinks(s: string): Map<number, { textEnd: number; end: number; url: string }> {
  const out = new Map<number, { textEnd: number; end: number; url: string }>();
  if (!s.includes('](')) return out;
  /** The nearest `](…)` to the right: its `]`, and its `)`. */
  let close = -1, closeParen = -1;
  for (let i = s.length - 1; i >= 0; i--) {
    const c = s[i]!;
    if (c === ']') {
      closeParen = s[i + 1] === '(' ? targetEnd(s, i + 2) : -1;
      close = closeParen < 0 ? -1 : i;
    } else if (c === '[') {
      if (close < 0) continue;
      const url = s.slice(close + 2, closeParen).trim().split(/\s+/)[0] ?? '';
      if (url) out.set(i, { textEnd: close, end: closeParen + 1, url: url.replace(/^<(.*)>$/, '$1') });
      // a `[` before this one is no link through the same `]`
      close = -1;
    }
  }
  return out;
}

/** A link as written in a label: the whole of it (`start`..`end`), its text (`textStart`..`textEnd`) and its target. */
export interface LinkSpan {
  start: number;
  textStart: number;
  textEnd: number;
  end: number;
  /** The target as written ('' for an `<a>` without one). */
  href: string;
  /** `a`: an `<a>` tag, `md`: `[text](url)`. */
  form: 'a' | 'md';
}

/** The links of a label, in order (an `<a>` without its `</a>` runs to the end; links do not nest). */
export function linkSpans(s: string, markdown = true): LinkSpan[] {
  const out: LinkSpan[] = [];
  const md = markdown ? markdownLinks(s) : null;
  let open: LinkSpan | null = null;
  for (let i = 0; i < s.length; ) {
    if (!open && md?.has(i)) {
      const m = md.get(i)!;
      out.push({ start: i, textStart: i + 1, textEnd: m.textEnd, end: m.end, href: m.url, form: 'md' });
      i = m.end;
      continue;
    }
    const a = s[i] === '<' ? anchorAt(s, i) : null;
    if (!a) {
      i++;
      continue;
    }
    if (!a.link.end && !open) open = { start: i, textStart: i + a.len, textEnd: s.length, end: s.length, href: a.link.link ?? '', form: 'a' };
    else if (a.link.end && open) {
      open.textEnd = i;
      open.end = i + a.len;
      out.push(open);
      open = null;
    }
    i += a.len;
  }
  if (open) out.push(open);
  return out;
}
