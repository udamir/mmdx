// The mindmap presets of mmdx 0.4 and earlier (Default Light's `mindmap` section): themes and styles hold no presets since
// design 006, so a diagram naming one of these draws with the standard look until the Issues panel's fix writes the
// preset into it, as it was. Frozen data, read only by that fix.
import type { Presets } from '../../kind/types.js';
import type { ItemKind } from '../../types.js';

export const LEGACY_PRESETS: Readonly<Partial<Record<ItemKind, Presets>>> = {
  "node": {
    "idea": {
      "fill": "@cream",
      "stroke": "@bronze"
    },
    "urgent": {
      "fill": "@rose",
      "stroke": "@red",
      "fontWeight": 600
    },
    "done": {
      "fill": "@sage",
      "stroke": "@emerald"
    },
    "question": {
      "fill": "@ice",
      "stroke": "@teal",
      "shape": "cloud"
    },
    "muted": {
      "text": "@slate",
      "color": "@silver"
    },
    "plain": {
      "fill": "@paper",
      "stroke": "@frame"
    }
  }
};
