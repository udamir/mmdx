// A text fitted to a width and a number of lines (a sequence message's label): word wrap, explicit breaks, long words
// broken between characters, the rest cut with "…". Apart from wrap.ts so only the renderers that use it carry it.
import type { FontSpec, TextMeasurer } from './measure.js';
import { wrap } from './wrap.js';

/** The mark a text cut short ends with. */
export const ELLIPSIS = '…';

/** A text fitted to a width and a number of lines: its lines, and whether some of it was cut (it ends with "…"). */
export interface Fitted {
  lines: string[];
  cut: boolean;
}

/**
 * Text in at most `maxLines` lines no wider than `maxWidth`: explicit "\n" always break (within the budget), words wrap
 * at spaces, a word wider than the width breaks between characters, and the text past the budget is cut: the last
 * line takes as much of what is left as fits before a "…". A line always keeps at least one character. `maxWidth` 0
 * (or not finite): no width limit.
 */
export function fitLines(text: string, maxWidth: number, maxLines: number, font: FontSpec, measure: TextMeasurer): Fitted {
  const limit = maxWidth > 0 && Number.isFinite(maxWidth) ? maxWidth : 0;
  const fits = (s: string): boolean => !limit || measure.width(s, font) <= limit;
  /** The longest start of `chars` (at least one) that fits with `tail` after it. */
  const fill = (chars: readonly string[], tail: string): number => {
    let n = 1;
    while (n < chars.length && fits(chars.slice(0, n + 1).join('').trimEnd() + tail)) n++;
    return n;
  };
  // the lines, each with its paragraph (an explicit break starts the next one) and what joins it to the line before
  // (a space, nothing inside a broken word)
  const all: { text: string; para: number; glue: string }[] = [];
  String(text).split('\n').forEach((p, para) => {
    for (const line of wrap(p, limit, font, measure)) {
      if (fits(line)) {
        all.push({ text: line, para, glue: ' ' });
        continue;
      }
      // one word wider than the width (wrap() leaves it whole): it breaks between characters
      let rest = [...line], glue = ' ';
      while (rest.length) {
        const n = fill(rest, '');
        all.push({ text: rest.slice(0, n).join(''), para, glue });
        rest = rest.slice(n);
        glue = '';
      }
    }
  });
  const max = Math.max(1, Math.floor(maxLines));
  if (all.length <= max) return { lines: all.map((l) => l.text), cut: false };
  const lines = all.slice(0, max - 1).map((l) => l.text);
  // the last line: as much of the rest of its paragraph as fits before the "…" (a later paragraph is cut whole)
  const para = all[max - 1]!.para;
  const left = [...all.slice(max - 1).filter((l) => l.para === para).map((l, i) => (i ? l.glue : '') + l.text).join('').replace(/\s+/g, ' ').trim()];
  lines.push(left.slice(0, fill(left, ELLIPSIS)).join('').trimEnd() + ELLIPSIS);
  return { lines, cut: true };
}
