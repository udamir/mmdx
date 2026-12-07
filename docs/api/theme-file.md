# Theme file

mmdx draws a diagram with two JSON files: a **theme** (`*.theme.json`), which holds only colours — a palette with a few role colours — and a **style** (`*.style.json`), which defines how the standard items of every diagram type look and refers to colours only by their palette names. The host picks the theme (and its light / dark counterpart); the diagram picks its style (`%%@ canvas {"style": …}`, Clean by default). Neither file holds presets: a preset is the diagram's own (see [Presets](#presets)). Both files are validated when they are registered or saved: invalid values are dropped with a diagnostic.

```json
{
  "id": "ocean",
  "name": "Ocean",
  "extends": "default-light",
  "appearance": "light",
  "counterpart": "ocean-dark",
  "schemaVersion": 2,
  "palette": { "sky": "#cfe8ff", "ink": "#0b2545", "border": "#0b2545", "canvas": "#f4f9ff" }
}
```

Register a theme with [`registerThemes`](/api/configuration#registerthemes), serve a set of theme files through a manifest and [`fetchThemeSource`](/api/adapters#fetchthemesource), or edit themes in [`<mmdx-theme-editor>`](/components/theme-editor). Styles are registered with [`registerStyles`](/api/configuration#registerstyles) or a [`StyleSource`](/api/adapters#styles), or edited in [`<mmdx-style-editor>`](/components/style-editor). The guide is at [Themes](/guide/themes).

## Top-level keys

The keys of a theme file:

| Key | Type | Holds |
|---|---|---|
| `id` | `string` | Required. The theme's id; hosts refer to the theme by it |
| `name` | `string` | Display name (the id when omitted) |
| `extends` | `string` | Id of the theme this one builds on (`default-light` when omitted) |
| `appearance` | `'light' \| 'dark'` | The kind of page the theme draws on (inherited through `extends`) |
| `counterpart` | `string` | Id of the linked theme of the other appearance |
| `schemaVersion` | `number` | Version of the theme file format (current: `2`) |
| `palette` | `Record<string, string>` | Named colours, referenced as `@name`, including the [role colours](#role-colours) |
| `description` | `string` | A line about the theme (at most 2000 characters) |
| `source` | `string` | Where a generated theme comes from, its scheme and licence (at most 2000 characters) |

Any other key — the `flowchart`, `sequence`, `er`, `mindmap`, `state`, `canvas` and `font` of earlier theme files among them — is reported (`theme.not-colour`, warning) and ignored: how items look is the style's.

### `id`

A non-empty string of at most 100 characters without control characters. A file without a valid `id`, or one that is not a JSON object, is rejected as a whole (`theme.missing-id`, `theme.not-object`). Registering a file whose id is already registered replaces that theme. Earlier ids of the built-in themes are still accepted and mapped wherever a theme id is read (`id`, `extends`, `counterpart`, a host's `theme` attribute):

| Earlier id | Current id |
|---|---|
| `baseline`, `studio` | `default-light` |
| `studio-dark` | `default-dark` |

### `name`

A string of at most 200 characters; control characters are removed. The name is not inherited: a theme without one is listed under its id.

### `extends`

The id of the parent theme, a string of at most 200 characters (control characters removed, earlier built-in ids mapped). It defaults to `default-light`. The base theme `default-light` never extends anything. See [Inheritance](#inheritance) for how the chain is merged.

### `appearance`

`"light"` or `"dark"`: the kind of page the theme draws on. It is inherited through `extends`, so a dark theme that extends `default-light` must set `"dark"` itself. A theme source lists themes from the file alone (not through `extends`), so set `appearance` in every file you serve.

### `counterpart`

The id of the theme of the same family with the other appearance (`github-light` ↔ `github-dark`). It must match `[\w.-]{1,100}` and may not be the theme's own id, otherwise it is dropped (`not a theme id`). When the UI switches between light and dark, a diagram is shown in its theme's counterpart; `theme-dark="auto"` uses it too. The link is the theme's own: it is never inherited through `extends`. When a theme has no usable link, the theme that links to it is used, else the house theme of that appearance (`default-light` or `default-dark`). Links should be mutual and point to a theme of the other appearance.

### `schemaVersion`

An integer, at least 1. The current version is 2. A version-1 file (or one without `schemaVersion`) loads the same way: its palette is kept and its other sections are reported and ignored. A file with a higher version loads with an info diagnostic (`theme.newer-version`). See [`migrateTheme`](#migratetheme).

### `palette`

Named colours that `@name` references resolve to. Names match `[\w-]+` (`pale-blue`, `sky`); values are colour literals only (see [Colour values](#colour-values)), `rgba()` included: a palette entry cannot be a reference. Invalid entries are dropped one by one (`palette.<name>`). Palettes merge through `extends` name by name, so a theme that changes one colour lists only that one.

Every theme should define the names the built-in styles use. A name a theme lacks falls back to the base theme's colour.

::: details Palette names of Default Light
`paper`, `ink`, `line`, `charcoal`, `title`, `slate`, `grey`, `muted`, `frame`, `silver`, `smoke`, `mist`, `cream`, `butter`, `gold`, `sand`, `peach`, `apricot`, `orange`, `ochre`, `lime`, `pale-lime`, `green`, `moss`, `sage`, `mint`, `ice`, `sky`, `cornflower`, `pale-blue`, `blue`, `violet`, `lilac`, `lavender`, `pink`, `rose`, `pale-rose`, `red`, `coral`, `rust`, `brown`, `bronze`, `emerald`, `jade`, `forest`, `teal`, `azure`, `iris`, `magenta`; the roles `page`, `grid`, `border`, `lifeline` (`canvas` is not set); and the Mermaid colours `mermaid-fill`, `mermaid-border`, `mermaid-text`, `mermaid-line`, `mermaid-cluster`, `mermaid-cluster-border`, `mermaid-note`, `mermaid-lifeline`, `mermaid-activation`.

`paper` has a special role: it is the colour behind label halos and inside markers when the page background is transparent.
:::

### Role colours

Some palette names are not hues but roles: the styles draw with them, and every theme sets them for its own page (`PALETTE_ROLES` in `@mmdx/studio/core`).

| Role | Colours | Default Light |
|---|---|---|
| `page` | The page background the page settings offer (the page toolbar's page colour) | `#ffffff` |
| `canvas` | The default background of every diagram (the styles' `canvas.background`) | not set: no background |
| `grid` | The page grid lines | `rgba(0,0,0,0.05)` |
| `border` | The outlines of nodes, participants, activations, notes, blocks, tables and choices | `#1f1f1f` |
| `lifeline` | Sequence lifelines | `#1f1f1f` |

Outlines and lifelines carry meaning, so give `border` and `lifeline` at least 3:1 contrast with `page` (WCAG, graphics); the built-in themes do.

The Mermaid colours (`mermaid-fill`, `mermaid-border`, `mermaid-text`, `mermaid-line`, `mermaid-cluster`, `mermaid-cluster-border`, `mermaid-note`, `mermaid-lifeline`, `mermaid-activation`) are what the built-in Mermaid style draws with; Default Light's palette holds stock Mermaid's colours and Default Dark's holds Mermaid Dark's, so every theme has them (a dark theme that extends Default Dark gets the dark ones), and the Mermaid Default and Mermaid Dark themes set them to stock Mermaid's colours. The colour pickers do not offer the role names (the page toolbar's `page` aside) or the Mermaid colours, and a colour a user picks is never stored relative to one of them, since they follow the page, not a hue.

## Colours

### Colour values

Every colour key (`fill`, `stroke`, `text`, `color`, `labelColor`, `titleColor`, `attrColor`, `background`, `border`, `grid`) takes a colour literal or a palette reference. In a style, colour values should be palette references or `none` / `transparent`: a literal colour is the same in every theme (see [Style validation](#style-validation)).

| Form | Example | Meaning |
|---|---|---|
| Hex | `#5d9cf0`, `#fff`, `#5d9cf080` | 3, 4, 6 or 8 hex digits |
| Function | `rgb(0,0,0)`, `rgba(0,0,0,0.05)`, `hsl(210 50% 40%)` | `rgb()`, `rgba()`, `hsl()`, `hsla()` with numbers only |
| Name | `red`, `transparent`, `none`, `currentColor` | Any CSS colour name, `none`, `transparent`, `currentColor` |
| Reference | `@sky` | The palette colour `sky` of the theme in use |
| Shifted reference | `@sky~+12,-5,+8`, `@sand~=349.3,+53.5,-5.7` | The palette colour shifted in hue, saturation and lightness |

A colour value is at most 64 characters. `labelColor` may also be `null`: no own colour, the label follows the line.

### `@name`

A reference names a palette colour; each theme has its own version of it, so a diagram restyles itself when its theme changes. References are resolved when a theme is composed with a style and when a diagram renders.

### `@name~h,s,l`

A shifted reference is a palette colour plus a shift, so that a custom colour follows other themes: each theme applies the same shift to its own version of the colour. The grammar is `@name~H,S,L`:

| Part | Form | Meaning |
|---|---|---|
| `H` | `+12`, `-30`, `12` | Hue shift in degrees, added to the palette colour's hue (wraps around 360) |
| `H` | `=210` | Absolute hue in degrees, used as is (written for greys, whose hue means nothing) |
| `S` | `+10`, `-5.5` | Saturation shift in percentage points, added; the result is clamped to 0–100 |
| `L` | `+8`, `-12` | Lightness shift in percentage points, added; the result is clamped to 0–100 |

The sign is optional (`+` when omitted) and decimals are allowed; there are no units. The result is a hex colour. A shift applies only when the palette colour is a 3- or 6-digit hex colour; any other palette colour is used without the shift.

[`relativeColor`](/api/core#relativecolor) writes these references: it picks the nearest palette colour and encodes the difference (`@name` when it is exact), rounded to one decimal; for a grey palette colour (saturation below 6 %) it writes the absolute hue `=h`. The role names and the Mermaid colours are never picked. [`resolveColor`](/api/core#resolvecolor) turns a reference back into a colour.

### Resolution

A reference is looked up in the theme's palette (inherited names included), then in the base theme's palette. When a diagram renders, names from the diagram's own palette (`%%@ style.palette <name> {"color": …}`) come between the two: a diagram can add names, but not override the theme's. A name found nowhere resolves to the bare name (`@red` → `red`), which is kept only when it is a CSS colour name; anything else that does not end up as a colour literal is dropped, and the style of the layer below applies.

## Style file

A style is how the standard items of every diagram type look: a `look` for every type, the page defaults and one section per diagram type with one default per item type. Colours are palette names, so every theme recolours the same style. Only the base style Clean defines everything; other styles `extend` it and store only what they change. Sketch, for example, is:

```json
{
  "id": "sketch",
  "name": "Sketch",
  "extends": "clean",
  "schemaVersion": 1,
  "description": "Clean, drawn by hand: wobbly lines and hatched fills.",
  "look": { "handDrawn": 60, "fillStyle": "hachure" },
  "mindmap": { "root": { "strokeWidth": 2 } }
}
```

A style of your own may change any item type:

```json
{
  "id": "house",
  "name": "House",
  "extends": "clean",
  "look": { "font": "Inter, sans-serif" },
  "flowchart": { "node": { "radius": 4, "fill": "@sky~+0,-10,+6" }, "edge": { "arrow": "filled" } },
  "sequence": { "participant": { "fontSize": 18, "minW": 160, "h": 56 } }
}
```

A diagram uses it with `%%@ canvas {"style":"house"}`. The built-in styles are files in `@mmdx/studio/styles/*` (`clean.style.json`, `sketch.style.json`, `mermaid.style.json`) and are bundled in every component.

| Built-in style | Id | Look |
|---|---|---|
| Clean | `clean` | The standard mmdx look: crisp lines and solid fills. The base style |
| Sketch | `sketch` | Clean drawn by hand: `handDrawn: 60`, `fillStyle: hachure` |
| Mermaid | `mermaid` | Stock Mermaid's classic look: `#ECECFF` fill, `#9370DB` border, `#333` text and lines, `"trebuchet ms"` 16 px, Mermaid's subgraph, note and lifeline colours and Mermaid's default sizes (it draws with the [Mermaid colours](#role-colours)). With the Mermaid Default or Mermaid Dark theme a diagram looks as stock Mermaid draws it |

### Style keys

| Key | Type | Holds |
|---|---|---|
| `id` | `string` | Required. The style's id, `[\w.-]{1,100}`; diagrams name the style by it (`canvas.style`) |
| `name` | `string` | Display name (the id when omitted), at most 200 characters |
| `extends` | `string` | Id of the style this one builds on (`clean` when omitted); not its own id |
| `schemaVersion` | `number` | Version of the style file format (current: `1`) |
| `description` | `string` | A line about the style, at most 2000 characters |
| `look` | `LookSettings` | Font, hand-drawn %, fill style and hand-drawn font of every diagram type |
| `canvas` | `PageSettings` | Page defaults: padding, background, grid and border |
| `flowchart` | `FlowchartTheme` | `node`, `group`, `edge` |
| `sequence` | `SequenceTheme` | `participant`, `lifeline`, `activation`, `message`, `note`, `block`, `box`, `layout` |
| `er` | `ErTheme` | `entity`, `rel` |
| `mindmap` | `MindmapTheme` | `root`, `node`, `branch`, `sections` |
| `state` | `StateTheme` | `node`, `start`, `end`, `choice`, `fork`, `composite`, `compositeColors`, `note`, `transition` |

A kind plugin's diagram type has a section of its own once the plugin is registered. The look is the style's, for every diagram type: a `look` inside a type's section is ignored (an info note, `style.type-look`). A style holds no presets and no page presets: a `…Presets` key in a section is reported (`style.no-presets`) and dropped. Nothing is per shape: the `nodeShapes` and `participantShapes` of earlier theme files are gone, and an item's shape is its own, its code's or the style's default for the item type. Any other top-level key is reported (`style.unknown-key`) and dropped.

### `look`

| Key | Type | Allowed values | Meaning |
|---|---|---|---|
| `font` | `string` | A font family list | The font of every text, unless an item sets `fontFamily`. Clean uses `"Roboto, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif"` |
| `handDrawn` | `number` | 0–100 | How hand-drawn the lines are: `0` crisp (Clean), `60` in Sketch |
| `fillStyle` | `string` | `solid`, `hachure`, `cross-hatch`, `dots`, `zigzag`, `none` | How the items that have a fill are filled (`solid` in Clean) |
| `handFont` | `string` | A font family list | The font used while `handDrawn` is above 0 (optional; `font` when not set) |

A font family list is family names, quoted (`'Segoe UI'`, `"Segoe UI"`) or bare (`Roboto`, `sans-serif`), separated by commas, at most 300 characters. URLs, `;`, braces and `<` are not allowed. Style files cannot load fonts: the host page provides them.

A diagram's `%%@ canvas {"handDrawn": …}` overrides the style's `handDrawn`; items, presets and the diagram's base style can set `fillStyle` (see [Style properties](#style-properties)). Hand-drawn lines are seeded per item, so the picture is the same on every render, in the diff and in exports; layout, hit testing, ports and alignment use the crisp geometry. Labels on a patterned fill get a halo, and a fill the colour of the page is hatched in the outline's colour at 35 %. In every look a label that does not reach 4.5:1 on its fill or halo (3:1 for large text) is drawn in the theme's text colour, the paper colour, black or white, the first that reads. The portable Mermaid export of a hand-drawn diagram carries `config.look: handDrawn` in its frontmatter; the percentage and the fill styles have no Mermaid equivalent.

### `canvas`

Page defaults of every diagram type. The renderer reads four keys from the style's `canvas`:

| Key | Type | Meaning |
|---|---|---|
| `pad` | `number` | Space around the content, in px (default `16`) |
| `background` | colour | Page background (`@canvas` in Clean: none when the theme does not set the role) |
| `grid` | colour | Colour of a 24 px grid drawn on the page (no grid when not set) |
| `border` | colour | Colour of a 2 px page border (none when not set) |

Page settings in effect are, later wins: the style's `canvas` → the diagram's own `%%@ canvas` values. The other page settings (`routing`, `ratio`, `gap`, `rowH`, `mirror`, `blockSpan`, `margin`, `blockTags`, `mindLayout`, `composites`, `handDrawn`) belong in the diagram; see [The .mmdx format](/guide/mmdx-format#line-kinds).

## Style properties

`StyleProps` is the set of style keys shared by the item defaults of a style (`node`, `edge`, …), the diagram's presets and the per-item `%%@` metadata of a diagram. Every value goes through the same validator wherever it comes from; an invalid value is dropped with a diagnostic. Unknown keys are kept and ignored.

A style is resolved in this order, later wins: the style's default for the item type → the diagram's base style for the kind (`%%@ style.<kind> _base {…}`) → the preset (from metadata or a Mermaid class such as `A:::core`) → Mermaid `classDef` / `style` / `linkStyle` → the item's own metadata. In this merge `null` and `""` count as not set: they do not override a lower layer. `fillStyle` starts from the style's `look.fillStyle`.

Not every key applies to every item type: see [which keys each item reads](#flowchart).

### Box

| Key | Type | Allowed values | Meaning |
|---|---|---|---|
| `fill` | colour | [Colour value](#colour-values) | Fill of a shape |
| `fillStyle` | `string` | `solid`, `hachure`, `cross-hatch`, `dots`, `zigzag`, `none` | How the fill is painted (the style's `look.fillStyle` when not set) |
| `stroke` | colour | Colour value | Border colour |
| `strokeWidth` | `number` | 0–100 | Border width |
| `fillOpacity` | `number` | 0–1 | Fill opacity |
| `strokeOpacity` | `number` | 0–1 | Border or line opacity |
| `radius` | `number` | 0–100000 | Corner radius |
| `stack` | `boolean \| number` | `false`, `true`, integer 0–10 | Copies drawn behind the shape: `true` is one, `2` and `3` are two and three (at most 3 are drawn) |
| `dash` | `string` | Up to 8 numbers 0–1000, separated by spaces or commas; `""` or `"none"` is solid | Dash pattern of the border or line (`"6 4"` dashed, `"1.5 4"` dotted) |
| `shape` | `string` | A name matching `[A-Za-z][\w-]{0,39}` | Node or participant shape. A structural key: the item's own or the style's default for the item type, never a preset's |

### Text

| Key | Type | Allowed values | Meaning |
|---|---|---|---|
| `text` | colour | Colour value | Text colour |
| `fontSize` | `number` | 0–1000 | Font size of the item's text |
| `fontWeight` | `number \| string` | 1–1000, or `normal`, `bold`, `bolder`, `lighter`, a numeric string | Font weight |
| `fontFamily` | `string` | A font family list (see [`look`](#look)) | Font of this item instead of the style font |
| `align` | `string` | `left`, `center`, `right` | Horizontal text alignment |
| `valign` | `string` | `top`, `middle`, `bottom` | Vertical text alignment |
| `wrap` | `boolean` | | Word wrap: text breaks into lines that fit the shape's width (it grows taller to fit) |

### Size

Sizing keys are set in styles; most items take their size from the layout or from per-item `w` / `h`.

| Key | Type | Allowed values | Meaning |
|---|---|---|---|
| `padX` | `number` | 0–100000 | Horizontal padding between text and border |
| `padY` | `number` | 0–100000 | Vertical padding between text and border |
| `minW` | `number` | 0–100000 | Minimum width |
| `minH` | `number` | 0–100000 | Minimum height |
| `maxW` | `number` | 0–100000 | Maximum width: the wrap width of a node or participant, the width limit of an ER table |
| `w` | `number` | 0–100000 | Width (the bar width of an activation) |
| `h` | `number` | 0–100000 | Height (the head height of a participant) |

### Group title

| Key | Type | Allowed values | Meaning |
|---|---|---|---|
| `titleSize` | `number` | 0–1000 | Title font size; `0` hides the title |
| `titleColor` | colour | Colour value | Title colour |
| `titleAlign` | `string` | `left`, `center`, `right` | Title alignment |
| `titleWeight` | `number \| string` | As `fontWeight` | Title weight (also the table name weight of an ER entity) |
| `pad` | `number` | 0–100000 | Space between the group border and its content |
| `padTop` | `number` | 0–100000 | Space above the content (holds the title; `pad` when not set) |

### Lines

| Key | Type | Allowed values | Meaning |
|---|---|---|---|
| `color` | colour | Colour value | Line colour |
| `width` | `number` | 0–100 | Line width |
| `arrow` | `string` | `open`, `filled`, `arrow`, `cross`, `circle`, `dot`, `none` | Arrow head drawn where the Mermaid source has one; `none` or an unknown name draws none |
| `startArrow` | `string` | As `arrow` | Head at the start of an edge |
| `endArrow` | `string` | As `arrow` | Head at the end of an edge |
| `labelColor` | colour `\| null` | Colour value or `null` | Label colour; `null` follows the line colour |
| `labelSize` | `number` | 0–1000 | Label font size |
| `curve` | `number` | −100–100 | Curvature of a curved line (`1` is the default; `0` is straight) |
| `routing` | `string` | `curved`, `orthogonal`, `straight` | How a relationship line is routed |
| `labelAt` | `number` | 0–1 | Label position along a relationship line |
| `replyDash` | `string` | As `dash` | Dash pattern of dotted messages (`-->>`, `-->`, `--x`, `--)` and the dotted half arrows); `"4 3"` in Clean. A preset's or the message's own `dash` wins |
| `labelOnLine` | `boolean` | | Message label sits on the line instead of above it |

### Sequence and ER

| Key | Type | Allowed values | Meaning |
|---|---|---|---|
| `showTag` | `boolean` | | Show the block kind (`loop`, `alt`, …) in a tag at the block's corner, as Mermaid does (`true` in Clean; the page setting `blockTags: false` hides the tags, a block's own `showTag` wins) |
| `attrSize` | `number` | 0–1000 | Font size of ER attributes |
| `attrColor` | colour | Colour value | Colour of ER attributes |
| `mode` | `string` | `compact`, `table` | ER table layout: attributes as text, or as columns |
| `showTypes` | `boolean` | | Show attribute types |
| `showComments` | `boolean` | | Show attribute comments |
| `pkUnderline` | `boolean` | | Underline primary key attributes |

## `flowchart`

| Key | Type | Holds |
|---|---|---|
| `node` | `StyleProps` | Default look of every node, its default `shape` included |
| `group` | `StyleProps` | Default look of every subgraph |
| `edge` | `StyleProps` | Default look of every connector |

Keys each item reads. The first column lists what the editor's Properties panel shows; the second lists keys the renderer also reads, set in style files.

| Item | Editable keys | Also read |
|---|---|---|
| `node` | `fill`, `fillStyle`, `stroke`, `text`, `strokeWidth`, `fontSize`, `fontWeight`, `align`, `valign`, `wrap`, `radius`, `stack`, `shape`, `dash` | `padX`, `padY`, `minW`, `minH`, `maxW`, `fontFamily`, `fillOpacity`, `strokeOpacity` |
| `group` | `fill`, `fillStyle`, `stroke`, `strokeWidth`, `radius`, `stack`, `titleSize`, `titleColor`, `titleWeight`, `titleAlign`, `pad`, `padTop` | `dash`, `fontFamily`, `fillOpacity`, `strokeOpacity` |
| `edge` | `color`, `width`, `dash`, `arrow`, `labelColor`, `labelSize`, `curve` | `fontFamily`, `fontWeight`, `strokeOpacity` |

A Mermaid shape or line type picks no preset: a cylinder or a diamond node, a dotted (`-.->`) or a thick (`==>`) edge and a subgraph are drawn with the item type's default, the line types with their own dash and width.

::: details Clean values
```json
{
  "node": { "fill": "@paper", "stroke": "@border", "strokeWidth": 1.6, "text": "@ink", "fontSize": 18, "fontWeight": 400, "radius": 10, "stack": false, "shape": "rect", "minW": 120, "minH": 56, "padX": 18, "padY": 12 },
  "group": { "fill": "@mist", "stroke": "@silver", "strokeWidth": 1.2, "radius": 12, "stack": false, "titleSize": 14, "titleColor": "@title", "titleWeight": 600, "titleAlign": "center", "pad": 14, "padTop": 34 },
  "edge": { "color": "@line", "width": 1.3, "dash": "", "arrow": "open", "labelSize": 12, "labelColor": null, "curve": 1 }
}
```
:::

## `sequence`

| Key | Type | Holds |
|---|---|---|
| `participant` | `StyleProps` | Default look of every participant head, its default `shape` included |
| `lifeline` | `StyleProps` | Look of lifelines |
| `activation` | `StyleProps` | Default look of activation bars (processes) |
| `message` | `StyleProps` | Default look of every message |
| `note` | `StyleProps` | Default look of every note |
| `block` | `StyleProps` | Default look of `loop` / `alt` / `opt` / `par` / … blocks |
| `box` | `StyleProps` | Default look of participant groups (`box`) |
| `layout` | `SequenceLayout` | Spacing of the sequence layout |

| Item | Editable keys | Also read |
|---|---|---|
| `participant` | `fill`, `fillStyle`, `stroke`, `text`, `strokeWidth`, `fontSize`, `wrap`, `radius`, `stack`, `shape` | `padX`, `padY`, `minW`, `maxW`, `h`, `fontWeight`, `fontFamily` |
| `message` | `color`, `width`, `dash`, `arrow`, `labelSize`, `labelColor`, `labelOnLine` | `replyDash`, `fontWeight`, `fontFamily`, `strokeOpacity` |
| `note` | `fill`, `fillStyle`, `stroke`, `strokeWidth`, `dash`, `text`, `fontSize` | `radius`, `fontWeight`, `fontFamily`, `fillOpacity`, `strokeOpacity` |
| `block` | `fill`, `fillStyle`, `stroke`, `strokeWidth`, `labelSize`, `labelColor`, `showTag`, `radius` | `fontWeight`, `fontFamily` |
| `box` | `fill`, `fillStyle`, `stroke`, `strokeWidth`, `dash`, `text`, `labelSize`, `pad`, `padTop` | `fontWeight` |
| `lifeline` | `color`, `width`, `dash` | |
| `activation` | `fill`, `stroke`, `strokeWidth`, `dash`, `w` (bar width) | |

A box's `pad` is its padding around its participants: on the sides, below them (below the mirrored heads too) and above its title (`12` in Clean). Its `padTop` is the space between its title and the participants' heads (`18` in Clean); a box without a title is `pad` + `padTop` above them. The title wraps to the box, at most three lines, and a longer one ends with "…" and shows in full as a tooltip. The Mermaid style uses `10` and `10`, close to stock Mermaid's box margins. Participants are never closer than 10 px head to head, and a box keeps its `pad` (and 10 px between two boxes) even when they are placed by hand.

The participant shapes are `box`, `rounded`, `stadium`, `actor` (stick figure), `database`, `hcyl`. A lifeline dash that starts with `0` (`"0.1 6"`) is drawn with round caps, as dots. A message's `arrow` is the head of messages written with an arrow (`->>`); the other message forms keep their own heads.

### `layout`

Spacing of the sequence layout, in px unless noted. A diagram's page settings (`gap`, `rowH`, `mirror`, `margin`, from `%%@ canvas`) override the matching keys.

| Key | Type | Default | Meaning |
|---|---|---|---|
| `gap` | `number` | `90` | Space between participants |
| `top` | `number` | `30` | Top of the participant heads |
| `rowH` | `number` | `52` | Height of a message row |
| `lineH` | `number` | `1.35` | Line height of message labels, as a multiple of the font size (0–10) |
| `blockGapTop` | `number` | `58` | Space above a block's first row (half of it for a block without a label or tag) |
| `blockGapBottom` | `number` | `26` | Space below a block |
| `blockPad` | `number` | `12` | Inset of a nested block per nesting level (plus 6) |
| `mirror` | `boolean` | `false` | Repeat the participant heads at the bottom |
| `margin` | `number` | `26` | Space left of the first participant |
| `blockSpan` | `'full' \| 'touched'` | | Block width: across every participant or only the ones it touches. Rendering reads it from the page settings (`%%@ canvas`), where the default is `full` |

::: details Clean values
```json
{
  "participant": { "fill": "@paper", "stroke": "@border", "strokeWidth": 2.2, "radius": 16, "text": "@ink", "fontSize": 30, "fontWeight": 400, "minW": 300, "h": 86, "padX": 24, "shape": "box" },
  "lifeline": { "color": "@lifeline", "width": 2.2, "dash": "0.1 6" },
  "activation": { "fill": "@paper", "stroke": "@border", "strokeWidth": 2.4, "w": 14 },
  "message": { "color": "@line", "width": 2.6, "arrow": "filled", "labelSize": 16, "labelColor": "@ink", "dash": "", "replyDash": "4 3", "labelOnLine": true },
  "note": { "fill": "@cream", "stroke": "@border", "strokeWidth": 1.4, "fontSize": 15, "text": "@ink", "radius": 4 },
  "block": { "fill": "@pale-lime", "stroke": "@border", "strokeWidth": 2.6, "labelSize": 20, "labelColor": "@ink", "showTag": true, "radius": 0 },
  "box": { "fill": "@smoke", "stroke": "@frame", "strokeWidth": 1.2, "text": "@title", "labelSize": 16, "pad": 12, "padTop": 18 },
  "layout": { "gap": 90, "top": 30, "rowH": 52, "lineH": 1.35, "blockGapTop": 58, "blockGapBottom": 26, "blockPad": 12, "mirror": false, "margin": 26 }
}
```
:::

## `er`

| Key | Type | Holds |
|---|---|---|
| `entity` | `StyleProps` | Default look of every table |
| `rel` | `StyleProps` | Default look of every relationship |

| Item | Editable keys | Also read |
|---|---|---|
| `entity` | `fill`, `fillStyle`, `stroke`, `text`, `strokeWidth`, `radius`, `stack`, `titleSize`, `attrSize`, `attrColor`, `mode`, `showTypes`, `showComments`, `pkUnderline`, `maxW` | `padX`, `padY`, `minW`, `titleWeight`, `fontFamily`, `fillOpacity`, `strokeOpacity` |
| `rel` | `color`, `width`, `dash`, `labelSize`, `labelColor`, `curve`, `routing`, `labelAt` | `fontWeight`, `fontFamily`, `strokeOpacity` |

An identifying relationship (`--`, `to`) is always solid; `dash` applies to non-identifying ones (`..`, `.-`, `-.`, `optionally to`). A diagram's page `routing` overrides the style's `rel.routing` unless the relationship sets its own.

ER subgraphs (Mermaid 11.17+) have no section of their own: their frames take the flowchart's `group` style, and a Mermaid class that names a group preset of the diagram gives the frame that preset. Mermaid `classDef` / `style` values on tables and subgraphs apply over the style; their `color` colours a table's title and attributes, or a subgraph's title. Attributes have no looks of their own in the style: an attribute's metadata sets its bold, italic, underline and colour (see [ER diagrams](/guide/er)).

::: details Clean values
```json
{
  "entity": { "fill": "@mint", "stroke": "@border", "strokeWidth": 1.6, "radius": 18, "text": "@ink", "titleSize": 19, "titleWeight": 700, "attrSize": 18, "attrColor": "@ink", "mode": "compact", "showTypes": false, "showComments": true, "pkUnderline": false, "padX": 14, "padY": 12, "maxW": 330, "minW": 160 },
  "rel": { "color": "@line", "width": 1, "dash": "6 4", "labelSize": 13, "labelColor": "@ink", "curve": 1, "labelAt": 0.18, "routing": "curved" }
}
```
:::

## `mindmap`

| Key | Type | Holds |
|---|---|---|
| `root` | `StyleProps` | Look of the root node; its `shape` is the root's shape when the code gives it no delimiters (`rounded` in Clean) |
| `node` | `StyleProps` | Default look of every other node |
| `branch` | `StyleProps` | The lines from a parent to its children: `width` is the width of a first-level branch; deeper ones taper in Mermaid's proportions (11 / 8 / 5 / 3 px at the default 11) |
| `sections` | `Record<string, StyleProps>` | The branch colours, `"0"` … `"11"`: `fill` and `text` of shaped nodes, `color` of the branch and of a default node's underline |

| Item | Editable keys | Also read |
|---|---|---|
| `root`, `node` | `fill`, `fillStyle`, `stroke`, `text`, `strokeWidth`, `fontSize`, `fontWeight`, `radius`, `shape` | `padX`, `padY`, `minW`, `minH`, `fontFamily`, `color` (branch and underline colour), `strokeOpacity` |
| `branch` | `width` | |
| `sections` | `fill`, `text`, `color` | |

Each child of the root starts a section and its subtree keeps it (Mermaid's rule: the i-th child takes section i % 11); with `colorBy: depth` in the diagram's frontmatter each depth takes one instead, and a node's metadata `section` gives it and its subtree another. A shaped node is filled with its section's `fill` and outlined in its `color`; a node without delimiters is its label over an underline in the section's `color`. Presets and the node's own style apply over the section's colours. The page setting `mindLayout` (`both`, `right` or `down`) sets the layout; see [Mindmaps](/guide/mindmap).

::: details Clean values
```json
{
  "root": { "fill": "@charcoal", "stroke": "@charcoal", "text": "@paper", "strokeWidth": 0, "fontSize": 20, "fontWeight": 600, "radius": 24, "padX": 26, "padY": 16, "shape": "rounded" },
  "node": { "text": "@ink", "fontSize": 16, "fontWeight": 400, "strokeWidth": 1.6, "radius": 10, "padX": 12, "padY": 8 },
  "branch": { "width": 11 },
  "sections": {
    "0": { "fill": "@sky", "text": "@ink", "color": "@azure" },
    "1": { "fill": "@peach", "text": "@ink", "color": "@rust" },
    "2": { "fill": "@mint", "text": "@ink", "color": "@jade" },
    "3": { "fill": "@lavender", "text": "@ink", "color": "@iris" },
    "4": { "fill": "@rose", "text": "@ink", "color": "@coral" },
    "5": { "fill": "@butter", "text": "@ink", "color": "@bronze" },
    "6": { "fill": "@sage", "text": "@ink", "color": "@emerald" },
    "7": { "fill": "@ice", "text": "@ink", "color": "@teal" },
    "8": { "fill": "@pink", "text": "@ink", "color": "@magenta" },
    "9": { "fill": "@pale-lime", "text": "@ink", "color": "@forest" },
    "10": { "fill": "@apricot", "text": "@ink", "color": "@brown" },
    "11": { "fill": "@violet", "text": "@ink", "color": "@red" }
  }
}
```

The sections are palette references, so every theme recolours them with its own palette.
:::

## `state`

| Key | Type | Holds |
|---|---|---|
| `node` | `StyleProps` | A state: a rounded box with its title centred (with description rows: the title, a divider and the rows under it) |
| `start` | `StyleProps` | The start pseudo-state: a filled dot (`fill`, `w` its diameter) |
| `end` | `StyleProps` | The end pseudo-state: a dot in a ring (`fill`, `stroke`, `strokeWidth`, `w`) |
| `choice` | `StyleProps` | `<<choice>>`: a diamond (`w` its size) |
| `fork` | `StyleProps` | `<<fork>>` and `<<join>>`: a filled bar across the flow (`fill`, `w` its length, `h` its thickness) |
| `composite` | `StyleProps` | A composite state: its frame and title band (`pad`, `padTop`, `titleSize`, …) |
| `compositeColors` | `Record<string, StyleProps>` | The colours of composites under the page setting `composites: "palette"`: `"0"`, `"1"`, … taken in turn by the composite's place in the code |
| `note` | `StyleProps` | A note: a folded-corner box beside its state; `color` is its dashed line's colour |
| `transition` | `StyleProps` | A transition: an arrow with a label (`color`, `width`, `dash`, `arrow`, `labelSize`, `labelColor`, `curve`) |

| Item | Editable keys | Also read |
|---|---|---|
| `node` | `fill`, `fillStyle`, `stroke`, `text`, `strokeWidth`, `fontSize`, `fontWeight`, `radius`, `shape`, `dash` | `padX`, `padY`, `minW`, `minH`, `fontFamily` |
| `start` | `fill`, `w` | |
| `end`, `choice` | `fill`, `stroke`, `strokeWidth`, `w` | |
| `fork` | `fill`, `w`, `h` | |
| `composite` | `fill`, `fillStyle`, `stroke`, `strokeWidth`, `radius`, `stack`, `titleSize`, `titleColor`, `titleWeight`, `titleAlign`, `pad`, `padTop` | `fontFamily` |
| `compositeColors` | `fill`, `stroke` | |
| `note` | `fill`, `fillStyle`, `stroke`, `strokeWidth`, `dash`, `text`, `fontSize`, `color` | `padX`, `padY`, `minW`, `minH`, `fontFamily` |
| `transition` | `color`, `width`, `dash`, `arrow`, `labelColor`, `labelSize`, `curve` | `fontFamily` |

A state is drawn with, in order: `node`, the diagram's base style, its preset, `classDef default`, its other classes' `classDef`s, its `style` line and its metadata. A composite under `composites: "palette"` takes its colour from `compositeColors` over `composite`, with its preset and own style over that; see [State diagrams](/guide/state).

::: details Clean values
```json
{
  "node": { "fill": "@paper", "stroke": "@border", "strokeWidth": 1.4, "text": "@ink", "fontSize": 15, "fontWeight": 400, "radius": 10, "stack": false, "shape": "rect", "minW": 64, "minH": 38, "padX": 14, "padY": 9 },
  "start": { "fill": "@ink", "w": 14 },
  "end": { "fill": "@paper", "stroke": "@ink", "strokeWidth": 1.6, "w": 18 },
  "choice": { "fill": "@paper", "stroke": "@border", "strokeWidth": 1.4, "w": 28 },
  "fork": { "fill": "@ink", "w": 70, "h": 7 },
  "composite": { "fill": "@mist", "stroke": "@silver", "strokeWidth": 1.2, "radius": 12, "stack": false, "titleSize": 14, "titleColor": "@title", "titleWeight": 600, "titleAlign": "center", "pad": 16, "padTop": 34 },
  "compositeColors": {
    "0": { "fill": "@pale-blue", "stroke": "@azure" },
    "1": { "fill": "@peach", "stroke": "@rust" },
    "2": { "fill": "@sage", "stroke": "@jade" },
    "3": { "fill": "@lavender", "stroke": "@iris" },
    "4": { "fill": "@pale-rose", "stroke": "@coral" },
    "5": { "fill": "@butter", "stroke": "@bronze" },
    "6": { "fill": "@ice", "stroke": "@teal" },
    "7": { "fill": "@pale-lime", "stroke": "@forest" }
  },
  "note": { "fill": "@cream", "stroke": "@ochre", "text": "@ink", "strokeWidth": 1, "fontSize": 13, "color": "@ochre" },
  "transition": { "color": "@line", "width": 1.3, "dash": "", "arrow": "filled", "labelSize": 12, "labelColor": null, "curve": 1 }
}
```

The composite colours are palette references, so every theme recolours them with its own palette.
:::

## Presets

Themes and styles hold no presets. A preset is a named look defined in the diagram's own file, `%%@ style.<kind> <name> {…}`, with the [style properties](#style-properties) of that item kind:

```
%%@ style.node core {"fill":"@lime","stack":true}
%%@ style.edge async {"dash":"6 4","color":"@azure"}
%%@ node api {"preset":"core"}
```

An item uses a preset when its metadata names it (`"preset":"core"`) or, in flowcharts, mindmaps, state and ER diagrams, when it has a Mermaid class of that name (`api:::core`; in a state diagram also `class api core`). A preset never sets a shape: `shape` is not a preset key, Save as preset keeps none, and Reset style keeps the item's shape. A diagram that names a preset it does not define draws those items with the standard look, and the editor's Problems list offers to add the preset as it was in earlier versions; see [The .mmdx format](/guide/mmdx-format#style-resolution).

## Inheritance

[`ThemeRegistry`](/api/core#themeregistry) merges a theme with the chain of themes it extends and a style with the chain of styles it extends, composes the two and then resolves every colour reference. The result is cached per theme and style pair.

- Objects merge key by key, at any depth; any other value, arrays included, replaces the inherited one. A palette entry or an item default can therefore be changed one key at a time.
- `name` and `counterpart` are the theme's own; `appearance` and the palette are inherited. A style's `name` is its own; everything else is inherited.
- An `extends` id that is not registered is treated as `default-light` (themes) or `clean` (styles).
- A chain that loops back on itself, or runs deeper than 5 levels, is cut there and rooted on `default-light` or `clean`.
- Asking for an unregistered theme id gives `default-light`; an unregistered style id gives `clean`.

The resolved theme has every section and key group of the style (empty when nothing defines it), the style's `look` and `font`, and `canvas.pad` defaults to 16. Colour keys that do not resolve to a colour literal are removed from it.

## Validation

[`validateTheme`](/api/core#validatetheme) checks a theme file before it is registered or saved. Theme JSON may come from a store the host does not control, so palette entries must be colour literals under referenceable names. The result is a deep copy without the values that failed, migrated to the current schema version, plus diagnostics.

| Input | Result |
|---|---|
| Not a JSON object | Rejected (`theme.not-object`, error) |
| No valid `id` | Rejected (`theme.missing-id`, error) |
| Invalid `name`, `extends`, `appearance`, `counterpart`, `schemaVersion`, `description`, `source` | Key dropped (`theme.bad-value`, warning) |
| `palette` not an object | Palette dropped (`theme.bad-value`) |
| Palette entry with an invalid name or a value that is not a colour literal | Entry dropped (`theme.bad-value`, path `palette.<name>`) |
| Any other key (`flowchart`, `canvas`, `font`, …) | Dropped (`theme.not-colour`, warning: `themes hold only colours: "<key>" is ignored, how items look is in the style`) |
| `schemaVersion` above the current version | Loaded, with `theme.newer-version` (info) |

The `theme.bad-value` message reads `invalid value for "<path>" — ignored`, and the path is in the diagnostic's `params.key`.

### Style validation

[`validateStyle`](/api/core#validatestyle) checks a style file. Every style value goes through the same validators as `%%@` metadata, and fonts must be family names.

| Input | Result |
|---|---|
| Not a JSON object | Rejected (`style.not-object`, error) |
| No valid `id` | Rejected (`style.missing-id`, error) |
| Invalid `name`, `description`, `extends`, `schemaVersion`, a `look` value | Dropped (`style.bad-value`, warning) |
| A section, an item default or `canvas` that is not an object, or a style value that fails its check | Dropped (`style.bad-value`, path such as `flowchart.node.fill`) |
| A `…Presets` key in a section | Dropped (`style.no-presets`, warning: presets are saved in each diagram) |
| A `…Shapes` key in a section (`nodeShapes`, `participantShapes`) | Dropped (`style.no-shapes`, warning: a style has one look per item type, whatever its shape) |
| A `look` inside a diagram type's section | Dropped (`style.type-look`, info): a style's look is for every diagram type |
| A literal colour (not a palette reference, `none` or `transparent`) | Kept, with `style.literal-colour` (info): it is the same in every theme |
| An unknown top-level key | Dropped (`style.unknown-key`, warning) |
| `schemaVersion` above the current version | Loaded, with `style.newer-version` (info) |

### `migrateTheme`

[`migrateTheme`](/api/core#migratetheme) upgrades a theme file from its `schemaVersion` step by step to the current version; `validateTheme` calls it. The current version is 2. The step from 1 to 2 converts nothing: the validation has already dropped a version-1 file's sections, which leaves its palette. A file with a newer version passes unchanged.

## Theme manifest

A manifest lists theme files for [`fetchThemeSource`](/api/adapters#fetchthemesource). The package ships one at `@mmdx/studio/themes/index.json`:

```json
{
  "themes": [
    "default-light.theme.json",
    "default-dark.theme.json",
    "github-light.theme.json",
    "github-dark.theme.json",
    "catppuccin-latte.theme.json",
    "catppuccin-mocha.theme.json",
    "rose-pine-dawn.theme.json",
    "dracula.theme.json",
    "mermaid-default.theme.json",
    "mermaid-dark.theme.json"
  ]
}
```

```ts
import { configure } from '@mmdx/studio/viewer';
import { fetchThemeSource } from '@mmdx/studio/adapters';

configure({ themeSource: fetchThemeSource('/themes/index.json') });
```

- `themes` is an array of file URLs, resolved relative to the manifest URL; entries that are not strings are ignored.
- Files are fetched once and cached; a file that fails to load (non-OK response) or has no string `id` is left out.
- A failed manifest request throws, and the next call tries again.
- Requests use `{ credentials: 'same-origin' }` unless a second argument gives other `fetch` options.
- The source does not validate: the registry validates each file when it is registered.

## Full example

GitHub Light (`themes/github-light.theme.json`), shortened: it extends Default Light, replaces the palette with GitHub Primer colours and sets the role colours for its page.

```json
{
  "id": "github-light",
  "name": "GitHub Light",
  "extends": "default-light",
  "appearance": "light",
  "counterpart": "github-dark",
  "source": "https://github.com/primer/primitives (MIT) — generated by tools/build-themes.mjs",
  "schemaVersion": 2,
  "palette": {
    "paper": "#ffffff",
    "ink": "#1f2328",
    "line": "#454c54",
    "muted": "#818b98",
    "sky": "#b5d2f4",
    "lime": "#ced5bb",
    "red": "#cf222e",
    "azure": "#0969da",
    "page": "#ffffff",
    "canvas": "#ffffff",
    "border": "#818b98",
    "lifeline": "#818b98"
  }
}
```

The theme sets no `grid`, so the page grid takes Default Light's. With the Clean style its nodes are outlined in `@border`, its lifelines drawn in `@lifeline` and every diagram's page filled with `@canvas`.

## Related

- [`validateTheme`](/api/core#validatetheme), [`validateStyle`](/api/core#validatestyle), [`migrateTheme`](/api/core#migratetheme), [`ThemeRegistry`](/api/core#themeregistry)
- [`resolveColor`](/api/core#resolvecolor), [`relativeColor`](/api/core#relativecolor)
- [`registerThemes`](/api/configuration#registerthemes), [`registerStyles`](/api/configuration#registerstyles), [`fetchThemeSource`](/api/adapters#fetchthemesource), [style sources and stores](/api/adapters#styles)
- Guides: [Themes](/guide/themes), [Styling](/guide/styling), [The .mmdx format](/guide/mmdx-format)
- Components: [`<mmdx-theme-editor>`](/components/theme-editor), [`<mmdx-style-editor>`](/components/style-editor)
