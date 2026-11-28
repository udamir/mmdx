// The sequence presets of mmdx 0.4 and earlier (Default Light's `sequence` section): themes and styles hold no presets since
// design 006, so a diagram naming one of these draws with the standard look until the Issues panel's fix writes the
// preset into it, as it was. Frozen data, read only by that fix.
import type { Presets } from '../../kind/types.js';
import type { ItemKind } from '../../types.js';

export const LEGACY_PRESETS: Readonly<Partial<Record<ItemKind, Presets>>> = {
  "participant": {
    "blue": {
      "fill": "@sky"
    },
    "green": {
      "fill": "@sage"
    },
    "yellow": {
      "fill": "@cream"
    },
    "pink": {
      "fill": "@pink"
    }
  },
  "message": {
    "big": {
      "labelSize": 20
    },
    "async": {
      "dash": "8 5"
    },
    "error": {
      "color": "@red",
      "labelColor": "@red"
    }
  },
  "block": {
    "blue": {
      "fill": "@pale-blue"
    },
    "rose": {
      "fill": "@pale-rose"
    },
    "none": {
      "fill": "none"
    }
  },
  "activation": {
    "accent": {
      "fill": "@lime"
    },
    "info": {
      "fill": "@pale-blue",
      "stroke": "@blue"
    },
    "error": {
      "fill": "@pale-rose",
      "stroke": "@red"
    },
    "async": {
      "dash": "6 4"
    }
  },
  "box": {
    "blue": {
      "fill": "@pale-blue",
      "stroke": "@blue"
    },
    "green": {
      "fill": "@sage"
    },
    "rose": {
      "fill": "@pale-rose",
      "stroke": "@red"
    },
    "outline": {
      "fill": "none",
      "dash": "6 4"
    }
  },
  "note": {
    "info": {
      "fill": "@pale-blue",
      "stroke": "@blue"
    },
    "warning": {
      "fill": "@gold"
    },
    "error": {
      "fill": "@pale-rose",
      "stroke": "@red",
      "text": "@red"
    },
    "plain": {
      "fill": "@paper",
      "dash": "4 3"
    }
  }
};
