// The er presets of mmdx 0.4 and earlier (Default Light's `er` section): themes and styles hold no presets since
// design 006, so a diagram naming one of these draws with the standard look until the Issues panel's fix writes the
// preset into it, as it was; the same for the page presets (`%%@ canvas {"preset": …}`). Frozen data, read only by
// those fixes.
import type { Presets } from '../../kind/types.js';
import type { PageSettings } from '../../meta/types.js';
import type { ItemKind } from '../../types.js';

export const LEGACY_PRESETS: Readonly<Partial<Record<ItemKind, Presets>>> = {
  "entity": {
    "mint": {
      "fill": "@mint"
    },
    "peach": {
      "fill": "@apricot"
    },
    "yellow": {
      "fill": "@butter"
    },
    "gold": {
      "fill": "@gold"
    },
    "sky": {
      "fill": "@cornflower"
    },
    "blue": {
      "fill": "@blue"
    },
    "lavender": {
      "fill": "@lavender"
    },
    "white": {
      "fill": "@paper"
    }
  },
  "rel": {
    "strong": {
      "width": 1.8
    },
    "muted": {
      "color": "@muted",
      "labelColor": "@slate"
    }
  },
  "group": {
    "lane": {
      "fill": "none",
      "stroke": "@frame",
      "strokeWidth": 1.6,
      "radius": 0,
      "titleSize": 22,
      "titleWeight": 400,
      "titleColor": "@ink",
      "pad": 24,
      "padTop": 70
    },
    "wrapper": {
      "fill": "@paper",
      "stroke": "@ink",
      "strokeWidth": 1.5,
      "radius": 14,
      "stack": true,
      "titleSize": 15,
      "titleWeight": 400,
      "titleColor": "@ink",
      "pad": 9,
      "padTop": 34
    },
    "proxy": {
      "fill": "@paper",
      "stroke": "@ink",
      "strokeWidth": 1.6,
      "radius": 18,
      "titleSize": 21,
      "titleWeight": 400,
      "titleColor": "@ink",
      "pad": 14,
      "padTop": 76
    },
    "frame": {
      "fill": "@paper",
      "stroke": "@ink",
      "strokeWidth": 1.5,
      "radius": 14,
      "titleSize": 0,
      "pad": 12,
      "padTop": 14
    },
    "bundle": {
      "fill": "transparent",
      "stroke": "none",
      "strokeWidth": 0,
      "radius": 0,
      "titleSize": 0,
      "pad": 4,
      "padTop": 4,
      "stack": false
    },
    "box": {}
  }
};

/** The built-in attribute looks of mmdx 0.4 and earlier (`attrs.<name>.preset`): the fix writes them as the attribute's own keys. */
export const LEGACY_ATTR_LOOKS: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  key: { bold: true, underline: true },
  foreign: { italic: true, color: '@blue' },
  important: { bold: true, color: '@red' },
  muted: { color: '@grey' },
  note: { italic: true, color: '@slate' },
};

/** The page presets (their background and grid as the role colours they were in each theme). */
export const LEGACY_PAGE_PRESETS: Readonly<Record<string, PageSettings>> = {
  "whiteboard": {
    "background": "@page"
  },
  "schema": {
    "background": "@page",
    "grid": "@grid",
    "routing": "orthogonal"
  },
  "slide": {
    "background": "@page",
    "ratio": "16:9",
    "pad": 40
  }
};
