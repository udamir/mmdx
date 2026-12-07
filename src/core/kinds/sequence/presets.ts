// Sequence presets, apart from the renderer so the ops kind (and with it the editor's base chunk) does not load it
// (P15): the diagram's own presets of each sequence item (design 006: the only ones).
import type { DiagramMeta } from '../../meta/types.js';
import type { StyleProps } from '../../style.js';
import { presets } from '../../render/common.js';

export interface SeqPresets {
  participant: Record<string, StyleProps>;
  message: Record<string, StyleProps>;
  block: Record<string, StyleProps>;
  activation: Record<string, StyleProps>;
  box: Record<string, StyleProps>;
  note: Record<string, StyleProps>;
}

export function seqPresets(meta: DiagramMeta): SeqPresets {
  const own = (k: string): Record<string, StyleProps> => presets(meta.styles[k]);
  return { participant: own('participant'), message: own('message'), block: own('block'), activation: own('activation'), box: own('box'), note: own('note') };
}
