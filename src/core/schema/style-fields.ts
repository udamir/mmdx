// Style properties: how each one is edited (Properties panel, theme editor) and which item type has which
// (prototype style-fields.js). The page fields the prototype added to FIELD_DEFS at run time (`background`,
// `border`, `gap`, `rowH`, `mirror`, `blockSpan`) are declared here statically.
import { FILL_STYLES } from '../style.js';
import { PARTICIPANT_SHAPES, pickerShapes } from '../shapes/catalog.js';
import type { ItemKind } from '../types.js';
import { ROUTINGS } from '../style.js';

export type FieldType = 'color' | 'number' | 'select' | 'range' | 'bool' | 'toggle';
/** A select option: a value, or [value, label]. */
export type FieldOption = string | readonly [string, string];

export interface FieldDef {
  /** The metadata / theme key when it differs from the field name (`pshape` → `shape`, `barW` → `w`). */
  key?: string;
  label: string;
  type: FieldType;
  step?: number;
  min?: number;
  max?: number;
  options?: readonly FieldOption[];
}

const SIDES: readonly FieldOption[] = [['', 'auto'], ['t', 'top'], ['b', 'bottom'], ['l', 'left'], ['r', 'right']];

export const FIELD_DEFS: Readonly<Record<string, FieldDef>> = {
  fill: { label: 'Fill', type: 'color' }, stroke: { label: 'Border', type: 'color' }, text: { label: 'Text colour', type: 'color' },
  strokeWidth: { label: 'Border width', type: 'number', step: 0.1 }, fontSize: { label: 'Font size', type: 'number' },
  fontWeight: { label: 'Font weight', type: 'select', options: ['400', '600', '700'] },
  radius: { label: 'Corner radius', type: 'number' },
  stack: { label: 'Stacked look', type: 'select', options: [['false', 'single'], ['true', 'stacked'], ['2', 'double']] },
  // the shape catalogue's lists (values are ids; a flowchart writes Mermaid's names to the code)
  shape: { label: 'Shape', type: 'select', options: pickerShapes().map((d) => [d.id, d.title ?? d.name] as const) },
  pshape: { key: 'shape', label: 'Shape', type: 'select', options: [...PARTICIPANT_SHAPES.map(([n]) => n), 'hcyl'] },
  dash: { label: 'Line', type: 'select', options: [['none', 'solid'], ['6 4', 'dashed'], ['1.5 4', 'dotted'], ['10 4 2 4', 'dash-dot'], ['8 5', 'long dash']] },
  color: { label: 'Colour', type: 'color' }, width: { label: 'Width', type: 'number', step: 0.1 },
  arrow: { label: 'Arrow head', type: 'select', options: ['open', 'filled', 'arrow', 'none'] },
  labelColor: { label: 'Label colour', type: 'color' }, labelSize: { label: 'Label size', type: 'number' },
  curve: { label: 'Curvature', type: 'range', min: 0, max: 2, step: 0.05 },
  routing: { label: 'Routing', type: 'select', options: ROUTINGS },
  titleSize: { label: 'Title size', type: 'number' }, titleColor: { label: 'Title colour', type: 'color' },
  titleAlign: { label: 'Title align', type: 'select', options: ['center', 'left'] },
  titleWeight: { label: 'Title weight', type: 'select', options: ['400', '600', '700'] },
  pad: { label: 'Padding', type: 'number' }, padTop: { label: 'Top padding', type: 'number' },
  // a sequence box's space between its title and its participants
  titleGap: { key: 'padTop', label: 'Space under the title', type: 'number' },
  align: { label: 'Text align', type: 'select', options: ['left', 'center', 'right'] },
  valign: { label: 'Vertical', type: 'select', options: ['top', 'middle', 'bottom'] },
  wrap: { label: 'Word wrap', type: 'bool' },
  labelOnLine: { label: 'Label on line', type: 'bool' }, showTag: { label: 'Show block tag', type: 'bool' },
  attrSize: { label: 'Attr size', type: 'number' }, attrColor: { label: 'Attr colour', type: 'color' },
  mode: { label: 'Layout', type: 'select', options: ['compact', 'table'] },
  showTypes: { label: 'Show types', type: 'bool' }, showComments: { label: 'Show comments', type: 'bool' },
  pkUnderline: { label: 'Underline PK', type: 'bool' }, maxW: { label: 'Max width', type: 'number' },
  labelAt: { label: 'Label position', type: 'range', min: 0.02, max: 0.98, step: 0.01 },
  fromSide: { label: 'From side', type: 'select', options: SIDES },
  toSide: { label: 'To side', type: 'select', options: SIDES },
  fromAt: { label: 'From offset', type: 'range', min: 0.02, max: 0.98, step: 0.01 },
  toAt: { label: 'To offset', type: 'range', min: 0.02, max: 0.98, step: 0.01 },
  x: { label: 'X', type: 'number' }, y: { label: 'Y', type: 'number' }, w: { label: 'Width', type: 'number' }, h: { label: 'Height', type: 'number' },
  dy: { label: 'Extra space above', type: 'number' },
  barW: { key: 'w', label: 'Bar width', type: 'number' },
  // page (Properties → Page; the prototype added these at run time)
  background: { label: 'Background', type: 'color' }, border: { label: 'Border', type: 'color' },
  gap: { label: 'Participant gap', type: 'number' }, rowH: { label: 'Row height', type: 'number' },
  mirror: { label: 'Participants at the bottom', type: 'toggle' }, blockSpan: { label: 'Block width', type: 'select', options: ['full', 'touched'] },
  mindLayout: { label: 'Layout', type: 'select', options: [['both', 'both sides'], ['right', 'to the right'], ['down', 'top down']] },
  fillStyle: { label: 'Fill style', type: 'select', options: [...FILL_STYLES] },
  // the diagram's look over its style's (design 006)
  handDrawn: { label: 'Hand-drawn', type: 'range', min: 0, max: 100, step: 5 },
  // settings the page presets of earlier versions carried (design 006: page presets are gone)
  blockTags: { label: 'Block kind tags', type: 'toggle' },
  composites: { label: 'Composite colours', type: 'select', options: [['single', 'one style'], ['palette', 'a colour each']] },
};

/** The page fields of the Properties panel (all diagram types / sequence only). */

export const STYLE_FIELDS: Readonly<Record<ItemKind, readonly string[]>> = {
  node: ['fill', 'fillStyle', 'stroke', 'text', 'strokeWidth', 'fontSize', 'fontWeight', 'align', 'valign', 'wrap', 'radius', 'stack', 'shape', 'dash'],
  group: ['fill', 'fillStyle', 'stroke', 'strokeWidth', 'radius', 'stack', 'titleSize', 'titleColor', 'titleWeight', 'titleAlign', 'pad', 'padTop'],
  edge: ['color', 'width', 'dash', 'arrow', 'labelColor', 'labelSize', 'curve'],
  participant: ['fill', 'fillStyle', 'stroke', 'text', 'strokeWidth', 'fontSize', 'wrap', 'radius', 'stack', 'pshape'],
  message: ['color', 'width', 'dash', 'arrow', 'labelSize', 'labelColor', 'labelOnLine'],
  block: ['fill', 'fillStyle', 'stroke', 'strokeWidth', 'labelSize', 'labelColor', 'showTag', 'radius'],
  note: ['fill', 'fillStyle', 'stroke', 'strokeWidth', 'dash', 'text', 'fontSize'],
  entity: ['fill', 'fillStyle', 'stroke', 'text', 'strokeWidth', 'radius', 'stack', 'titleSize', 'attrSize', 'attrColor', 'mode', 'showTypes', 'showComments', 'pkUnderline', 'maxW'],
  rel: ['color', 'width', 'dash', 'labelSize', 'labelColor', 'curve', 'routing', 'labelAt'],
  activation: ['fill', 'stroke', 'strokeWidth', 'dash', 'barW'],
  box: ['fill', 'fillStyle', 'stroke', 'strokeWidth', 'dash', 'text', 'labelSize', 'pad', 'titleGap'],
};

/** The stored key of a field (`pshape` → `shape`). */
export const fieldKey = (name: string): string => FIELD_DEFS[name]?.key ?? name;
