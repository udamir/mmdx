// Flowchart presets (prototype render/flowchart.js): the diagram's own node, group and edge presets (design 006: the
// only ones), which preset an item uses, and an edge's metadata (under its own id, or the `from->to` it had before).
// Apart from the renderer, so the portable export and the editor's base chunk read them without loading it (T06).
import type { DiagramMeta, ItemMeta } from '../../meta/types.js';
import type { FlowEdge, FlowGroup, FlowNode } from '../../model.js';
import type { StyleProps } from '../../style.js';
import { presetOf, presets } from '../../render/common.js';

export interface FlowPresets {
  node: Record<string, StyleProps>;
  group: Record<string, StyleProps>;
  edge: Record<string, StyleProps>;
}

export function flowPresets(meta: DiagramMeta): FlowPresets {
  return { node: presets(meta.styles['node']), group: presets(meta.styles['group']), edge: presets(meta.styles['edge']) };
}

/** Which shape a node preset belongs to (theme editor / preset pickers): its "shape", else "for", else rectangle. */
export { presetShape } from '../../render/common.js';

export function nodePreset(n: FlowNode, meta: DiagramMeta, P: FlowPresets): string {
  const m = meta.nodes?.[n.id];
  if (typeof m?.preset === 'string' && m.preset) return m.preset;
  return n.classes.find((c) => presetOf(P.node, c)) ?? '';
}

/**
 * An edge's metadata: under its id; an edge given its own id in the code (`e1@-->`) still reads what was written under
 * `from->to` before (T06: the remap is one-way, the ops kind moves it on the next code change).
 */
export const edgeMeta = (e: FlowEdge, meta: DiagramMeta): ItemMeta | undefined => meta.edges?.[e.id] ?? (e.key !== undefined ? meta.edges?.[e.key] : undefined);

export function edgePreset(e: FlowEdge, meta: DiagramMeta): string {
  const m = edgeMeta(e, meta);
  return typeof m?.preset === 'string' && m.preset ? m.preset : '';
}

export function groupPreset(g: FlowGroup, meta: DiagramMeta, P: FlowPresets): string {
  const m = meta.groups?.[g.id];
  if (typeof m?.preset === 'string' && m.preset) return m.preset;
  return (g.classes ?? []).find((c) => presetOf(P.group, c)) ?? '';
}
