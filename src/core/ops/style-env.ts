// Effective style values of an item as the editor shows them (prototype app `presetsFor`, `currentPreset`,
// `baseStyle`, `effValue`, `nodeShapeOf`, `participantShapeOf`): theme < shape default < diagram `_base` < preset
// < the item's own metadata. Pure: everything comes in through a StyleEnv instead of the prototype's globals.
import type { DiagramMeta } from '../meta/types.js';
import { COLOR_KEYS } from '../meta/keys.js';
import type { DiagramModel } from '../model.js';
import { withOps } from '../kinds/registry.js';
import type { ThemeSlot } from '../kind/ops-types.js';
import type { Presets } from '../kind/types.js';
import { presets } from '../render/common.js';
import { effectivePage } from '../render/page.js';
import { byShapeId, shapeIdOf } from '../shapes/registry.js';
import { mergeLayers, type StyleProps } from '../style.js';
import type { ResolvedTheme } from '../theme/types.js';
import type { ItemKind, ItemRef } from '../types.js';
import { getM } from './meta-util.js';

export interface StyleEnv {
  model: DiagramModel;
  meta: DiagramMeta;
  /** The active theme composed with the diagram's style, colours resolved. */
  theme: ResolvedTheme;
  /**
   * Colour resolver (`createColorResolver`). When given, colour values of base styles are resolved, as the
   * prototype's global resolver did; a value it cannot resolve is kept as written.
   */
  color?: (v: unknown) => string | undefined;
}

export type { Presets };

/** The diagram-wide base style of a kind in `meta.styles.<kind>`: a layer of every item's style, not a preset (X21). */
export const BASE_STYLE = '_base';

/** Where the diagram's type takes an item kind's styles (its ops kind's theme slots, B6). */
const slotOf = (env: StyleEnv, kind: ItemKind): ThemeSlot | undefined => (env.model.type ? withOps(env.model, (k) => k.theme.slots[kind]) : undefined);

/**
 * The diagram's own presets of an item kind of its type (design 006: themes and styles hold none; undefined: the kind
 * takes no presets); the base style is not one of them.
 */
export function presetsFor(env: StyleEnv, kind: ItemKind): Presets | undefined {
  return slotOf(env, kind) ? presets(env.meta.styles[kind]) : undefined;
}

/** `theme.<section>.<slot><suffix>`. */
function themeAt<T>(theme: ResolvedTheme | null | undefined, slot: ThemeSlot | undefined, suffix = ''): T | undefined {
  if (!theme || !slot) return undefined;
  const [section, key] = slot.split('.') as [string, string];
  return (theme as unknown as Record<string, Record<string, T> | undefined>)[section]?.[key + suffix];
}

/** The theme's own default style of an item kind, in the diagram's type (a state's node is the theme's `state.node`). */
export const defaultsFor = (env: StyleEnv, kind: ItemKind): StyleProps | undefined => themeAt(env.theme, slotOf(env, kind));

/** The theme's per-shape defaults of a kind in the diagram's type (`flowchart.nodeShapes`, `state.nodeShapes`…). */
const shapeDefsOf = (env: StyleEnv, kind: ItemKind): Record<string, StyleProps> | undefined => themeAt(env.theme, slotOf(env, kind), 'Shapes');

/** The preset an item is drawn with: its own, else one its Mermaid classes name. */
export function currentPreset(env: StyleEnv, ref: ItemRef): string {
  const { model, meta } = env;
  const derived = withOps(model, (k, m) => k.codePreset?.(m, meta, ref));
  if (derived !== undefined) return derived;
  const p = getM(meta, ref.kind, ref.id).preset;
  return typeof p === 'string' ? p : '';
}

/** The item's preset as the toolbar names it (its own, else one its Mermaid classes name). */
export const presetOfItem = (env: StyleEnv, ref: ItemRef): string => currentPreset(env, ref);

const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);

/** The shape a participant is drawn with — as the renderer: own > Mermaid's declaration / actor > preset > theme. */
export function participantShapeOf(env: StyleEnv, id: string): string {
  const { model, meta, theme } = env;
  const m = getM(meta, 'participant', id);
  const preset = typeof m.preset === 'string' ? m.preset : '';
  return str(m.shape) ?? withOps(model, (k, m) => k.codeShape?.(m, { kind: 'participant', id })) ?? str(presetsFor(env, 'participant')?.[preset]?.shape) ?? str(theme.sequence.participant.shape) ?? 'box';
}

/** The shape a node is drawn with (its own, its preset's or its Mermaid shape). */
export function nodeShapeOf(env: StyleEnv, id: string): string {
  const { model, meta } = env;
  const m = getM(meta, 'node', id);
  const pst = presetsFor(env, 'node')?.[currentPreset(env, { kind: 'node', id })];
  const n = str(m.shape) ?? str(pst?.shape) ?? withOps(model, (k, m) => k.codeShape?.(m, { kind: 'node', id })) ?? str(defaultsFor(env, 'node')?.shape) ?? 'rect';
  // any name of a shape (`cyl`) is its catalogue id (`cylinder`)
  return shapeIdOf(n) ?? n;
}

/** Theme + shape default + diagram `_base` + preset, with colour values resolved when `env.color` is given. */
export function baseStyleOf(env: StyleEnv, kind: ItemKind, id: string | null): StyleProps & Record<string, unknown> {
  const { meta } = env;
  const preset = id != null ? currentPreset(env, { kind, id }) : '';
  const shapes = id == null ? undefined : shapeDefsOf(env, kind);
  const shapeDef = !shapes || id == null ? undefined
    : kind === 'node' ? byShapeId(shapes)?.[nodeShapeOf(env, id)]
      : kind === 'participant' ? shapes[participantShapeOf(env, id)]
        : undefined;
  const layers: (object | undefined)[] = [defaultsFor(env, kind), shapeDef, meta.styles[kind]?.[BASE_STYLE], presetsFor(env, kind)?.[preset]];
  const b = mergeLayers<StyleProps & Record<string, unknown>>(...(layers as Record<string, unknown>[]));
  if (env.color) for (const k of Object.keys(b)) if (COLOR_KEYS.has(k) && typeof b[k] === 'string') b[k] = env.color(b[k]) ?? b[k];
  return b;
}

/** Effective value of one property (prototype app `effValue`): own metadata, else what the item inherits. */
export function effectiveValue(env: StyleEnv, ref: ItemRef, k: string): unknown {
  const { kind, id } = ref;
  const own = (getM(env.meta, kind, id) as Record<string, unknown>)[k];
  if (own !== undefined) return own;
  const { model } = env;
  if (k === 'link' && kind === 'node') return withOps(model, (k, m) => k.codeLink?.(m, ref));
  const page = (): unknown => effectivePage(model.type, env.meta, env.theme).routing;
  if (k === 'routing') return kind === 'edge' ? page() || 'curved' : baseStyleOf(env, kind, id).routing || page() || 'curved';
  const base = baseStyleOf(env, kind, id);
  if (k === 'shape' && kind === 'participant') return participantShapeOf(env, id);
  if (k === 'shape' && kind === 'node')
    return str(presetsFor(env, 'node')?.[currentPreset(env, ref)]?.shape) ?? withOps(model, (k, m) => k.codeShape?.(m, ref)) ?? base.shape;
  return base[k];
}

/** Arrow heads actually drawn at both ends of a flowchart edge. */
export function edgeEndsOf(env: StyleEnv, id: string): { start: unknown; end: unknown } | null {
  const e = withOps(env.model, (k, m) => k.codeEnds?.(m, { kind: 'edge', id }));
  if (!e) return null;
  const m = getM(env.meta, 'edge', id);
  const arrow = effectiveValue(env, { kind: 'edge', id }, 'arrow');
  const map = (t: string): unknown => (t === 'arrow' ? arrow : t);
  return { start: m.startArrow || map(e.start), end: m.endArrow || map(e.end) };
}
