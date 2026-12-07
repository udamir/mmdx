// The theme editor's simplified theme (design 006): four base colours (background, surface, text, lines) and six
// accents stand for a whole schema-2 palette. Every named colour of the palette has a rule that derives it from the
// swatches it depends on; a colour is derived only when one of its swatches differs from the theme the editor started
// from, so a theme looks exactly as it did until one of its swatches is changed. Pinned colours (the editor's
// All colours page) win over what is derived. Pure: no DOM.
//
// The ratios are a heuristic tuned on Default Light and Default Dark: pale fills are the accent mixed into the surface,
// strong strokes the accent darkened (lightened on a dark page), greys the text mixed into the surface.
import { hexToRgb, hslToRgb, rgbToHex, rgbToHsl } from './colors.js';
import { contrastRatio } from './contrast.js';

export type BaseSwatch = 'bg' | 'surface' | 'text' | 'lines';
export type AccentSwatch = 'blue' | 'orange' | 'green' | 'purple' | 'red' | 'yellow';
export type SwatchKey = BaseSwatch | AccentSwatch;
export type Swatches = Readonly<Record<SwatchKey, string>>;
type Palette = Readonly<Record<string, string>>;

/** The base colours and the palette colour each one is read from. */
export const BASE_SWATCHES: readonly { readonly key: BaseSwatch; readonly from: string }[] = [
  { key: 'bg', from: 'page' }, { key: 'surface', from: 'paper' }, { key: 'text', from: 'ink' }, { key: 'lines', from: 'line' },
];

/** The accents, the palette colour each one is read from and the pale fill derived from it. */
export const ACCENT_SWATCHES: readonly { readonly key: AccentSwatch; readonly from: string; readonly pale: string }[] = [
  { key: 'blue', from: 'azure', pale: 'sky' }, { key: 'orange', from: 'orange', pale: 'peach' }, { key: 'green', from: 'jade', pale: 'mint' },
  { key: 'purple', from: 'iris', pale: 'lavender' }, { key: 'red', from: 'coral', pale: 'rose' }, { key: 'yellow', from: 'gold', pale: 'butter' },
];

export const SWATCH_KEYS: readonly SwatchKey[] = [...BASE_SWATCHES.map((s) => s.key), ...ACCENT_SWATCHES.map((s) => s.key)];

/** What the editor edits of a theme: its appearance, the ten swatches and the colours pinned by hand. */
export interface ThemeModel {
  appearance: 'light' | 'dark';
  swatches: Record<SwatchKey, string>;
  /** Palette colours set by hand (All colours): they win over what the swatches derive. */
  pinned: Record<string, string>;
}

// ---- colour arithmetic (#rrggbb in, #rrggbb out) ----------------------------------------------------------------

const RGBA = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i;

/** A colour as #rrggbb: hex of any length, or rgb() / rgba() (the alpha dropped); `fallback` for anything else. */
export function toHex(c: string | undefined, fallback = '#888888'): string {
  const rgb = hexToRgb(c);
  if (rgb) return rgbToHex(...rgb);
  const m = c ? RGBA.exec(c) : null;
  return m ? rgbToHex(Number(m[1]), Number(m[2]), Number(m[3])) : fallback;
}

const rgbOf = (c: string): [number, number, number] => hexToRgb(toHex(c, '#000000'))!;

/** `a` mixed with `b`: 0 is `a`, 1 is `b`. */
export function mix(a: string, b: string, t: number): string {
  const A = rgbOf(a), B = rgbOf(b);
  return rgbToHex(A[0] * (1 - t) + B[0] * t, A[1] * (1 - t) + B[1] * t, A[2] * (1 - t) + B[2] * t);
}

/** The hue turned by `dh` degrees and the saturation scaled by `sf`. */
function shift(c: string, dh: number, sf = 1): string {
  const [h, s, l] = rgbToHsl(rgbOf(c));
  return rgbToHex(...hslToRgb([h + dh, Math.min(100, s * sf), l]));
}

const alpha = (c: string, a: number): string => `rgba(${rgbOf(c).join(',')},${a})`;

// ---- the rules -----------------------------------------------------------------------------------------------------

interface Rule {
  /** The swatches the colour is made from: it is derived when one of them changed. */
  readonly deps: readonly SwatchKey[];
  readonly make: (s: Swatches, dark: boolean) => string;
}

/** Towards black on a light page (half as far towards white on a dark one): a deeper stroke of the colour. */
const deep = (c: string, t: number, dark: boolean): string => mix(c, dark ? '#ffffff' : '#000000', dark ? t * 0.5 : t);
/** The colour faded into the surface: a fill under text. */
const pale = (c: string, s: Swatches, dark: boolean, t = dark ? 0.66 : 0.72): string => mix(c, s.surface, t);

const R = (deps: readonly SwatchKey[], make: Rule['make']): Rule => ({ deps, make });
const TS: readonly SwatchKey[] = ['text', 'surface'];
const LS: readonly SwatchKey[] = ['lines', 'surface'];

/** Every palette colour the swatches derive, by name. `canvas` follows the background only where the theme has one. */
const RULES: Readonly<Record<string, Rule>> = {
  page: R(['bg'], (s) => s.bg),
  canvas: R(['bg'], (s) => s.bg),
  grid: R(['text'], (s, d) => alpha(s.text, d ? 0.06 : 0.05)),
  paper: R(['surface'], (s) => s.surface),
  mist: R(['surface', 'text'], (s) => mix(s.surface, s.text, 0.03)),
  smoke: R(['surface', 'text'], (s) => mix(s.surface, s.text, 0.045)),
  ink: R(['text'], (s) => s.text),
  charcoal: R(['text'], (s, d) => deep(s.text, 0.3, d)),
  title: R(TS, (s) => mix(s.text, s.surface, 0.12)),
  slate: R(TS, (s) => mix(s.text, s.surface, 0.45)),
  grey: R(TS, (s) => mix(s.text, s.surface, 0.52)),
  muted: R(TS, (s) => mix(s.text, s.surface, 0.58)),
  line: R(['lines'], (s) => s.lines),
  border: R(LS, (s, d) => mix(s.lines, s.surface, d ? 0.45 : 0.08)),
  lifeline: R(LS, (s, d) => mix(s.lines, s.surface, d ? 0.35 : 0.08)),
  frame: R(LS, (s) => mix(s.lines, s.surface, 0.4)),
  silver: R(LS, (s) => mix(s.lines, s.surface, 0.6)),
  'mermaid-text': R(['text'], (s) => s.text),
  'mermaid-line': R(TS, (s) => mix(s.text, s.surface, 0.1)),
  'mermaid-lifeline': R(LS, (s) => mix(s.lines, s.surface, 0.5)),
  'mermaid-activation': R(['surface', 'text'], (s) => mix(s.surface, s.text, 0.05)),
  // blue
  azure: R(['blue'], (s) => s.blue),
  blue: R(['blue'], (s) => shift(s.blue, 0, 1.05)),
  sky: R(['blue', 'surface'], (s, d) => pale(s.blue, s, d)),
  cornflower: R(['blue', 'surface'], (s, d) => pale(s.blue, s, d, d ? 0.7 : 0.74)),
  'pale-blue': R(['blue', 'surface'], (s, d) => pale(s.blue, s, d, 0.86)),
  ice: R(['blue', 'green', 'surface'], (s, d) => pale(mix(s.blue, s.green, 0.5), s, d, d ? 0.7 : 0.8)),
  teal: R(['blue', 'green'], (s) => mix(s.blue, s.green, 0.55)),
  // orange
  orange: R(['orange'], (s) => s.orange),
  rust: R(['orange'], (s, d) => deep(s.orange, 0.22, d)),
  brown: R(['orange'], (s, d) => deep(s.orange, 0.38, d)),
  peach: R(['orange', 'surface'], (s, d) => pale(s.orange, s, d)),
  apricot: R(['orange', 'surface'], (s, d) => pale(s.orange, s, d, d ? 0.62 : 0.66)),
  // green
  jade: R(['green'], (s) => s.green),
  emerald: R(['green'], (s, d) => deep(s.green, 0.2, d)),
  green: R(['green'], (s) => shift(s.green, -30)),
  moss: R(['green', 'surface'], (s) => mix(s.green, s.surface, 0.3)),
  forest: R(['green'], (s, d) => deep(s.green, 0.45, d)),
  lime: R(['green'], (s) => shift(s.green, -70)),
  mint: R(['green', 'surface'], (s, d) => pale(s.green, s, d)),
  sage: R(['green', 'surface'], (s, d) => pale(s.green, s, d, 0.8)),
  'pale-lime': R(['green', 'surface'], (s, d) => pale(shift(s.green, -70), s, d, 0.84)),
  // purple
  iris: R(['purple'], (s) => s.purple),
  lavender: R(['purple', 'surface'], (s, d) => pale(s.purple, s, d)),
  violet: R(['purple', 'surface'], (s, d) => pale(s.purple, s, d, 0.7)),
  lilac: R(['purple', 'surface'], (s, d) => pale(shift(s.purple, 25, 0.6), s, d, 0.76)),
  // red
  coral: R(['red'], (s) => s.red),
  red: R(['red'], (s, d) => deep(s.red, 0.12, d)),
  magenta: R(['red'], (s) => shift(s.red, -28, 1.1)),
  pink: R(['red', 'surface'], (s, d) => pale(shift(s.red, -28), s, d, 0.5)),
  rose: R(['red', 'surface'], (s, d) => pale(s.red, s, d)),
  'pale-rose': R(['red', 'surface'], (s, d) => pale(s.red, s, d, 0.86)),
  // yellow
  gold: R(['yellow'], (s) => s.yellow),
  ochre: R(['yellow'], (s, d) => deep(s.yellow, 0.25, d)),
  bronze: R(['yellow'], (s, d) => deep(s.yellow, 0.5, d)),
  sand: R(['yellow', 'surface'], (s, d) => pale(s.yellow, s, d, 0.55)),
  cream: R(['yellow', 'surface'], (s, d) => pale(s.yellow, s, d, 0.76)),
  butter: R(['yellow', 'surface'], (s, d) => pale(s.yellow, s, d, 0.68)),
  // stock Mermaid's colours (the Mermaid style draws with them)
  'mermaid-fill': R(['purple', 'surface'], (s, d) => pale(s.purple, s, d, 0.86)),
  'mermaid-border': R(['purple'], (s) => s.purple),
  'mermaid-cluster': R(['yellow', 'surface'], (s, d) => pale(s.yellow, s, d, 0.84)),
  'mermaid-cluster-border': R(['yellow'], (s, d) => deep(s.yellow, 0.25, d)),
  'mermaid-note': R(['yellow', 'surface'], (s, d) => pale(s.yellow, s, d, 0.68)),
};

/** The names the swatches derive (for the editor's "every named colour" list). */
export const DERIVED_NAMES: readonly string[] = Object.keys(RULES);

// ---- the model -----------------------------------------------------------------------------------------------------

/** The ten swatches of a palette (each read from its palette colour, as #rrggbb). */
export function swatchesOf(palette: Palette): Record<SwatchKey, string> {
  const out = {} as Record<SwatchKey, string>;
  for (const s of BASE_SWATCHES) out[s.key] = toHex(palette[s.from]);
  for (const s of ACCENT_SWATCHES) out[s.key] = toHex(palette[s.from]);
  return out;
}

/** The editor's model of a theme: its merged palette's swatches, nothing pinned. */
export function themeModelOf(palette: Palette, appearance: 'light' | 'dark' | undefined): ThemeModel {
  return { appearance: appearance === 'dark' ? 'dark' : 'light', swatches: swatchesOf(palette), pinned: {} };
}

/** The swatches that differ from the ones `start` (the palette the editor started from) has. */
export function changedSwatches(start: Palette, swatches: Swatches): Set<SwatchKey> {
  const was = swatchesOf(start);
  return new Set(SWATCH_KEYS.filter((k) => toHex(swatches[k]) !== was[k]));
}

/**
 * The full palette of the model: `start`'s (the merged palette of the theme the editor started from), every colour
 * whose swatches changed derived again, then the pinned colours.
 */
export function paletteOf(start: Palette, model: ThemeModel): Record<string, string> {
  const out: Record<string, string> = { ...start };
  const changed = changedSwatches(start, model.swatches);
  if (changed.size) {
    const dark = model.appearance === 'dark';
    for (const [name, rule] of Object.entries(RULES)) {
      // a theme without a canvas colour draws no background: it gets none
      if (name === 'canvas' && start['canvas'] === undefined) continue;
      if (rule.deps.some((d) => changed.has(d))) out[name] = rule.make(model.swatches, dark);
    }
  }
  return Object.assign(out, model.pinned);
}

/** What a theme file extending `parent` (its merged palette) stores of `full`: the colours that differ. */
export function ownPalette(full: Palette, parent: Palette): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(full)) if (parent[k] !== v) out[k] = v;
  return out;
}

/** WCAG contrast of the palette's text on its surface (`ink` on `paper`), or null when either is not a colour. */
export function textContrast(palette: Palette): number | null {
  return contrastRatio(toHex(palette['ink'], ''), toHex(palette['paper'], ''));
}
