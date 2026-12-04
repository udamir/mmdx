// The theme editor's simplified theme (design 006): four base colours and six accents derive the whole palette, only
// from the swatches that changed, so a built-in theme is identical until one is touched.
import { describe, expect, it } from 'vitest';
import { createDefaultRegistry } from '../../../src/core/theme/builtin.js';
import { contrastRatio } from '../../../src/core/theme/contrast.js';
import {
  changedSwatches, DERIVED_NAMES, mix, ownPalette, paletteOf, SWATCH_KEYS, swatchesOf, textContrast, themeModelOf, toHex,
} from '../../../src/core/theme/theme-model.js';
import { validateTheme } from '../../../src/core/theme/validate.js';

const reg = createDefaultRegistry();
const light = reg.merged('default-light')!.palette!;
const dark = reg.merged('default-dark')!.palette!;

describe('theme model', () => {
  it('reads the ten swatches from the palette colours they stand for', () => {
    const s = swatchesOf(light);
    expect(Object.keys(s)).toEqual([...SWATCH_KEYS]);
    expect(s.bg).toBe(toHex(light['page']));
    expect(s.surface).toBe(toHex(light['paper']));
    expect(s.text).toBe(toHex(light['ink']));
    expect(s.lines).toBe(toHex(light['line']));
    expect(s.blue).toBe(toHex(light['azure']));
    expect(s.yellow).toBe(toHex(light['gold']));
    expect(themeModelOf(dark, 'dark')).toMatchObject({ appearance: 'dark', pinned: {} });
  });

  it('an untouched model is the palette it started from (built-ins look identical)', () => {
    for (const [pal, ap] of [[light, 'light'], [dark, 'dark']] as const) {
      const m = themeModelOf(pal, ap);
      expect(changedSwatches(pal, m.swatches).size).toBe(0);
      expect(paletteOf(pal, m)).toEqual(pal);
      expect(ownPalette(paletteOf(pal, m), pal)).toEqual({});
    }
  });

  it('derives only the colours whose swatches changed', () => {
    const m = themeModelOf(light, 'light');
    m.swatches.blue = '#0055ff';
    const p = paletteOf(light, m);
    const own = ownPalette(p, light);
    // blue's colours and the ones mixed from blue (ice, teal); nothing else
    const blues = new Set(['azure', 'blue', 'cornflower', 'ice', 'pale-blue', 'sky', 'teal']);
    expect(Object.keys(own).filter((k) => !blues.has(k))).toEqual([]);
    expect(own['azure']).toBe('#0055ff');
    expect(own['ink']).toBeUndefined();
    expect(own['mint']).toBeUndefined();
    // the pale fill sits between the accent and the surface
    expect(p['sky']).toBe(mix('#0055ff', toHex(light['paper']), 0.72));
  });

  it('the surface re-tints every pale fill; the text the greys; the lines the outlines', () => {
    const m = themeModelOf(light, 'light');
    m.swatches.surface = '#fffbf0';
    const own = ownPalette(paletteOf(light, m), light);
    expect(own['paper']).toBe('#fffbf0');
    for (const n of ['sky', 'peach', 'mint', 'lavender', 'rose', 'butter', 'mist']) expect(own[n], n).toBeDefined();
    expect(own['azure']).toBeUndefined();
    const t = themeModelOf(light, 'light');
    t.swatches.lines = '#336699';
    const lines = ownPalette(paletteOf(light, t), light);
    const outlines = new Set(['border', 'frame', 'lifeline', 'line', 'mermaid-lifeline', 'silver']);
    expect(Object.keys(lines).filter((k) => !outlines.has(k))).toEqual([]);
    expect(lines['line']).toBe('#336699');
  });

  it('a dark theme deepens towards white; canvas follows the background only where the theme has one', () => {
    const m = themeModelOf(dark, 'dark');
    m.swatches.orange = '#ff8800';
    const p = paletteOf(dark, m);
    // rust is orange moved towards white on a dark page
    expect(p['rust']).toBe(mix('#ff8800', '#ffffff', 0.11));
    const b = themeModelOf(light, 'light');
    b.swatches.bg = '#fafafa';
    expect(paletteOf(light, b)['page']).toBe('#fafafa');
    expect('canvas' in paletteOf(light, b)).toBe(light['canvas'] !== undefined);
    const withCanvas = { ...light, canvas: '#ffffff' };
    const c = themeModelOf(withCanvas, 'light');
    c.swatches.bg = '#fafafa';
    expect(paletteOf(withCanvas, c)['canvas']).toBe('#fafafa');
  });

  it('pinned colours win over what is derived', () => {
    const m = themeModelOf(light, 'light');
    m.swatches.blue = '#0055ff';
    m.pinned = { sky: '#abcdef', border: '#123456' };
    const p = paletteOf(light, m);
    expect(p['sky']).toBe('#abcdef');
    expect(p['border']).toBe('#123456');
  });

  it('a palette built from any swatches is a valid schema-2 theme', () => {
    const m = themeModelOf(dark, 'dark');
    for (const k of SWATCH_KEYS) m.swatches[k] = '#7f3fbf';
    const palette = paletteOf(dark, m);
    for (const n of DERIVED_NAMES) if (n !== 'canvas') expect(palette[n], n).toBeDefined();
    const { theme, diagnostics } = validateTheme({ id: 'mine', extends: 'default-dark', appearance: 'dark', schemaVersion: 2, palette: ownPalette(palette, dark) });
    expect(diagnostics.filter((d) => d.severity !== 'info')).toEqual([]);
    expect(theme?.palette?.['azure']).toBe('#7f3fbf');
  });

  it('text contrast is ink on paper', () => {
    expect(textContrast(light)).toBeCloseTo(contrastRatio(toHex(light['ink']), toHex(light['paper']))!, 5);
    expect(textContrast({ ink: '#777777', paper: '#888888' })!).toBeLessThan(4.5);
    expect(textContrast({})).toBeNull();
  });

  it('colour helpers: hex of any length and rgba() become #rrggbb', () => {
    expect(toHex('#abc')).toBe('#aabbcc');
    expect(toHex('rgba(0,0,0,0.05)')).toBe('#000000');
    expect(toHex('nonsense', '#111111')).toBe('#111111');
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
  });
});
