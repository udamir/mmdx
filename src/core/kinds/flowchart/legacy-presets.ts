// The flowchart presets of mmdx 0.4 and earlier (Default Light's `flowchart` section): themes and styles hold no presets since
// design 006, so a diagram naming one of these draws with the standard look until the Issues panel's fix writes the
// preset into it, as it was; the same for the page presets (`%%@ canvas {"preset": …}`). Frozen data, read only by
// those fixes.
import type { Presets } from '../../kind/types.js';
import type { PageSettings } from '../../meta/types.js';
import type { ItemKind } from '../../types.js';

export const LEGACY_PRESETS: Readonly<Partial<Record<ItemKind, Presets>>> = {
  "node": {
    "client": {
      "fill": "@paper",
      "stack": true
    },
    "ui": {
      "fill": "@peach",
      "stack": true
    },
    "core": {
      "fill": "@lime",
      "stack": true
    },
    "analytics": {
      "fill": "@lilac",
      "stack": true
    },
    "worker": {
      "fill": "@ice",
      "stack": true
    },
    "domain": {
      "fill": "@pink",
      "stack": true
    },
    "api": {
      "fill": "@sky",
      "stack": true
    },
    "storage": {
      "fill": "@green",
      "stack": true
    },
    "legacy": {
      "fill": "@sage",
      "stack": true
    },
    "service": {
      "fill": "@cream",
      "stack": true
    },
    "gateway": {
      "fill": "@sand"
    },
    "external": {
      "fill": "@grey",
      "text": "@charcoal",
      "stack": true
    },
    "security": {
      "fill": "@rose",
      "stack": true
    },
    "sandbox": {
      "fill": "@orange",
      "stroke": "@rust"
    },
    "infra": {
      "fill": "@ochre",
      "stroke": "@bronze"
    },
    "metrics": {
      "fill": "@moss",
      "stroke": "@forest"
    },
    "plain": {
      "fill": "@paper"
    },
    "db": {
      "shape": "cylinder",
      "fill": "@paper",
      "fontSize": 12,
      "minW": 56,
      "minH": 44,
      "padX": 6,
      "padY": 4,
      "strokeWidth": 1.3
    },
    "event-bus": {
      "shape": "hcyl",
      "fill": "@violet",
      "fontSize": 11,
      "minW": 130,
      "minH": 54,
      "strokeWidth": 1.3
    },
    "data-bus": {
      "shape": "hcyl",
      "fill": "@rose",
      "fontSize": 11,
      "minW": 130,
      "minH": 54,
      "strokeWidth": 1.3
    },
    "queue": {
      "shape": "rounded",
      "fill": "@sage",
      "fontSize": 11,
      "minW": 80,
      "minH": 30,
      "radius": 4,
      "padY": 4
    },
    "decision": {
      "shape": "diamond",
      "fill": "@cream"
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
  },
  "edge": {
    "sync": {
      "color": "@line",
      "dash": "6 4",
      "arrow": "filled"
    },
    "rest": {
      "color": "@line",
      "dash": "6 4",
      "arrow": "filled"
    },
    "write": {
      "color": "@emerald"
    },
    "read": {
      "color": "@azure"
    },
    "alert": {
      "color": "@red"
    },
    "logs": {
      "color": "@brown"
    },
    "grpc": {
      "color": "@teal"
    },
    "grpc-alt": {
      "color": "@magenta"
    },
    "stream": {
      "color": "@coral",
      "dash": "1.5 4",
      "arrow": "filled",
      "width": 1.5
    },
    "event": {
      "color": "@iris",
      "dash": "1.5 4",
      "arrow": "filled",
      "width": 1.6
    },
    "mq": {
      "color": "@jade",
      "dash": "1.5 4",
      "arrow": "filled",
      "width": 1.6
    },
    "strong": {
      "color": "@line",
      "width": 2.4,
      "arrow": "filled"
    }
  }
};

/** The page presets (their background and grid as the role colours they were in each theme). */
export const LEGACY_PAGE_PRESETS: Readonly<Record<string, PageSettings>> = {
  "whiteboard": {
    "background": "@page"
  },
  "grid": {
    "background": "@page",
    "grid": "@grid"
  },
  "technical": {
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
