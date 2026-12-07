// The style editor's simplified style (design 006): a handful of controls stand for a whole style file — hand-drawn %,
// fill style, font and hand-drawn font, corner radius (in Clean's proportions: every item keeps its radius relative to
// Clean's node), line weight and text size (multipliers of the style the draft was loaded from), the connectors' curve
// and arrow head — for every diagram type, plus a few item fields per diagram type set by hand. Only the controls that
// differ from the style the draft was loaded from write anything, so a style is unchanged until one of its controls is
// touched. Pure: no DOM.
import type { FillStyle } from '../style.js';
import type { StyleFile } from './types.js';

export type ArrowHead = 'open' | 'filled' | 'none';
export type ConnectorCurve = 'curved' | 'straight';

/** The diagram types the editor has a page for (their item fields). */
export type StyleType = 'flowchart' | 'sequence' | 'er' | 'state' | 'mindmap';
export const STYLE_TYPES: readonly StyleType[] = ['flowchart', 'sequence', 'er', 'state', 'mindmap'];

/** What the editor edits of a style. */
export interface StyleModel {
  /** 0 (crisp) to 100. */
  handDrawn: number;
  fillStyle: FillStyle;
  font: string;
  /** The font while drawn by hand ('' = the font). */
  handFont: string;
  /** The corner radius of a flowchart node, in px; every other item's follows in Clean's proportions. */
  radius: number;
  /** Line widths times this. */
  weight: number;
  /** Text sizes times this. */
  textSize: number;
  arrow: ArrowHead;
  curve: ConnectorCurve;
  /** Item fields set by hand on a type's page, by dotted path (`flowchart.node.fill`): they win over the controls. */
  items: Record<string, unknown>;
}

/** The text sizes offered (S, M, L, XL). */
export const TEXT_SIZES: readonly (readonly [number, string])[] = [[0.85, 'S'], [1, 'M'], [1.15, 'L'], [1.3, 'XL']];
export const ARROW_HEADS: readonly ArrowHead[] = ['open', 'filled', 'none'];
/** The controls, in the order of the Global page. */
export const CONTROL_KEYS = ['handDrawn', 'fillStyle', 'radius', 'weight', 'font', 'textSize', 'curve', 'arrow', 'handFont'] as const;
export type ControlKey = (typeof CONTROL_KEYS)[number];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const r1 = (v: number): number => Math.round(v * 10) / 10;
/** A style's top-level keys that are not a diagram type's section. */
const HEAD = new Set(['id', 'name', 'extends', 'schemaVersion', 'description', 'look', 'canvas']);
/** Section entries that are not an item's look (sizes of the layout, numbered colour sets). */
const NOT_ITEMS = new Set(['layout', 'sections', 'compositeColors']);
const WIDTHS = ['strokeWidth', 'width'] as const;
const SIZES = ['fontSize', 'labelSize', 'titleSize', 'attrSize'] as const;
/** Clean's node radius when a style has none: what the radius control is relative to. */
const NODE_RADIUS = 10;

const flowEdge = (s: StyleFile): Obj => (isObj(s.flowchart?.edge) ? (s.flowchart!.edge as Obj) : {});

/** The editor's model of a style (its merged file). */
export function styleModelOf(style: StyleFile): StyleModel {
  const look = style.look ?? {};
  const edge = flowEdge(style);
  const radius = style.flowchart?.node?.radius;
  const arrow = edge['arrow'];
  const curve = edge['curve'];
  return {
    handDrawn: look.handDrawn ?? 0,
    fillStyle: look.fillStyle ?? 'solid',
    font: look.font ?? '',
    handFont: look.handFont ?? '',
    radius: typeof radius === 'number' ? radius : NODE_RADIUS,
    weight: 1,
    textSize: 1,
    arrow: arrow === 'filled' || arrow === 'none' ? arrow : arrow === 'arrow' ? 'filled' : 'open',
    curve: typeof curve === 'number' && curve <= 0 ? 'straight' : 'curved',
    items: {},
  };
}

/** The controls that differ between two models (`items` aside). */
export function changedControls(a: StyleModel, b: StyleModel): Set<keyof StyleModel> {
  const out = new Set<keyof StyleModel>();
  for (const k of Object.keys(a) as (keyof StyleModel)[]) if (k !== 'items' && a[k] !== b[k]) out.add(k);
  return out;
}

function setPath(o: Obj, path: readonly string[], v: unknown): void {
  let cur = o;
  for (const k of path.slice(0, -1)) cur = (cur[k] = isObj(cur[k]) ? cur[k] : {}) as Obj;
  cur[path[path.length - 1]!] = v;
}

export interface StyleFileHead {
  id: string;
  name: string;
  /** What the file extends (omitted for the base style). */
  extends?: string;
  description?: string;
}

export interface StyleFileInput {
  /** The merged style the editor started from: what the multipliers scale. */
  start: StyleFile;
  /** The merged base style (Clean): the radius proportions. */
  clean: StyleFile;
  model: StyleModel;
  head: StyleFileHead;
  /** The file's own sections to keep (editing a saved style in place); none for a new style. */
  own?: StyleFile | null;
}

/**
 * The style file of the model: `own`'s sections, then what the changed controls write over `start`'s values, then the
 * item fields set by hand. A model equal to `start`'s writes nothing but the head (and `own`).
 */
export function styleFileOf({ start, clean, model, head, own }: StyleFileInput): StyleFile {
  const was = styleModelOf(start);
  const changed = changedControls(was, model);
  const out: Obj = { id: head.id, name: head.name };
  if (head.extends) out['extends'] = head.extends;
  if (head.description) out['description'] = head.description;
  for (const [k, v] of Object.entries(own ?? {})) if (!HEAD.has(k) || k === 'look' || k === 'canvas') out[k] = clone(v);
  const look: Obj = isObj(out['look']) ? out['look'] : {};
  if (changed.has('handDrawn')) look['handDrawn'] = model.handDrawn;
  if (changed.has('fillStyle')) look['fillStyle'] = model.fillStyle;
  if (changed.has('font') && model.font) look['font'] = model.font;
  if (changed.has('handFont')) {
    if (model.handFont) look['handFont'] = model.handFont;
    else delete look['handFont'];
  }
  if (Object.keys(look).length) out['look'] = look;
  else delete out['look'];
  const nodeRef = typeof clean.flowchart?.node?.radius === 'number' && clean.flowchart.node.radius > 0 ? clean.flowchart.node.radius : NODE_RADIUS;
  const startObj = start as unknown as Obj, cleanObj = clean as unknown as Obj;
  for (const [type, sec] of Object.entries(startObj)) {
    if (HEAD.has(type) || !isObj(sec)) continue;
    for (const [item, props] of Object.entries(sec)) {
      if (NOT_ITEMS.has(item) || !isObj(props)) continue;
      const p: Obj = {};
      if (changed.has('radius') && typeof props['radius'] === 'number') {
        const ref = (cleanObj[type] as Obj | undefined)?.[item] as Obj | undefined;
        const cr = typeof ref?.['radius'] === 'number' ? ref['radius'] : props['radius'];
        p['radius'] = r1(model.radius * (cr / nodeRef));
      }
      if (changed.has('weight')) for (const k of WIDTHS) if (typeof props[k] === 'number') p[k] = r1(props[k] * model.weight);
      if (changed.has('textSize')) for (const k of SIZES) if (typeof props[k] === 'number') p[k] = Math.round(props[k] * model.textSize);
      if (changed.has('arrow') && 'arrow' in props) p['arrow'] = model.arrow;
      if (changed.has('curve')) {
        if ('curve' in props) p['curve'] = model.curve === 'curved' ? 1 : 0;
        if ('routing' in props) p['routing'] = model.curve;
      }
      for (const [k, v] of Object.entries(p)) setPath(out, [type, item, k], v);
    }
  }
  for (const [path, v] of Object.entries(model.items)) setPath(out, path.split('.'), v);
  return out as unknown as StyleFile;
}
