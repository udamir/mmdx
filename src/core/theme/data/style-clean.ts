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
    "nodePresets": {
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
    "groupPresets": {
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
        "stroke": "@border",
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
        "stroke": "@border",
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
        "stroke": "@border",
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
      "color": "@line",
      "width": 1.3,
      "dash": "",
      "arrow": "open",
      "labelSize": 12,
      "labelColor": null,
      "curve": 1
    },
    "edgePresets": {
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
    "participantPresets": {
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
    "activationPresets": {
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
    "messagePresets": {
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
    "note": {
      "fill": "@cream",
      "stroke": "@border",
      "strokeWidth": 1.4,
      "fontSize": 15,
      "text": "@ink",
      "radius": 4
    },
    "notePresets": {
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
    "blockPresets": {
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
    "box": {
      "fill": "@smoke",
      "stroke": "@frame",
      "strokeWidth": 1.2,
      "labelSize": 16
    },
    "boxPresets": {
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
    "entityPresets": {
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
      "color": "@line",
      "width": 1,
      "dash": "6 4",
      "labelSize": 13,
      "labelColor": "@ink",
      "curve": 1,
      "labelAt": 0.18,
      "routing": "curved"
    },
    "relPresets": {
      "strong": {
        "width": 1.8
      },
      "muted": {
        "color": "@muted",
        "labelColor": "@slate"
      }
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
    },
    "nodePresets": {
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
    "nodePresets": {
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
    "compositePresets": {
      "plain": {
        "fill": "@paper",
        "stroke": "@border"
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
    "notePresets": {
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
    },
    "transition": {
      "color": "@line",
      "width": 1.3,
      "dash": "",
      "arrow": "filled",
      "labelSize": 12,
      "labelColor": null,
      "curve": 1
    },
    "transitionPresets": {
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
    }
  }
};
