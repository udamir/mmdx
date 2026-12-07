// fitLines: a text in at most N lines no wider than a width — word wrap, explicit breaks, long words broken between
// characters, the rest cut with "…".
import { describe, expect, it } from 'vitest';
import { createStaticMeasurer } from '../../../src/core/text/measure.js';
import { ELLIPSIS, fitLines } from '../../../src/core/text/fit.js';

const m = createStaticMeasurer();
const F = { size: 14, weight: 400, family: 'sans-serif' };
const w = (s: string): number => m.width(s, F);

describe('fitLines', () => {
  it('a text that fits stays as it is', () => {
    expect(fitLines('Save service', 1000, 3, F, m)).toEqual({ lines: ['Save service'], cut: false });
    expect(fitLines('a\nb', 0, 3, F, m)).toEqual({ lines: ['a', 'b'], cut: false });
  });

  it('wraps at spaces, every line within the width', () => {
    const max = w('Save service to');
    const f = fitLines('Save service to Repository', max, 3, F, m);
    expect(f).toEqual({ lines: ['Save service to', 'Repository'], cut: false });
    for (const l of f.lines) expect(w(l)).toBeLessThanOrEqual(max);
  });

  it('explicit breaks always break, within the line budget', () => {
    expect(fitLines('one\ntwo\nthree', 1000, 3, F, m)).toEqual({ lines: ['one', 'two', 'three'], cut: false });
    // a later paragraph is cut whole: the last line ends its own paragraph with "…"
    expect(fitLines('one\ntwo\nthree\nfour', 1000, 3, F, m)).toEqual({ lines: ['one', 'two', `three${ELLIPSIS}`], cut: true });
  });

  it('a word wider than the width breaks between characters (no space inserted)', () => {
    const word = 'Supercalifragilisticexpialidocious';
    const max = w(word) / 2.5;
    const f = fitLines(word, max, 3, F, m);
    expect(f.cut).toBe(false);
    expect(f.lines.length).toBe(3);
    expect(f.lines.join('')).toBe(word);
    for (const l of f.lines) expect(w(l)).toBeLessThanOrEqual(max);
  });

  it('more than the budget: the last line takes what fits of the rest, then "…"', () => {
    const text = 'An answer far longer than the arrow it labels, so long that three lines cannot hold it all';
    const max = w('An answer far longer');
    const f = fitLines(text, max, 3, F, m);
    expect(f.cut).toBe(true);
    expect(f.lines.length).toBe(3);
    expect(f.lines[2]!.endsWith(ELLIPSIS)).toBe(true);
    for (const l of f.lines) expect(w(l)).toBeLessThanOrEqual(max);
    // the visible text is the start of the whole text
    expect(text.replace(/\s+/g, ' ').startsWith(f.lines.join(' ').slice(0, -1).trimEnd())).toBe(true);
  });

  it('a broken long word cut at the budget keeps its letters together', () => {
    const word = 'x'.repeat(200);
    const f = fitLines(word, w('xxxxxxxxxx'), 3, F, m);
    expect(f.cut).toBe(true);
    expect(f.lines[2]).toMatch(/^x+…$/);
  });

  it('a width narrower than one character still shows one per line', () => {
    const f = fitLines('abc', 1, 3, F, m);
    expect(f).toEqual({ lines: ['a', 'b', 'c'], cut: false });
    expect(fitLines('abcd', 1, 3, F, m).lines[2]).toBe(`c${ELLIPSIS}`);
  });
});
