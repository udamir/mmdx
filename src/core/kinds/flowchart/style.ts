// The style layers mmdx puts under a flowchart item's Mermaid classes and `style` statements, the style first: its
// default of the item type (design 006: one for every shape), the diagram's `_base` and the item's preset. One definition for the renderer
// and the portable export, so the exported Mermaid looks like the picture (B14).
import { str } from '../../render/graph-kit.js';
import type { DiagramMeta, ItemMeta } from '../../meta/types.js';
import type { FlowNode } from '../../model.js';
import { shapeDef } from '../../shapes/registry.js';
import type { StyleProps } from '../../style.js';
import type { ResolvedTheme } from '../../theme/types.js';
import { baseStyle, presetOf } from '../../render/common.js';
import type { FlowPresets } from './presets.js';

type Layer = StyleProps | object | undefined;
type Flow = ResolvedTheme['flowchart'];


/** The catalogue shape a node is drawn as: its metadata's, its code's, else the style's (never a preset's, design 006). */
export const flowNodeShape = (n: FlowNode, nm: ItemMeta, F: Flow): string => shapeDef(str(nm.shape) || (n.shape !== 'rect' ? n.shape : F.node.shape || 'rect')).id;

/** A node's layers: the style's node, `_base`, the preset. */
export const nodeStyleLayers = (T: ResolvedTheme, meta: DiagramMeta, P: FlowPresets, preset: string): Layer[] => [
  T.flowchart.node, baseStyle(meta, 'node'), presetOf(P.node, preset),
];

/** A subgraph's layers: theme group, `_base`, the preset. */
export const groupStyleLayers = (T: ResolvedTheme, meta: DiagramMeta, P: FlowPresets, preset: string): Layer[] => [
  T.flowchart.group, baseStyle(meta, 'group'), presetOf(P.group, preset),
];

/** An edge's layers: theme edge, `_base`, the preset. */
export const edgeStyleLayers = (T: ResolvedTheme, meta: DiagramMeta, P: FlowPresets, preset: string): Layer[] => [
  T.flowchart.edge, baseStyle(meta, 'edge'), presetOf(P.edge, preset),
];
