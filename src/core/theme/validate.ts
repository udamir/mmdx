// Theme file validation (§8.3, §12; design 006). Theme JSON may come from a store the host does not control. A theme is
// colours only: its identity and a palette whose entries must be colour literals. Anything else (the sections of a
// schema-1 theme, its font and canvas) is reported and dropped: how items look is the style's (style.ts, which
// validates style files with the section cleaners below).
import { sanitizeStyleObject } from '../meta/sanitize.js';
import { setOwn } from '../own.js';
import { currentThemeId } from './builtin-ids.js';
import { diag } from '../types.js';
import type { Diagnostic } from '../types.js';
import { isColorLiteral } from '../validate.js';
import { THEME_SCHEMA_VERSION } from './types.js';
import type { ThemeFile } from './types.js';

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/g;

const bad = (path: string, why = 'invalid value'): Diagnostic =>
  diag('warning', 'theme.bad-value', `${why} for "${path}" — ignored`, undefined, { params: { key: path } });

/**
 * Steps that turn a theme file of `schemaVersion` n into n + 1. 1 → 2 has nothing to convert: a schema-1 theme's
 * sections were dropped (with a diagnostic) by the validation, which leaves its palette.
 */
const UPGRADES: Readonly<Record<number, (t: ThemeFile) => ThemeFile>> = {};

export function migrateTheme(file: ThemeFile): ThemeFile {
  const from = file.schemaVersion ?? 1;
  if (!Number.isInteger(from) || from >= THEME_SCHEMA_VERSION) return file;
  let t = file;
  for (let v = Math.max(1, from); v < THEME_SCHEMA_VERSION; v++) t = UPGRADES[v]?.(t) ?? t;
  return t;
}

export function cleanStyle(v: unknown, path: string, out: Diagnostic[]): Record<string, unknown> | undefined {
  if (!isObj(v)) {
    out.push(bad(path));
    return undefined;
  }
  const r = sanitizeStyleObject(v);
  for (const p of r.dropped) out.push(bad(`${path}.${p}`));
  return r.value;
}

function cleanRecord(v: unknown, path: string, out: Diagnostic[]): Record<string, unknown> | undefined {
  if (!isObj(v)) {
    out.push(bad(path));
    return undefined;
  }
  const res: Record<string, unknown> = {};
  for (const [name, s] of Object.entries(v)) {
    const c = cleanStyle(s, `${path}.${name}`, out);
    if (c) setOwn(res, name, c);
  }
  return res;
}

// flowchart / sequence / er / mindmap / state: item blocks are style objects; `…Presets`, `…Shapes`, `pagePresets`, the
// mindmap's `sections` and the state's `compositeColors` are records of them; `sequence.layout` holds numbers checked
// by the same table.
export function cleanSection(v: unknown, path: string, out: Diagnostic[]): Record<string, unknown> | undefined {
  if (!isObj(v)) {
    out.push(bad(path));
    return undefined;
  }
  const res: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) {
    const c = /(?:Presets|Shapes)$|^(?:sections|compositeColors)$/.test(k) ? cleanRecord(x, `${path}.${k}`, out) : cleanStyle(x, `${path}.${k}`, out);
    if (c) res[k] = c;
  }
  return res;
}


/**
 * Validates and cleans a theme file. `theme` is null when the input cannot be a theme at all (not an object, no
 * id); otherwise it is a deep copy without the values that failed, migrated to the current schema version.
 */
export function validateTheme(input: unknown): { theme: ThemeFile | null; diagnostics: Diagnostic[] } {
  const diagnostics: Diagnostic[] = [];
  if (!isObj(input)) return { theme: null, diagnostics: [diag('error', 'theme.not-object', 'a theme file must be a JSON object')] };
  const id = input['id'];
  if (typeof id !== 'string' || !id.trim() || id.length > 100 || /[\u0000-\u001f\u007f]/.test(id))
    return { theme: null, diagnostics: [diag('error', 'theme.missing-id', 'a theme needs an "id"')] };

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    switch (k) {
      case 'id':
        // earlier ids of the built-in themes (baseline, studio-dark) become the current ones
        out[k] = currentThemeId(v as string);
        break;
      case 'name':
        if (typeof v === 'string' && v.length <= 200) out[k] = v.replace(CONTROL, '');
        else diagnostics.push(bad(k));
        break;
      case 'extends':
        if (typeof v === 'string' && v.length <= 200) out[k] = currentThemeId(v.replace(CONTROL, ''));
        else diagnostics.push(bad(k));
        break;
      case 'appearance':
        if (v === 'light' || v === 'dark') out[k] = v;
        else diagnostics.push(bad(k));
        break;
      case 'counterpart':
        // the linked theme of the other appearance: an id, never the theme itself
        if (typeof v === 'string' && /^[\w.-]{1,100}$/.test(v) && currentThemeId(v) !== currentThemeId(id)) out[k] = currentThemeId(v);
        else diagnostics.push(bad(k, 'not a theme id'));
        break;
      case 'schemaVersion':
        if (Number.isInteger(v) && (v as number) >= 1) out[k] = v;
        else diagnostics.push(bad(k));
        break;
      case 'description':
      case 'source':
        if (typeof v === 'string' && v.length <= 2000) out[k] = v.replace(CONTROL, '');
        else diagnostics.push(bad(k));
        break;
      case 'palette': {
        if (!isObj(v)) {
          diagnostics.push(bad(k));
          break;
        }
        const pal: Record<string, string> = {};
        for (const [name, c] of Object.entries(v)) {
          // palette entries are what references resolve to: literal colours under referenceable names
          if (/^[\w-]+$/.test(name) && isColorLiteral(c)) pal[name] = c;
          else diagnostics.push(bad(`palette.${name}`));
        }
        out[k] = pal;
        break;
      }
      default:
        // geometry, fonts, presets and per-item colours are the style's now (design 006)
        diagnostics.push(diag('warning', 'theme.not-colour', `themes hold only colours: "${k}" is ignored, how items look is in the style`, undefined, { params: { key: k } }));
    }
  }
  const theme = out as unknown as ThemeFile;
  if ((theme.schemaVersion ?? 1) > THEME_SCHEMA_VERSION)
    diagnostics.push(diag('info', 'theme.newer-version', `theme schema version ${theme.schemaVersion} is newer than this component (${THEME_SCHEMA_VERSION})`));
  return { theme: migrateTheme(theme), diagnostics };
}
