// Generated from styles/clean.style.json by tools/build-theme-data.mjs — do not edit; edit the JSON and run the tool.
import type { StyleFile } from '../types.js';

export const STYLE_CLEAN: StyleFile = {
  "id": "clean",
  "name": "Clean",
  "schemaVersion": 1,
  "description": "The standard mmdx look: crisp lines and solid fills.",
  "look": {
    "font": "Roboto, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif",
    "handDrawn": 0,
    "fillStyle": "solid"
  },
  "canvas": {
    "pad": 16,
    "background": "@canvas"
  },
  "flowchart": {
    "pagePresets": {
      "whiteboard": {
        "label": "Whiteboard",
        "background": "@page"
      },
      "grid": {
        "label": "Grid paper",
        "background": "@page",
        "grid": "@grid"
      },
      "technical": {
        "label": "Technical — right angles",
        "background": "@page",
        "grid": "@grid",
        "routing": "orthogonal"
      },
      "slide": {
        "label": "Slide 16 : 9",
        "background": "@page",
        "ratio": "16:9",
        "pad": 40
      }
    },
    "node": {
      "fill": "@paper",
      "stroke": "@border",
      "strokeWidth": 1.6,
      "text": "@ink",
      "fontSize": 18,
      "fontWeight": 400,
      "radius": 10,
      "stack": false,
      "shape": "rect",
      "minW": 120,
      "minH": 56,
      "padX": 18,
      "padY": 12
    },
    "group": {
      "fill": "@mist",
      "stroke": "@silver",
      "strokeWidth": 1.2,
      "radius": 12,
      "stack": false,
      "titleSize": 14,
      "titleColor": "@title",
      "titleWeight": 600,
      "titleAlign": "center",
      "pad": 14,
      "padTop": 34
    },
    "edge": {
      "color": "@line",
      "width": 1.3,
      "dash": "",
      "arrow": "open",
      "labelSize": 12,
      "labelColor": null,
      "curve": 1
    }
  },
  "sequence": {
    "pagePresets": {
      "document": {
        "label": "Document",
        "background": "@page"
      },
      "compact": {
        "label": "Compact",
        "gap": 60,
        "rowH": 40
      },
      "spacious": {
        "label": "Spacious",
        "background": "@page",
        "gap": 140,
        "rowH": 64
      },
      "mirrored": {
        "label": "Participants top & bottom",
        "background": "@page",
        "mirror": true
      },
      "plain-blocks": {
        "label": "Blocks without kind tags",
        "background": "@page",
        "blockTags": false
      }
    },
    "participant": {
      "fill": "@paper",
      "stroke": "@border",
      "strokeWidth": 2.2,
      "radius": 16,
      "text": "@ink",
      "fontSize": 30,
      "fontWeight": 400,
      "minW": 300,
      "h": 86,
      "padX": 24,
      "shape": "box"
    },
    "lifeline": {
      "color": "@lifeline",
      "width": 2.2,
      "dash": "0.1 6"
    },
    "activation": {
      "fill": "@paper",
      "stroke": "@border",
      "strokeWidth": 2.4,
      "w": 14
    },
    "message": {
      "color": "@line",
      "width": 2.6,
      "arrow": "filled",
      "labelSize": 16,
      "labelColor": "@ink",
      "dash": "",
      "replyDash": "4 3",
      "labelOnLine": true
    },
    "note": {
      "fill": "@cream",
      "stroke": "@border",
      "strokeWidth": 1.4,
      "fontSize": 15,
      "text": "@ink",
      "radius": 4
    },
    "block": {
      "fill": "@pale-lime",
      "stroke": "@border",
      "strokeWidth": 2.6,
      "labelSize": 20,
      "labelColor": "@ink",
      "showTag": true,
      "radius": 0
    },
    "box": {
      "fill": "@smoke",
      "stroke": "@frame",
      "strokeWidth": 1.2,
      "labelSize": 16
    },
    "layout": {
      "gap": 90,
      "top": 30,
      "rowH": 52,
      "lineH": 1.35,
      "blockGapTop": 58,
      "blockGapBottom": 26,
      "blockPad": 12,
      "mirror": false,
      "margin": 26
    }
  },
  "er": {
    "pagePresets": {
      "whiteboard": {
        "label": "Whiteboard",
        "background": "@page"
      },
      "schema": {
        "label": "Schema — right angles",
        "background": "@page",
        "grid": "@grid",
        "routing": "orthogonal"
      },
      "slide": {
        "label": "Slide 16 : 9",
        "background": "@page",
        "ratio": "16:9",
        "pad": 40
      }
    },
    "entity": {
      "fill": "@mint",
      "stroke": "@border",
      "strokeWidth": 1.6,
      "radius": 18,
      "text": "@ink",
      "titleSize": 19,
      "titleWeight": 700,
      "attrSize": 18,
      "attrColor": "@ink",
      "mode": "compact",
      "showTypes": false,
      "showComments": true,
      "pkUnderline": false,
      "padX": 14,
      "padY": 12,
      "maxW": 330,
      "minW": 160
    },
    "rel": {
      "color": "@line",
      "width": 1,
      "dash": "6 4",
      "labelSize": 13,
      "labelColor": "@ink",
      "curve": 1,
      "labelAt": 0.18,
      "routing": "curved"
    }
  },
  "mindmap": {
    "pagePresets": {
      "both": {
        "label": "Both sides",
        "background": "@page",
        "mindLayout": "both"
      },
      "right": {
        "label": "To the right",
        "background": "@page",
        "mindLayout": "right"
      },
      "down": {
        "label": "Top down",
        "background": "@page",
        "mindLayout": "down"
      }
    },
    "root": {
      "fill": "@charcoal",
      "stroke": "@charcoal",
      "text": "@paper",
      "strokeWidth": 0,
      "fontSize": 20,
      "fontWeight": 600,
      "radius": 24,
      "padX": 26,
      "padY": 16,
      "shape": "rounded"
    },
    "node": {
      "text": "@ink",
      "fontSize": 16,
      "fontWeight": 400,
      "strokeWidth": 1.6,
      "radius": 10,
      "padX": 12,
      "padY": 8
    },
    "branch": {
      "width": 11
    },
    "sections": {
      "0": {
        "fill": "@sky",
        "text": "@ink",
        "color": "@azure"
      },
      "1": {
        "fill": "@peach",
        "text": "@ink",
        "color": "@rust"
      },
      "2": {
        "fill": "@mint",
        "text": "@ink",
        "color": "@jade"
      },
      "3": {
        "fill": "@lavender",
        "text": "@ink",
        "color": "@iris"
      },
      "4": {
        "fill": "@rose",
        "text": "@ink",
        "color": "@coral"
      },
      "5": {
        "fill": "@butter",
        "text": "@ink",
        "color": "@bronze"
      },
      "6": {
        "fill": "@sage",
        "text": "@ink",
        "color": "@emerald"
      },
      "7": {
        "fill": "@ice",
        "text": "@ink",
        "color": "@teal"
      },
      "8": {
        "fill": "@pink",
        "text": "@ink",
        "color": "@magenta"
      },
      "9": {
        "fill": "@pale-lime",
        "text": "@ink",
        "color": "@forest"
      },
      "10": {
        "fill": "@apricot",
        "text": "@ink",
        "color": "@brown"
      },
      "11": {
        "fill": "@violet",
        "text": "@ink",
        "color": "@red"
      }
    }
  },
  "state": {
    "pagePresets": {
      "whiteboard": {
        "label": "Whiteboard",
        "background": "@page"
      },
      "grid": {
        "label": "Grid paper",
        "background": "@page",
        "grid": "@grid"
      },
      "technical": {
        "label": "Technical — right angles",
        "background": "@page",
        "grid": "@grid",
        "routing": "orthogonal"
      },
      "colored": {
        "label": "Coloured composites",
        "background": "@page",
        "composites": "palette"
      }
    },
    "node": {
      "fill": "@paper",
      "stroke": "@border",
      "strokeWidth": 1.4,
      "text": "@ink",
      "fontSize": 15,
      "fontWeight": 400,
      "radius": 10,
      "stack": false,
      "shape": "rect",
      "minW": 64,
      "minH": 38,
      "padX": 14,
      "padY": 9
    },
    "start": {
      "fill": "@ink",
      "w": 14
    },
    "end": {
      "fill": "@paper",
      "stroke": "@ink",
      "strokeWidth": 1.6,
      "w": 18
    },
    "choice": {
      "fill": "@paper",
      "stroke": "@border",
      "strokeWidth": 1.4,
      "w": 28
    },
    "fork": {
      "fill": "@ink",
      "w": 70,
      "h": 7
    },
    "composite": {
      "fill": "@mist",
      "stroke": "@silver",
      "strokeWidth": 1.2,
      "radius": 12,
      "stack": false,
      "titleSize": 14,
      "titleColor": "@title",
      "titleWeight": 600,
      "titleAlign": "center",
      "pad": 16,
      "padTop": 34
    },
    "compositeColors": {
      "0": {
        "fill": "@pale-blue",
        "stroke": "@azure"
      },
      "1": {
        "fill": "@peach",
        "stroke": "@rust"
      },
      "2": {
        "fill": "@sage",
        "stroke": "@jade"
      },
      "3": {
        "fill": "@lavender",
        "stroke": "@iris"
      },
      "4": {
        "fill": "@pale-rose",
        "stroke": "@coral"
      },
      "5": {
        "fill": "@butter",
        "stroke": "@bronze"
      },
      "6": {
        "fill": "@ice",
        "stroke": "@teal"
      },
      "7": {
        "fill": "@pale-lime",
        "stroke": "@forest"
      }
    },
    "note": {
      "fill": "@cream",
      "stroke": "@ochre",
      "text": "@ink",
      "strokeWidth": 1,
      "fontSize": 13,
      "color": "@ochre"
    },
    "transition": {
      "color": "@line",
      "width": 1.3,
      "dash": "",
      "arrow": "filled",
      "labelSize": 12,
      "labelColor": null,
      "curve": 1
    }
  }
};
