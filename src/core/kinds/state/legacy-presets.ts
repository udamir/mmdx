// The state presets of mmdx 0.4 and earlier (Default Light's `state` section): themes and styles hold no presets since
// design 006, so a diagram naming one of these draws with the standard look until the Issues panel's fix writes the
// preset into it, as it was. Frozen data, read only by that fix.
import type { Presets } from '../../kind/types.js';
import type { ItemKind } from '../../types.js';

export const LEGACY_PRESETS: Readonly<Partial<Record<ItemKind, Presets>>> = {
  "node": {
    "active": {
      "fill": "@sky",
      "stroke": "@azure"
    },
    "done": {
      "fill": "@sage",
      "stroke": "@emerald"
    },
    "waiting": {
      "fill": "@butter",
      "stroke": "@bronze"
    },
    "error": {
      "fill": "@rose",
      "stroke": "@red"
    },
    "idle": {
      "fill": "@smoke",
      "stroke": "@silver",
      "text": "@slate"
    },
    "highlight": {
      "strokeWidth": 2.6,
      "fontWeight": 600
    }
  },
  "group": {
    "plain": {
      "fill": "@paper",
      "stroke": "@ink"
    },
    "tinted": {
      "fill": "@pale-blue",
      "stroke": "@cornflower"
    },
    "lane": {
      "fill": "none",
      "stroke": "@frame",
      "strokeWidth": 1.4,
      "dash": "6 4",
      "radius": 6
    }
  },
  "edge": {
    "success": {
      "color": "@emerald"
    },
    "error": {
      "color": "@red"
    },
    "async": {
      "dash": "6 4"
    },
    "strong": {
      "width": 2.4
    }
  },
  "note": {
    "info": {
      "fill": "@ice",
      "stroke": "@teal",
      "color": "@teal"
    },
    "warning": {
      "fill": "@pale-rose",
      "stroke": "@red",
      "color": "@red"
    }
  }
};
