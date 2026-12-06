// The style editor's simplified style (design 006): a handful of controls stand for a whole style file — hand-drawn %,
// fill style, font and hand-drawn font, corner radius (in Clean's proportions: every item keeps its radius relative to
// Clean's), line weight and text size (times Clean's), the connectors' curve and arrow head — set once for every
// diagram type (Global) and overridden per type, plus a few item fields set by hand. The look (hand-drawn, fill style,
// fonts) of a type goes to its section's `look`; the rest to the items of its section. Only what differs from the style
// the editor started from is written, and only what differs from the style the file extends is kept. A style read back
// gives the same controls: a type whose value differs from the one most types share overrides it. Pure: no DOM.
import type { FillStyle } from '../style.js';
import type { StyleFile } from './types.js';

export type ArrowHead = 'open' | 'filled' | 'none';
export type ConnectorCurve = 'curved' | 'straight';

/** The diagram types the editor has a page for. */
export type StyleType = 'flowchart' | 'sequence' | 'er' | 'state' | 'mindmap';
export const STYLE_TYPES: readonly StyleType[] = ['flowchart', 'sequence', 'er', 'state', 'mindmap'];

/** The controls: Global's, and each type's overrides. */
export interface LookControls {
  /** 0 (crisp) to 100. */
  handDrawn: number;
  fillStyle: FillStyle;
  font: string;
  /** The font while drawn by hand ('' = the font). */
  handFont: string;
  /** The corner radius of a flowchart node, in px; every other item's follows in Clean's proportions. */
  radius: number;
  /** Line widths: times Clean's. */
  weight: number;
  /** Text sizes: times Clean's. */
  textSize: number;
  arrow: ArrowHead;
  curve: ConnectorCurve;
}
export type LookKey = keyof LookControls;

/** What the editor edits of a style. */
export interface StyleModel extends LookControls {
  /** Per diagram type, the controls it overrides (a value other than Global's). */
  types: Partial<Record<StyleType, Partial<LookControls>>>;
  /** Item fields set by hand, by dotted path (`flowchart.node.fill`): they win over the controls. */
  items: Record<string, unknown>;
}

/** The text sizes offered (S, M, L, XL). */
export const TEXT_SIZES: readonly (readonly [number, string])[] = [[0.85, 'S'], [1, 'M'], [1.15, 'L'], [1.3, 'XL']];
export const ARROW_HEADS: readonly ArrowHead[] = ['open', 'filled', 'none'];
/** The controls that go to a section's `look`. */
export const LOOK_KEYS: readonly LookKey[] = ['handDrawn', 'fillStyle', 'font', 'handFont'];
/** Every control, in the order of the pages. */
const CONTROL_KEYS: readonly LookKey[] = ['handDrawn', 'fillStyle', 'radius', 'weight', 'font', 'textSize', 'curve', 'arrow', 'handFont'];

type Scalar = 'radius' | 'weight' | 'textSize' | 'arrow' | 'curve';
/** The item of each type a control is read from (and the field): what a style's value of the control is. */
const REP: Readonly<Record<Scalar, Partial<Record<StyleType, readonly [item: string, field: string]>>>> = {
  radius: { flowchart: ['node', 'radius'], sequence: ['participant', 'radius'], er: ['entity', 'radius'], state: ['node', 'radius'], mindmap: ['node', 'radius'] },
  weight: { flowchart: ['node', 'strokeWidth'], sequence: ['participant', 'strokeWidth'], er: ['entity', 'strokeWidth'], state: ['node', 'strokeWidth'], mindmap: ['node', 'strokeWidth'] },
  textSize: { flowchart: ['node', 'fontSize'], sequence: ['participant', 'fontSize'], er: ['entity', 'attrSize'], state: ['node', 'fontSize'], mindmap: ['node', 'fontSize'] },
  arrow: { flowchart: ['edge', 'arrow'], sequence: ['message', 'arrow'], state: ['transition', 'arrow'] },
  curve: { flowchart: ['edge', 'curve'], er: ['rel', 'curve'], state: ['transition', 'curve'] },
};
const SCALARS = Object.keys(REP) as Scalar[];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const r1 = (v: number): number => Math.round(v * 10) / 10;
/** A style's top-level keys that are not a diagram type's section. */
const HEAD = new Set(['id', 'name', 'extends', 'schemaVersion', 'description', 'look', 'canvas']);
/** Section entries that are not an item's look (sizes of the layout, numbered colour sets, the type's look). */
const NOT_ITEMS = new Set(['layout', 'sections', 'compositeColors', 'look']);
const WIDTHS = ['strokeWidth', 'width'] as const;
const SIZES = ['fontSize', 'labelSize', 'titleSize', 'attrSize'] as const;
/** Clean's node radius when a style has none: what the radius control is relative to. */
const NODE_RADIUS = 10;
const isType = (t: string): t is StyleType => (STYLE_TYPES as readonly string[]).includes(t);

/** The controls a type's page offers (the connectors' only where the type has them). */
export function typeControls(type: StyleType): LookKey[] {
  return CONTROL_KEYS.filter((k) => !(SCALARS as readonly string[]).includes(k) || !!REP[k as Scalar][type]);
}

/** A type's value of a control: its override, else Global's. */
export function valueFor<K extends LookKey>(m: StyleModel, type: StyleType, k: K): LookControls[K] {
  const o = m.types[type];
  return o && Object.hasOwn(o, k) ? (o[k] as LookControls[K]) : m[k];
}

export const isOverridden = (m: StyleModel, type: StyleType, k: LookKey): boolean => !!m.types[type] && Object.hasOwn(m.types[type]!, k);

/** How many settings a type's page has of its own: its overrides and its item fields set by hand. */
export function ownCount(m: StyleModel, type: StyleType): number {
  return Object.keys(m.types[type] ?? {}).length + Object.keys(m.items).filter((p) => p.startsWith(`${type}.`)).length;
}

/** Sets a type's value of a control; Global's value is no override. */
export function setOverride<K extends LookKey>(m: StyleModel, type: StyleType, k: K, v: LookControls[K]): void {
  if (v === m[k]) return clearOverride(m, type, k);
  (m.types[type] ??= {})[k] = v;
}

/** The type follows Global again. */
export function clearOverride(m: StyleModel, type: StyleType, k: LookKey): void {
  const o = m.types[type];
  if (!o) return;
  delete o[k];
  if (!Object.keys(o).length) delete m.types[type];
}

/** Sets Global's value: a type that overrides it with the same value follows Global again. */
export function setGlobal<K extends LookKey>(m: StyleModel, k: K, v: LookControls[K]): void {
  (m as LookControls)[k] = v;
  for (const t of STYLE_TYPES) if (m.types[t] && m.types[t]![k] === v) clearOverride(m, t, k);
}

const at = (s: StyleFile, type: string, item: string): Obj | undefined => {
  const sec = (s as unknown as Obj)[type];
  return isObj(sec) && isObj(sec[item]) ? (sec[item] as Obj) : undefined;
};

/** A text size near one of TEXT_SIZES is that one (the sizes are whole px). */
const snapText = (v: number): number => TEXT_SIZES.find(([x]) => Math.abs(x - v) < 0.03)?.[0] ?? Math.round(v * 100) / 100;

/** A type's value of a scalar control in a style: the shown value and the exact one (what an edit scales from). */
function scalarOf(style: StyleFile, clean: StyleFile, k: Scalar, type: StyleType): { value: LookControls[Scalar]; exact: number } | undefined {
  const rep = REP[k][type];
  if (!rep) return undefined;
  const [item, field] = rep;
  const v = at(style, type, item)?.[field];
  const c = at(clean, type, item)?.[field];
  switch (k) {
    case 'arrow':
      return { value: v === 'filled' || v === 'none' ? v : v === 'arrow' ? 'filled' : 'open', exact: 0 };
    case 'curve':
      return { value: typeof v === 'number' && v <= 0 ? 'straight' : 'curved', exact: 0 };
    case 'radius': {
      const node = at(clean, 'flowchart', 'node')?.['radius'];
      const ref = typeof node === 'number' && node > 0 ? node : NODE_RADIUS;
      const r = typeof v === 'number' ? v : typeof c === 'number' ? c : ref;
      const exact = typeof c === 'number' && c > 0 ? (r * ref) / c : r;
      return { value: Math.round(exact), exact };
    }
    default: {
      const exact = typeof v === 'number' && typeof c === 'number' && c > 0 ? v / c : 1;
      return { value: k === 'weight' ? r1(exact) : snapText(exact), exact };
    }
  }
}

/** The value most types share (ties: the first type's, flowchart first). */
function common<V>(values: readonly V[]): V {
  let best = values[0] as V, n = 0;
  for (const v of values) {
    const c = values.filter((x) => x === v).length;
    if (c > n) [best, n] = [v, c];
  }
  return best;
}

/**
 * The editor's model of a style (its merged file); `clean` is the merged base style the radius, weight and text size
 * are relative to (the style itself when omitted). Global's value of a control is the one most types share; a type
 * with another value overrides it; a type section's `look` overrides the style's.
 */
export function styleModelOf(style: StyleFile, clean: StyleFile = style): StyleModel {
  const look = style.look ?? {};
  const m: StyleModel = {
    handDrawn: look.handDrawn ?? 0,
    fillStyle: look.fillStyle ?? 'solid',
    font: look.font ?? '',
    handFont: look.handFont ?? '',
    radius: NODE_RADIUS, weight: 1, textSize: 1, arrow: 'open', curve: 'curved',
    types: {},
    items: {},
  };
  const g = m as unknown as Record<LookKey, unknown>;
  for (const k of SCALARS) {
    const per = STYLE_TYPES.map((t) => [t, scalarOf(style, clean, k, t)?.value] as const).filter((x) => x[1] !== undefined);
    g[k] = common(per.map((x) => x[1]));
    for (const [t, v] of per) if (v !== g[k]) (m.types[t] ??= {} as Partial<LookControls>)[k as 'radius'] = v as number;
  }
  for (const t of STYLE_TYPES) {
    const own = (style as unknown as Obj)[t];
    const l = isObj(own) && isObj(own['look']) ? own['look'] : {};
    for (const k of LOOK_KEYS) {
      const v = l[k];
      if (v !== undefined && v !== '' && v !== g[k]) (m.types[t] ??= {})[k as 'font'] = v as string;
    }
  }
  return m;
}

function setPath(o: Obj, path: readonly string[], v: unknown): void {
  let cur = o;
  for (const k of path.slice(0, -1)) cur = (cur[k] = isObj(cur[k]) ? cur[k] : {}) as Obj;
  cur[path[path.length - 1]!] = v;
}

/** What `a` has that `b` has not (or has otherwise), key by key: a style over the one it extends. */
function diff(a: Obj, b: Obj | undefined): Obj {
  const out: Obj = {};
  for (const [k, v] of Object.entries(a)) {
    const w = b?.[k];
    if (isObj(v)) {
      const d = diff(v, isObj(w) ? w : undefined);
      if (Object.keys(d).length) out[k] = d;
    } else if (JSON.stringify(v) !== JSON.stringify(w)) out[k] = clone(v);
  }
  return out;
}

export interface StyleFileHead {
  id: string;
  name: string;
  /** What the file extends (omitted for the base style). */
  extends?: string;
  description?: string;
}

export interface StyleFileInput {
  /** The merged style the editor started from: what the controls change. */
  start: StyleFile;
  /** The merged base style (Clean): the radius proportions, the weight and text size. */
  clean: StyleFile;
  /** The merged style the file extends: what the file keeps the differences from (`start` when omitted: a new copy). */
  base?: StyleFile;
  model: StyleModel;
  head: StyleFileHead;
}

/** Applies a scalar control's new value to a section's items (`was`: the exact value it had). */
function scale(sec: Obj, cleanSec: Obj | undefined, k: Scalar, now: LookControls[Scalar], was: number, nodeRef: number): void {
  for (const [item, props] of Object.entries(sec)) {
    if (NOT_ITEMS.has(item) || !isObj(props)) continue;
    const ref = isObj(cleanSec?.[item]) ? (cleanSec![item] as Obj) : undefined;
    if (k === 'radius' && typeof props['radius'] === 'number') {
      const cr = typeof ref?.['radius'] === 'number' ? ref['radius'] : props['radius'];
      props['radius'] = r1((now as number) * (cr / nodeRef));
    } else if (k === 'weight' || k === 'textSize') {
      for (const f of k === 'weight' ? WIDTHS : SIZES) {
        const v = props[f], c = ref?.[f];
        if (typeof v !== 'number') continue;
        // from the start style's value, else (a 0 one) from Clean's
        const x = was > 0 ? (v * (now as number)) / was : typeof c === 'number' ? c * (now as number) : v;
        props[f] = k === 'weight' ? r1(x) : Math.round(x);
      }
    } else if (k === 'arrow' && 'arrow' in props) props['arrow'] = now;
    else if (k === 'curve') {
      if ('curve' in props) props['curve'] = now === 'curved' ? 1 : 0;
      if ('routing' in props) props['routing'] = now;
    }
  }
}

/**
 * The style file of the model: `start` with what changed (Global's controls on every type that follows them, a type's
 * overrides on its section, the item fields set by hand), written as what differs from `base`. A model equal to
 * `start`'s writes the head and what `start` has over `base`.
 */
export function styleFileOf({ start, clean, base = start, model, head }: StyleFileInput): StyleFile {
  const was = styleModelOf(start, clean);
  const want = clone(start) as unknown as Obj;
  const cleanObj = clean as unknown as Obj, baseObj = base as unknown as Obj;
  const node = at(clean, 'flowchart', 'node')?.['radius'];
  const nodeRef = typeof node === 'number' && node > 0 ? node : NODE_RADIUS;
  // Global's look
  const look: Obj = isObj(want['look']) ? want['look'] : {};
  for (const k of LOOK_KEYS) {
    if (model[k] === was[k]) continue;
    if (model[k] === '') delete look[k];
    else look[k] = model[k];
  }
  want['look'] = look;
  // each type: what its values became
  for (const t of STYLE_TYPES) {
    if (!isObj(want[t])) want[t] = {};
    const sec = want[t] as Obj;
    for (const k of typeControls(t)) {
      const now = valueFor(model, t, k);
      if ((LOOK_KEYS as readonly string[]).includes(k)) {
        // what the type draws with is its section's look, else the style's: make it the type's value
        const own: Obj = isObj(sec['look']) ? sec['look'] : (sec['look'] = {});
        if (isOverridden(model, t, k)) {
          // the hand-drawn font "same as the font" over Global's: the type's font
          const v = now !== '' ? now : valueFor(model, t, 'font') || look['font'];
          if (v !== '' && v !== undefined && v !== (own[k] ?? look[k])) own[k] = v;
        } else if (own[k] !== undefined && own[k] !== model[k]) {
          delete own[k];
          // the style it extends has the type's own value: Global's, written out
          const inBase = (baseObj[t] as Obj | undefined)?.['look'];
          if (isObj(inBase) && inBase[k] !== undefined && model[k] !== '') own[k] = model[k];
        }
        if (!Object.keys(own).length) delete sec['look'];
      } else if (now !== valueFor(was, t, k)) {
        const exact = scalarOf(start, clean, k as Scalar, t)?.exact ?? 1;
        scale(sec, cleanObj[t] as Obj | undefined, k as Scalar, now as LookControls[Scalar], exact, nodeRef);
      }
    }
  }
  // the other types' sections (a kind plugin's) follow Global's controls
  for (const [type, sec] of Object.entries(want)) {
    if (HEAD.has(type) || isType(type) || !isObj(sec)) continue;
    for (const k of SCALARS) {
      if (model[k] === was[k]) continue;
      scale(sec, cleanObj[type] as Obj | undefined, k, model[k], k === 'weight' || k === 'textSize' ? (was[k] as number) : 0, nodeRef);
    }
  }
  for (const [path, v] of Object.entries(model.items)) setPath(want, path.split('.'), v);
  const out: Obj = { id: head.id, name: head.name };
  if (head.extends) out['extends'] = head.extends;
  if (head.description) out['description'] = head.description;
  for (const k of ['id', 'name', 'extends', 'schemaVersion', 'description']) delete want[k];
  Object.assign(out, diff(want, baseObj));
  return out as unknown as StyleFile;
}
