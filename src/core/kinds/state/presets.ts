// State diagram presets (T09), apart from the renderer so the ops kind and the editor do not load it: the diagram's own
// `style.<kind>` presets (design 006: the only ones), and the preset an item is drawn with — its metadata's, else the
// first of its classes that names a preset (`:::preset`, `class a preset`), as the flowchart does.
import type { DiagramMeta } from '../../meta/types.js';
import type { StateEdge, StateGroup, StateNode, StateNote } from '../../model.js';
import type { StyleProps } from '../../style.js';
import { presetOf, presets } from '../../render/common.js';
import { ownPreset } from '../../render/graph-kit.js';

export interface StatePresets {
  node: Record<string, StyleProps>;
  group: Record<string, StyleProps>;
  edge: Record<string, StyleProps>;
  note: Record<string, StyleProps>;
}

export const statePresets = (meta: DiagramMeta): StatePresets => ({
  node: presets(meta.styles['node']),
  group: presets(meta.styles['group']),
  edge: presets(meta.styles['edge']),
  note: presets(meta.styles['note']),
});


/** The preset a state is drawn with ('' for none). */
export const stateNodePreset = (n: StateNode, meta: DiagramMeta, P: StatePresets): string => ownPreset(meta.nodes?.[n.id]) || (n.classes.find((c) => presetOf(P.node, c)) ?? '');

/** The preset a composite is drawn with ('' for none). */
export const stateGroupPreset = (g: StateGroup, meta: DiagramMeta, P: StatePresets): string => ownPreset(meta.groups?.[g.id]) || (g.classes.find((c) => presetOf(P.group, c)) ?? '');

export const stateEdgePreset = (e: StateEdge, meta: DiagramMeta): string => ownPreset(meta.edges?.[e.id]);
export const stateNotePreset = (n: StateNote, meta: DiagramMeta): string => ownPreset(meta.notes?.[n.id]);
