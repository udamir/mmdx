// ER presets (T11), apart from the renderer so the editor's base chunk (the attribute look of the table editor and
// Properties) and the ops kind do not load it: the diagram's own entity, relationship and subgraph presets (design 006:
// the only ones), the preset an item is drawn with (its metadata's, else the first of its Mermaid classes that names
// one, as the flowchart does), and an attribute's highlight.
import type { AttrHighlight, DiagramMeta } from '../../meta/types.js';
import type { Entity, ErGroup, ErRel } from '../../model.js';
import type { StyleProps } from '../../style.js';
import { presetOf, presets } from '../../render/common.js';
import { ownPreset } from '../../render/graph-kit.js';

export interface ErPresets {
  entity: Record<string, StyleProps>;
  rel: Record<string, StyleProps>;
  /** Subgraph frames (an ER subgraph is drawn as a flowchart subgraph). */
  group: Record<string, StyleProps>;
}

export function erPresets(meta: DiagramMeta): ErPresets {
  return { entity: presets(meta.styles['entity']), rel: presets(meta.styles['rel']), group: presets(meta.styles['group']) };
}


/** The preset an entity is drawn with: its metadata's, else the first of its classes that names a preset ('' for none). */
export const entityPreset = (e: Entity, meta: DiagramMeta, P: ErPresets): string => ownPreset(meta.entities?.[e.id]) || (e.classes.find((c) => presetOf(P.entity, c)) ?? '');

/** The preset a subgraph is drawn with: its metadata's, else a class naming one ('' for none). */
export const erGroupPreset = (g: ErGroup, meta: DiagramMeta, P: ErPresets): string => ownPreset(meta.groups?.[g.id]) || (g.classes.find((c) => presetOf(P.group, c)) ?? '');

export const relPreset = (r: ErRel, meta: DiagramMeta): string => ownPreset(meta.rels?.[r.id]);

/**
 * An attribute's look (or the title's, `__title`): its own highlight keys. Attributes have no presets (design 006):
 * an old file's `preset` is ignored (the Issues panel lists it).
 */
export function attrLook(hl: Readonly<Record<string, AttrHighlight>> | undefined, name: string): AttrHighlight {
  const { preset: _old, ...own } = highlight((hl ?? {}) as Record<string, AttrHighlight>, name);
  return own;
}

/** Highlight of an attribute (or `__title`): colour, bold, underline. */
export function highlight(hl: Record<string, AttrHighlight>, name: string): AttrHighlight {
  return Object.prototype.hasOwnProperty.call(hl, name) && hl[name] && typeof hl[name] === 'object' ? hl[name] : {};
}
