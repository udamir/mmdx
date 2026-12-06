// Style files (design 006): how the standard elements of every diagram type look — the `look` (font, hand-drawn %,
// fill style), the canvas and one section per diagram type, with colours as palette names only, so every theme
// recolours the same style. A diagram picks its style (`%%@ canvas {"style": …}`); the theme is the viewer's. Style
// JSON may come from a host store: the sections go through the theme section cleaners (validate.ts), unknown top-level
// keys are reported and dropped.
import { isDiagramType } from '../kinds/info.js';
import { COLOR_KEYS } from '../meta/keys.js';
import { setOwn } from '../own.js';
import { diag, type Diagnostic } from '../types.js';
import { cleanFontFamily } from '../validate.js';
import { STYLE_CLEAN } from './data/style-clean.js';
import { STYLE_MERMAID } from './data/style-mermaid.js';
import { STYLE_SKETCH } from './data/style-sketch.js';
import { FILL_STYLES, type FillStyle } from '../style.js';
import { STYLE_SCHEMA_VERSION, type LookSettings, type StyleFile } from './types.js';
import { cleanSection, cleanStyle } from './validate.js';

/** The base style (Clean): every other style extends it, and a diagram without `canvas.style` uses it. */
export const BASE_STYLE_ID = 'clean';

/** The styles core bundles: Clean, Sketch (Clean drawn by hand) and Mermaid (stock Mermaid's look). */
export const BUILTIN_STYLES: readonly StyleFile[] = [STYLE_CLEAN, STYLE_SKETCH, STYLE_MERMAID];

export { FILL_STYLES } from '../style.js';

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/g;
const bad = (path: string, why = 'invalid value'): Diagnostic =>
  diag('warning', 'style.bad-value', `${why} for "${path}" — ignored`, undefined, { params: { key: path } });

/** A style id: what `canvas.style` names (identifier-like). */
const isStyleId = (v: unknown): v is string => typeof v === 'string' && /^[\w.-]{1,100}$/.test(v);

/** The style's `look`, or a type section's own (`path`: `flowchart.look`), which wins for that type. */
function cleanLook(v: unknown, out: Diagnostic[], path = 'look'): LookSettings | undefined {
  if (!isObj(v)) {
    out.push(bad(path));
    return undefined;
  }
  const look: LookSettings = {};
  for (const [k, x] of Object.entries(v)) {
    if ((k === 'font' || k === 'handFont') && cleanFontFamily(x) !== undefined) look[k] = x as string;
    else if (k === 'handDrawn' && typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 100) look.handDrawn = x;
    else if (k === 'fillStyle' && (FILL_STYLES as readonly unknown[]).includes(x)) look.fillStyle = x as FillStyle;
    else out.push(bad(`${path}.${k}`));
  }
  return look;
}

/** A style holds no presets (they are the diagram's) and nothing per shape: an old file's `…Presets` and `…Shapes` are reported and dropped. */
function withoutPresets(section: Record<string, unknown>, type: string, out: Diagnostic[]): Record<string, unknown> {
  const res: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(section)) {
    if (k.endsWith('Presets'))
      out.push(diag('warning', 'style.no-presets', `"${type}.${k}" is ignored: presets are saved in each diagram`, undefined, { params: { key: `${type}.${k}` } }));
    else if (k.endsWith('Shapes'))
      out.push(diag('warning', 'style.no-shapes', `"${type}.${k}" is ignored: a style has one look per item type, whatever its shape`, undefined, { params: { key: `${type}.${k}` } }));
    else res[k] = v;
  }
  return res;
}

/** A literal colour in a style does not follow the theme: reported (kept). */
function literalColours(o: unknown, path: string, out: Diagnostic[]): void {
  if (!isObj(o)) return;
  for (const [k, v] of Object.entries(o)) {
    if (isObj(v)) literalColours(v, `${path}.${k}`, out);
    else if (COLOR_KEYS.has(k) && typeof v === 'string' && !v.startsWith('@') && !/^(none|transparent)$/i.test(v.trim()))
      out.push(diag('info', 'style.literal-colour', `"${path}.${k}" is a literal colour: it is the same in every theme`, undefined, { params: { key: `${path}.${k}` } }));
  }
}

/**
 * Validates and cleans a style file. `style` is null when the input cannot be a style at all (not an object, no id);
 * otherwise it is a deep copy without the values that failed.
 */
export function validateStyle(input: unknown): { style: StyleFile | null; diagnostics: Diagnostic[] } {
  const diagnostics: Diagnostic[] = [];
  if (!isObj(input)) return { style: null, diagnostics: [diag('error', 'style.not-object', 'a style file must be a JSON object')] };
  const id = input['id'];
  if (!isStyleId(id)) return { style: null, diagnostics: [diag('error', 'style.missing-id', 'a style needs an "id"')] };
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    switch (k) {
      case 'id':
        out[k] = v;
        break;
      case 'name':
      case 'description':
        if (typeof v === 'string' && v.length <= (k === 'name' ? 200 : 2000)) out[k] = v.replace(CONTROL, '');
        else diagnostics.push(bad(k));
        break;
      case 'extends':
        if (isStyleId(v) && v !== id) out[k] = v;
        else diagnostics.push(bad(k, 'not a style id'));
        break;
      case 'schemaVersion':
        if (Number.isInteger(v) && (v as number) >= 1) out[k] = v;
        else diagnostics.push(bad(k));
        break;
      case 'look': {
        const l = cleanLook(v, diagnostics);
        if (l) out[k] = l;
        break;
      }
      case 'canvas': {
        const c = cleanStyle(v, k, diagnostics);
        if (c) out[k] = c;
        break;
      }
      default:
        // one section per diagram type (a kind plugin's too, once it is registered)
        if (isDiagramType(k)) {
          // the type's own look (a section's `look`) is cleaned as the style's
          const { look, ...items } = isObj(v) ? v : { look: undefined };
          const c = cleanSection(isObj(v) ? items : v, k, diagnostics);
          const l = look === undefined ? undefined : cleanLook(look, diagnostics, `${k}.look`);
          if (c) setOwn(out, k, { ...withoutPresets(c, k, diagnostics), ...(l && Object.keys(l).length ? { look: l } : {}) });
        } else diagnostics.push(diag('warning', 'style.unknown-key', `unknown style key "${k}" — ignored`, undefined, { params: { key: k } }));
    }
  }
  literalColours(out['canvas'], 'canvas', diagnostics);
  for (const [k, v] of Object.entries(out)) if (isDiagramType(k)) literalColours(v, k, diagnostics);
  const style = out as unknown as StyleFile;
  if ((style.schemaVersion ?? 1) > STYLE_SCHEMA_VERSION)
    diagnostics.push(diag('info', 'style.newer-version', `style schema version ${style.schemaVersion} is newer than this component (${STYLE_SCHEMA_VERSION})`));
  return { style, diagnostics };
}
