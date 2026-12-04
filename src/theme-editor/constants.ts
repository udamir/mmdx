// Fixed data of the theme and style editors: fonts and the sample diagrams of the preview.
import { DIAGRAM_TYPES, kindInfo } from '../core/kinds/info.js';
import { registerExtendedShapes } from '../core/extras.js';
import type { BuiltinType, DiagramType } from '../core/types.js';
import { kindUi } from '../ui/diagram/kind-ui.js';
import { FONTS as STYLE_FONTS } from '../ui/diagram/fonts.js';
import type { ThemeSamples } from './types.js';
import { isObj } from './util.js';

// the previews draw every catalogue shape, icons and rich labels: the geometry and the media kit, registered statically
registerExtendedShapes();

/** A theme's font: the style pickers' fonts (one table, ui/fonts.ts, B25) without "the theme's font". */
export const FONTS: readonly (readonly [string, string])[] = STYLE_FONTS.filter(([v]) => v !== '');

const DEFAULT_SAMPLES: Readonly<Record<BuiltinType, string>> = {
  flowchart: `flowchart LR
  user(["User"]) -->|HTTPS| api["API gateway"]
  api --> auth["Auth"]
  api --> orders["Orders"]
  orders --> db[("Orders DB")]
  orders -.->|events| bus{{"Queue"}}`,
  sequence: `sequenceDiagram
  participant C as Client
  participant S as Server
  participant D as Storage
  C->>+S: Request
  Note over S: validate
  loop retry
    S->>D: Read
    D-->>S: Data
  end
  S-->>-C: Response`,
  er: `erDiagram
  CUSTOMER ||--o{ ORDER : places
  ORDER ||--|{ LINE : contains
  CUSTOMER {
    string id PK
    string name
  }
  ORDER {
    string id PK
    string customer FK
  }
  LINE {
    string order FK
    int qty
  }`,
  state: `stateDiagram-v2
  [*] --> Cart
  Cart --> Paid : approved
  Cart --> Failed : declined
  Failed --> Cart : retry
  Paid --> Shipped
  Shipped --> [*]
  note right of Failed : card declined`,
  mindmap: `mindmap
  root((Product))
    Goals
      Growth
      Onboarding
    Research
      Interviews
      Surveys
    Launch
      Beta
      Press
    Risks
      Scope`,
};

/** A type's sample: the built-in types' above, a kind plugin's from its KindUi, else its starter source. */
export const defaultSample = (type: DiagramType): string =>
  (Object.hasOwn(DEFAULT_SAMPLES, type) ? DEFAULT_SAMPLES[type as BuiltinType] : undefined) ?? kindUi(type).sample ?? kindInfo(type)?.starter ?? '';
export const TYPES: readonly DiagramType[] = DIAGRAM_TYPES;

/** The `samples` attribute of both editors: JSON per diagram type (not JSON is ignored). */
export function parseSamples(v: string | null): ThemeSamples | undefined {
  try {
    const s = JSON.parse(v ?? '') as unknown;
    if (!isObj(s)) return undefined;
    const out: ThemeSamples = {};
    for (const k of TYPES) if (typeof s[k] === 'string') out[k] = s[k] as string;
    return out;
  } catch {
    return undefined;
  }
}
