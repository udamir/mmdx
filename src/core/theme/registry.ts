// Theme registry (A.8 row 69, §5.3; design 006). Themes and styles are separate files given to the components as
// input — diagrams store their style id (`canvas.style`) and their own per-item overrides; the theme is the viewer's.
//
//   default-light.theme.json   the base theme: the colour palette (with the role colours) + "appearance"
//   <custom>.theme.json        { "id", "name", "extends": "default-light", "palette": { ...only what it changes } }
//   clean.style.json           the base style: how every item type of every diagram type looks (colours by name)
//   <custom>.style.json        { "id", "name", "extends": "clean", ...only what it changes }
//
// `get(theme, style)` composes the two and resolves every colour reference against the theme's palette.
// One instance per CoreContext: no module state, no storage, no network. Loading belongs to a ThemeSource, browser
// edits to a ThemeStore (§8.3); they hand files to `register`.
import type { BuiltinType, Diagnostic } from '../types.js';
import { DIAGRAM_TYPES } from '../kinds/info.js';
import { BASE_THEME_ID, currentThemeId } from './builtin-ids.js';
import { resolveThemeColors } from './colors.js';
import { BASE_STYLE_ID, BUILTIN_STYLES, validateStyle } from './style.js';
import type { ComposedTheme, ResolvedTheme, StyleFile, StyleInfo, ThemeFile, ThemeInfo } from './types.js';
import { validateTheme } from './validate.js';

/** The base theme (Default Light): every other theme extends it. */
/** The empty section of each diagram type: every key present (ResolvedTheme), filled by the theme file. */
const SECTION_DEFAULTS: { readonly [T in BuiltinType]: () => ResolvedTheme[T] } = {
  flowchart: () => ({ node: {}, nodePresets: {}, group: {}, groupPresets: {}, edge: {}, edgePresets: {}, pagePresets: {} }),
  sequence: () => ({
    participant: {}, participantPresets: {}, lifeline: {}, activation: {}, activationPresets: {}, message: {},
    messagePresets: {}, note: {}, notePresets: {}, block: {}, blockPresets: {}, box: {}, boxPresets: {}, layout: {},
    pagePresets: {},
  }),
  er: () => ({ entity: {}, entityPresets: {}, rel: {}, relPresets: {}, pagePresets: {} }),
  mindmap: () => ({ root: {}, node: {}, nodePresets: {}, branch: {}, sections: {}, pagePresets: {} }),
  state: () => ({
    node: {}, nodePresets: {}, start: {}, end: {}, choice: {}, fork: {}, composite: {}, compositePresets: {}, compositeColors: {}, note: {},
    notePresets: {}, transition: {}, transitionPresets: {}, pagePresets: {},
  }),
};

export const BASELINE = BASE_THEME_ID;
/** Longest `extends` chain followed above a theme before it is rooted on baseline. */
const MAX_EXTENDS_DEPTH = 5;
/** Font used when not even the base style names one (clean.style.json's font). */
const DEFAULT_FONT = "'Open Sans', 'Segoe UI', 'Helvetica Neue', Arial, sans-serif";
const DEFAULT_PAD = 16;

type Obj = Record<string, unknown>;
const clone = <T>(o: T): T => JSON.parse(JSON.stringify(o)) as T;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** Objects merge key by key; anything else (arrays included) replaces. Inputs are not modified. */
export function deepMerge(base: Obj | null | undefined, over: Obj | null | undefined): Obj {
  const out: Obj = clone(base ?? {});
  mergeInto(out, over, true);
  return out;
}

/** Merges `over` into `out` (which the caller owns): a copy of each value of `over` unless `copy` is false (it owns them too). One clone per level, not two (P22). */
function mergeInto(out: Obj, over: Obj | null | undefined, copy: boolean): void {
  for (const [k, v] of Object.entries(over ?? {})) {
    const cur = out[k];
    if (isObj(v) && isObj(cur)) mergeInto(cur, v, copy);
    else out[k] = copy ? clone(v) : v;
  }
}

/** A theme id as registered: earlier ids of the built-in themes map to the current ones, none to the base theme. */
export const canonicalId = (id: string | null | undefined): string => (id ? currentThemeId(id) : BASELINE);

/** A style id as registered: none means the base style. */
const styleIdOf = (id: string | null | undefined): string => id || BASE_STYLE_ID;

export class ThemeRegistry {
  readonly #files = new Map<string, ThemeFile>();
  readonly #styles = new Map<string, StyleFile>();
  readonly #cache = new Map<string, ResolvedTheme>();
  readonly #listeners = new Set<() => void>();
  #list: ThemeInfo[] | null = null;

  constructor(files: Iterable<unknown> = [], styles: Iterable<unknown> = BUILTIN_STYLES) {
    for (const f of files) this.#add(f);
    for (const f of styles) this.#addStyle(f);
  }

  /** Validates a style file and adds or replaces it. Returns the validation diagnostics. */
  registerStyle(file: unknown): Diagnostic[] {
    const d = this.#addStyle(file);
    this.#changed();
    return d;
  }

  #addStyle(file: unknown): Diagnostic[] {
    const { style, diagnostics } = validateStyle(file);
    if (style) this.#styles.set(style.id, style);
    return diagnostics;
  }

  unregisterStyle(id: string): boolean {
    const had = id !== BASE_STYLE_ID && this.#styles.delete(id);
    if (had) this.#changed();
    return had;
  }

  hasStyle(id: string | null | undefined): boolean {
    return this.#styles.has(styleIdOf(id));
  }

  /** The style as registered (validated), or null. A copy. */
  rawStyle(id: string | null | undefined): StyleFile | null {
    const s = this.#styles.get(styleIdOf(id));
    return s ? clone(s) : null;
  }

  /** The registered styles, the base style first. */
  styles(): StyleInfo[] {
    const ids = [...new Set([BASE_STYLE_ID, ...this.#styles.keys()])].filter((id) => this.#styles.has(id));
    return ids.map((id) => {
      const s = this.#styles.get(id)!;
      return { id, name: s.name || id, extends: id === BASE_STYLE_ID ? null : s.extends || BASE_STYLE_ID };
    });
  }

  /** The style merged with what it extends (the base style at the root). Unknown ids fall back to the base style. */
  style(id: string | null | undefined): StyleFile {
    return this.#mergeStyle(this.#styles.has(styleIdOf(id)) ? styleIdOf(id) : BASE_STYLE_ID, new Set(), 0) ?? { id: BASE_STYLE_ID };
  }

  #mergeStyle(id: string, seen: Set<string>, depth: number): StyleFile | null {
    const raw = this.#styles.get(id) ?? this.#styles.get(BASE_STYLE_ID);
    if (!raw) return null;
    const { id: sid, name, extends: parent, ...rest } = clone(raw);
    if (sid === BASE_STYLE_ID) return { id: sid, ...(name !== undefined ? { name } : {}), ...rest };
    seen.add(sid);
    let p = styleIdOf(parent);
    if (seen.has(p) || depth >= MAX_EXTENDS_DEPTH || !this.#styles.has(p)) p = BASE_STYLE_ID;
    const out = (this.#mergeStyle(p, seen, depth + 1) ?? {}) as Obj;
    mergeInto(out, rest as Obj, false);
    return { ...(out as Omit<StyleFile, 'id'>), id: sid, name: name || sid, extends: parent || BASE_STYLE_ID };
  }

  /** A style that is being edited (not registered), merged with what it extends — for the editor's previews. */
  mergeStyleDraft(file: StyleFile): StyleFile {
    const raw = validateStyle(file).style ?? { id: file.id };
    const { id, name, extends: parent, ...rest } = raw;
    if (id === BASE_STYLE_ID) return { id, ...(name !== undefined ? { name } : {}), ...clone(rest) };
    return { ...(deepMerge(this.style(parent) as unknown as Obj, rest as Obj) as Omit<StyleFile, 'id'>), id, name: name || id, extends: parent || BASE_STYLE_ID };
  }

  /**
   * A theme composed with a style, before colour references are resolved: the style's sections, its font and look, the
   * theme's identity and palette. Unknown ids fall back to the base theme and the base style.
   */
  composed(themeId: string | null | undefined, styleId?: string | null): ComposedTheme {
    return compose(this.merged(this.has(themeId) ? themeId : BASELINE) ?? { id: BASELINE }, this.style(styleId));
  }

  /** Validates (and migrates) a theme file and adds or replaces it. Returns the validation diagnostics. */
  register(file: unknown): Diagnostic[] {
    const d = this.#add(file);
    this.#changed();
    return d;
  }

  #add(file: unknown): Diagnostic[] {
    const { theme, diagnostics } = validateTheme(file);
    if (theme) this.#files.set(theme.id, theme);
    return diagnostics;
  }

  unregister(id: string): boolean {
    const had = this.#files.delete(canonicalId(id));
    if (had) this.#changed();
    return had;
  }

  has(id: string | null | undefined): boolean {
    return this.#files.has(canonicalId(id));
  }

  /** The theme as registered (validated), or null. A copy: changing it does not change the registry. */
  raw(id: string | null | undefined): ThemeFile | null {
    const t = this.#files.get(canonicalId(id));
    return t ? clone(t) : null;
  }

  list(): ThemeInfo[] {
    // read per toolbar and menu refresh: built once per change of the registered themes (P22)
    this.#list ??= this.#buildList();
    return this.#list.map((x) => ({ ...x }));
  }

  #buildList(): ThemeInfo[] {
    const ids = [...new Set([BASELINE, ...this.#files.keys()])].filter((id) => this.has(id));
    return ids.map((id) => {
      const t = this.#files.get(id)!;
      // appearance: what kind of page the theme draws on (inherited from what it extends)
      const appearance = this.merged(id)?.appearance === 'dark' ? 'dark' : 'light';
      return { id, name: t.name || id, appearance, extends: id === BASELINE ? null : canonicalId(t.extends) };
    });
  }

  /**
   * The fully merged theme before colour references are resolved. Unknown ids fall back to baseline. A chain that
   * loops back on itself or runs deeper than MAX_EXTENDS_DEPTH is cut there and rooted on baseline, so every merged
   * theme still has every section baseline defines.
   */
  merged(id: string | null | undefined): ThemeFile | null {
    return this.#merge(canonicalId(id), new Set(), 0);
  }

  #merge(id: string, seen: Set<string>, depth: number): ThemeFile | null {
    const raw = this.#files.get(id) ?? this.#files.get(BASELINE);
    if (!raw) return null;
    const { id: tid, name, extends: parent, ...rest } = clone(raw);
    if (tid === BASELINE) return { id: tid, ...(name !== undefined ? { name } : {}), ...rest };
    seen.add(tid);
    let p = canonicalId(parent);
    if (seen.has(p) || depth >= MAX_EXTENDS_DEPTH) p = BASELINE;
    // both are fresh copies: merged in place
    const out = (this.#merge(p, seen, depth + 1) ?? {}) as Obj;
    mergeInto(out, rest as Obj, false);
    return { ...(out as Omit<ThemeFile, 'id'>), id: tid, name: name || tid, extends: parent || BASELINE };
  }

  /**
   * Theme ready for rendering, composed with a style (the base style when none is given): inherited, every colour
   * reference turned into a colour. Unknown ids → the base theme / the base style.
   */
  get(id: string | null | undefined, styleId?: string | null): ResolvedTheme {
    let cid = canonicalId(id);
    if (!this.has(cid)) cid = BASELINE;
    const sid = this.hasStyle(styleId) ? styleIdOf(styleId) : BASE_STYLE_ID;
    const key = `${cid}\u0000${sid}`;
    const hit = this.#cache.get(key);
    if (hit) return hit;
    const basePalette = this.merged(BASELINE)?.palette ?? {};
    const t = this.#resolve(this.composed(cid, sid), basePalette);
    this.#cache.set(key, t);
    return t;
  }

  /** A theme that is being edited (not registered), merged with what it extends — for the editor's previews. */
  mergeDraft(file: ThemeFile): ThemeFile {
    const raw = validateTheme(file).theme ?? { id: file.id };
    const { id, name, extends: parent, ...rest } = raw;
    if (id === BASELINE) return { id, ...(name !== undefined ? { name } : {}), ...clone(rest) };
    return { ...(deepMerge(this.merged(parent || BASELINE) as Obj | null, rest as Obj) as Omit<ThemeFile, 'id'>), id, name: name || id, extends: parent || BASELINE };
  }

  /** A theme and / or a style being edited, composed and resolved (a missing one: the registered `themeId` / `styleId`). */
  resolveDraft(file: ThemeFile | null, style?: StyleFile | string | null): ResolvedTheme {
    const m = file ? this.mergeDraft(file) : (this.merged(BASELINE) ?? { id: BASELINE });
    const st = typeof style === 'object' && style ? this.mergeStyleDraft(style) : this.style(style);
    const basePalette = (file?.id === BASELINE ? m.palette : this.merged(BASELINE)?.palette) ?? {};
    return this.#resolve(compose(m, st), basePalette);
  }

  onChange(cb: () => void): () => void {
    this.#listeners.add(cb);
    return () => {
      this.#listeners.delete(cb);
    };
  }

  #changed(): void {
    this.#cache.clear();
    this.#list = null;
    for (const f of [...this.#listeners]) f();
  }

  // Every section present (ResolvedTheme): missing ones become {} — the base style normally defines them all.
  #resolve(m: ComposedTheme, basePalette: Record<string, string>): ResolvedTheme {
    const palette = m.palette ?? {};
    const t = resolveThemeColors(m, palette, basePalette);
    const font = t.font ?? this.#styles.get(BASE_STYLE_ID)?.look?.font ?? DEFAULT_FONT;
    const look = t.look ?? {};
    const out: ResolvedTheme = {
      id: t.id,
      name: t.name || t.id,
      appearance: t.appearance === 'dark' ? 'dark' : 'light',
      palette: { ...palette },
      basePalette: { ...basePalette },
      style: t.style,
      font,
      look: { handDrawn: look.handDrawn ?? 0, fillStyle: look.fillStyle ?? 'solid', ...(look.handFont ? { handFont: look.handFont } : {}) },
      canvas: { ...t.canvas, pad: t.canvas?.pad ?? DEFAULT_PAD },
      flowchart: { ...SECTION_DEFAULTS.flowchart(), ...t.flowchart },
      sequence: { ...SECTION_DEFAULTS.sequence(), ...t.sequence },
      er: { ...SECTION_DEFAULTS.er(), ...t.er },
      mindmap: { ...SECTION_DEFAULTS.mindmap(), ...t.mindmap },
      state: { ...SECTION_DEFAULTS.state(), ...t.state },
    };
    // a kind plugin's section (A11e): as the theme file has it, {} when it has none
    const file = t as unknown as Record<string, unknown>, more = out as unknown as Record<string, unknown>;
    for (const type of DIAGRAM_TYPES) if (!Object.hasOwn(SECTION_DEFAULTS, type)) more[type] = { ...(file[type] as object | undefined) };
    return out;
  }
}

/** The theme's identity and palette over the style's sections, font and look. */
function compose(theme: ThemeFile, style: StyleFile): ComposedTheme {
  const { id: _id, name: _name, extends: _ext, schemaVersion: _v, description: _d, look, ...sections } = clone(style);
  const out: ComposedTheme = { ...sections, ...theme, style: style.id };
  if (look) {
    out.look = look;
    if (look.font) out.font = look.font;
  }
  return out;
}
