// Generated from styles/mermaid.style.json by tools/build-theme-data.mjs — do not edit; edit the JSON and run the tool.
import type { StyleFile } from '../types.js';

export const STYLE_MERMAID: StyleFile = {
  "id": "mermaid",
  "name": "Mermaid",
  "extends": "clean",
  "schemaVersion": 1,
  "description": "Mermaid's classic look: the element sizes, lines and colours of stock Mermaid (with the Mermaid Default theme, as Mermaid draws it).",
  "look": {
    "font": "\"trebuchet ms\", verdana, arial, sans-serif"
  },
  "flowchart": {
    "node": {
      "fill": "@mermaid-fill",
      "stroke": "@mermaid-border",
      "strokeWidth": 1,
      "text": "@mermaid-text",
      "fontSize": 16,
      "radius": 0,
      "stack": false,
      "minW": 0,
      "minH": 0,
      "padX": 15,
      "padY": 15
    },
    "group": {
      "fill": "@mermaid-cluster",
      "stroke": "@mermaid-cluster-border",
      "strokeWidth": 1,
      "radius": 0,
      "titleSize": 16,
      "titleColor": "@mermaid-text",
      "titleWeight": 400,
      "pad": 8,
      "padTop": 30
    },
    "edge": {
      "color": "@mermaid-line",
      "width": 2,
      "arrow": "filled",
      "labelSize": 16,
      "labelColor": "@mermaid-text"
    }
  },
  "sequence": {
    "participant": {
      "fill": "@mermaid-fill",
      "stroke": "@mermaid-border",
      "strokeWidth": 1,
      "radius": 3,
      "text": "@mermaid-text",
      "fontSize": 16,
      "minW": 150,
      "h": 65,
      "padX": 10
    },
    "lifeline": {
      "color": "@mermaid-lifeline",
      "width": 0.5
    },
    "message": {
      "color": "@mermaid-line",
      "width": 1.5,
      "labelSize": 16,
      "labelColor": "@mermaid-text"
    },
    "note": {
      "fill": "@mermaid-note",
      "stroke": "@mermaid-cluster-border",
      "strokeWidth": 1,
      "text": "@mermaid-text",
      "fontSize": 16
    },
    "activation": {
      "fill": "@mermaid-activation",
      "stroke": "@mermaid-border",
      "strokeWidth": 1
    },
    "block": {
      "labelColor": "@mermaid-text",
      "labelSize": 16
    },
    "box": {
      "labelSize": 16,
      "pad": 10,
      "padTop": 10
    }
  },
  "er": {
    "entity": {
      "fill": "@mermaid-fill",
      "stroke": "@mermaid-border",
      "strokeWidth": 1,
      "radius": 0,
      "text": "@mermaid-text",
      "attrColor": "@mermaid-text",
      "titleSize": 16,
      "attrSize": 16
    },
    "rel": {
      "color": "@mermaid-line",
      "width": 1,
      "labelColor": "@mermaid-text",
      "labelSize": 16
    }
  },
  "state": {
    "node": {
      "fill": "@mermaid-fill",
      "stroke": "@mermaid-border",
      "strokeWidth": 1,
      "radius": 5,
      "text": "@mermaid-text",
      "fontSize": 16
    },
    "composite": {
      "fill": "@paper",
      "stroke": "@mermaid-border",
      "strokeWidth": 1,
      "titleColor": "@mermaid-text",
      "titleSize": 16
    },
    "note": {
      "fill": "@mermaid-note",
      "stroke": "@mermaid-cluster-border",
      "text": "@mermaid-text",
      "fontSize": 16
    },
    "transition": {
      "color": "@mermaid-line",
      "width": 1,
      "labelColor": "@mermaid-text",
      "labelSize": 16
    },
    "start": {
      "fill": "@mermaid-line"
    },
    "end": {
      "fill": "@mermaid-line",
      "stroke": "@mermaid-line"
    }
  }
};
