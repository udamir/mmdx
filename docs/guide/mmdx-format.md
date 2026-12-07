# The .mmdx format

A `.mmdx` file is a Mermaid diagram followed by `%%@` lines, one per placed or styled item. Mermaid treats every `%%` line as a comment, so the file stays valid Mermaid for every renderer; Mermaid Studio reads the lines to draw the diagram exactly as it was arranged.

## Anatomy of a file

The same diagram, as code and live:

```mmdx
flowchart LR
  a([Start]) --> b{Valid?}
  b -->|yes| c[Process]:::core
  b -->|no| d[Reject]

%% ---- diagram-studio layout (safe to keep: Mermaid ignores %% comments) ----
%%@ canvas {"v":1,"routing":"orthogonal"}
%%@ style.node core {"fill":"@lime","stack":true}
%%@ style.node warn {"fill":"@pale-rose","stroke":"@red"}
%%@ node a {"x":90,"y":120,"w":120,"h":52}
%%@ node b {"x":290,"y":120,"w":150,"h":96}
%%@ node c {"x":520,"y":50,"w":150,"h":56}
%%@ node d {"x":520,"y":190,"w":150,"h":56,"preset":"warn"}
%%@ edge b->d {"color":"@red"}
```

```mermaid controls="zoom code"
flowchart LR
  a([Start]) --> b{Valid?}
  b -->|yes| c[Process]:::core
  b -->|no| d[Reject]

%% ---- diagram-studio layout (safe to keep: Mermaid ignores %% comments) ----
%%@ canvas {"v":1,"routing":"orthogonal"}
%%@ style.node core {"fill":"@lime","stack":true}
%%@ style.node warn {"fill":"@pale-rose","stroke":"@red"}
%%@ node a {"x":90,"y":120,"w":120,"h":52}
%%@ node b {"x":290,"y":120,"w":150,"h":96}
%%@ node c {"x":520,"y":50,"w":150,"h":56}
%%@ node d {"x":520,"y":190,"w":150,"h":56,"preset":"warn"}
%%@ edge b->d {"color":"@red"}
```

- The Mermaid part holds the structure: nodes, labels, shapes, edges and the `:::core` class.
- The header comment (`%% ---- diagram-studio layout … ----`) separates the two parts. The writer adds it; a file without it reads the same.
- `canvas` carries the format version (`"v":1`) and the page settings, here the default routing of connectors.
- `style.node core` and `style.node warn` define presets of this diagram; node `d` names `warn` in its metadata.
- Each `node` line places one node; `x` and `y` are the centre of the box, `w` and `h` its size. Colours are palette references (`@red`), resolved by the theme.
- `:::core` is a Mermaid class with a preset's name, so `c` takes the `core` preset. Presets live only in the diagram: themes and styles ship none.

The viewer's code panel (`controls="code"`, a button in its tool dock) shows the Mermaid code without the metadata and styles.

## Line syntax

Each metadata line is:

```mmdx
%%@ <kind> <id> <JSON object>
```

- `kind` is one of the kinds below, or `style.<kind>` for a preset.
- `id` is the item's id. Ids with whitespace or `%` are URI-encoded so the line stays three parts.
- The JSON part must be an object. Every value is validated when the line is read: an invalid value is dropped with a diagnostic, the rest of the line is kept.
- Lines this version does not understand (an unknown kind, invalid JSON, a bad id) are kept verbatim and written back after the known lines, so data from a newer writer survives a round-trip through an older component.
- Plain `%%` comments in the Mermaid part are left alone.

## Line kinds

| Line | Holds |
|---|---|
| `%%@ canvas {…}` | Format version, the diagram's `style` and `handDrawn`, page size and proportions, page background, routing default, `mindLayout`, `composites`, `blockTags` |
| `%%@ node <id>`, `group <id>`, `edge <from>-><to>` (or `edge <edge id>`) | Flowchart item position, size, preset and style overrides |
| `%%@ participant <id>`, `message m1`, `note n1`, `block b1`, `box box1`, `activation B:1` | Sequence diagram items |
| `%%@ entity <name>`, `rel <A>--<B>`, `group <id>` | ER tables, relationships and subgraphs |
| `%%@ node <id>` | Mindmap nodes (the item kind is shared with flowcharts) |
| `%%@ node <id>`, `group <id>`, `edge <from>-><to>`, `note n1` | State diagram states (start and end pseudo-states included), composites, transitions and notes |
| `%%@ style.<kind> <name> {…}` | A style preset of this diagram (`style.node`, `style.edge`, `style.entity`, …); the name `_base` is the diagram's base style of the kind |
| `%%@ layer <id> {"name":…,"hidden":…}` | A user-defined layer |

The keys an item line may carry:

| Key | Meaning |
|---|---|
| `x`, `y`, `w`, `h` | Position (centre) and size. A flowchart subgraph's or a state diagram composite's `x` / `y` is its top-left: with `w` / `h` a fixed frame, without them the place "Reset positions in this group" keeps while its contents are laid out again |
| `preset` | A preset of the diagram (`style.<kind>`) |
| `layer` | The layer the item belongs to |
| `locked` | The item is locked on the canvas |
| `link` | A link opened from the item (checked by the [link policy](/guide/security#link-policy)) |
| `points`, `fromSide`, `toSide`, `fromAt`, `toAt`, `labelDx`, `labelDy` | Connector bend points, ports and label offset |
| `dy` | Vertical shift of sequence items |
| `dx`, `dy` | A mindmap node and its subtree moved by this much from the spot the layout computes |
| `side` | A first-level mindmap branch's side of the root: `l` or `r` (the layout's split otherwise) |
| `collapsed` | `true`: the mindmap node's subtree is folded, with a +N badge counting the hidden nodes |
| `section` | A mindmap branch colour, 0–11 (one of the style's `mindmap.sections`), for the node and its subtree |
| `img` | The picture of an image state, mindmap node or participant, drawn as a flowchart image node (a URL, checked by the [image policy](/guide/security#image-policy); `""`: a picture not chosen yet, drawn as the placeholder); these types have no image syntax |
| `imgW`, `imgH` | The picture's size where `w` / `h` are not written (one of them alone keeps the picture's aspect) |
| `icon`, `form`, `pos`, `constraint` | An image or icon state, mindmap node or participant, drawn as a flowchart image node: `icon` the icon it shows instead of a picture, `form` the icon's frame (`square`, `circle`, `rounded`), `pos` the caption's side (`t`, `b`), `constraint: "on"` the picture's aspect kept; `w` / `h` its size |
| `iconPos` | Where a mindmap node's or a state's label icon is drawn: `l` inline before the text (the default for a label token), `t` above it (the default for a mindmap `::icon()`), `b` below it |
| `iconSize` | That icon's size in px, 1–512 (default: the font size inline, 1.75 em above or below); a label token with a size of its own is drawn left of the text |
| `iconColor` | That icon's colour, a colour or palette reference (default: the text colour) |
| `attrs` | ER attribute highlights: bold, italic, underline, colour, font and size per attribute |
| `imgFit` | How a picture fills its box: `contain` (default), `cover` or `stretch` — a flowchart image node's (Mermaid has only the aspect lock, `constraint` in the node data), a mindmap node's or a state's |
| Style keys | `fill`, `fillStyle`, `stroke`, `strokeWidth`, `radius`, `shape`, `fontSize`, `color`, `arrow`, `routing`, … (style overrides) |

Unknown keys are kept on round-trip.

`canvas` takes the diagram's style and its hand-drawn %: `style` is the id of the [style](/guide/themes#styles) the diagram is drawn with (`clean` when not set; `sketch`, `mermaid` or a style the host registers), and `handDrawn` (0–100) overrides the style's hand-drawn percentage. The viewer or host picks only the theme:

```mmdx
%%@ canvas {"v":1,"style":"sketch","handDrawn":40}
%%@ style.node _base {"fillStyle":"cross-hatch"}
%%@ node db {"fillStyle":"solid"}
```

`fillStyle` (`solid`, `hachure`, `cross-hatch`, `dots`, `zigzag`, `none`) is a style key of items, presets and the diagram's base style (`_base`); the style's `look.fillStyle` applies when none sets it.

There are no page presets: the page is the style's canvas and the diagram's own settings. A file of an earlier version that names one (`%%@ canvas {"preset":"technical"}`) keeps loading; the preset is ignored, and the editor's Problems list offers to write its settings into the page.

`canvas` also takes `mindLayout` for mindmaps: `both` (default) puts branches on both sides of the root, `right` all of them to its right, `down` lays the tree out top down. See [Mindmaps](/guide/mindmap#layout).

`canvas` also takes `composites` for state diagrams: `single` (default) draws every composite in the style's composite look, `palette` gives each composite a colour of its own from the style's `state.compositeColors`, in turn by its place in the code. See [State diagrams](/guide/state#composites-and-concurrency).

`canvas` also takes `blockTags` for sequence diagrams: `false` hides the kind tags (`loop`, `alt`…) in the corners of the blocks, which are shown by default (`true`) as Mermaid shows them; a block's own `showTag` still wins. See [Sequence diagrams](/guide/sequence#blocks-and-boxes).

Items without a stored position are placed by the automatic layout: a flowchart, state or ER diagram is arranged as stock Mermaid arranges it (see [the editor's auto layout](/components/editor#auto-layout)). The `"layout":"legacy"` option of 0.4 (the earlier layout, where subgraph frames could overlap) was removed in 0.5.0: a file that still has it keeps the key as written, and it has no effect. Diagrams whose nodes all have stored positions look the same either way.

A flowchart node's shape belongs in the Mermaid code — a bracket (`A{"…"}`) or node data (`A@{ shape: lin-cyl }`) — so the file shows the same shapes in stock Mermaid; the editor writes it there (see [Shapes](/guide/shapes)). Metadata `shape` is only for shapes Mermaid's flowchart lacks (the participant figures, the mindmap's default node); a preset never sets a shape. A mindmap node's shape is likewise its delimiters in the code (`((…))`, <code v-pre>{{…}}</code>, …); only the catalogue shapes Mermaid's mindmap has no delimiters for are kept in metadata. A state has no shape syntax: a catalogue shape for it is metadata `shape`, drawn by mmdx only. Files of mmdx 0.1–0.3 that keep Mermaid shapes in metadata still draw them; the editor's code panel offers a fix that moves them into the code. A sequence diagram's real examples look like this:

```mmdx
%%@ canvas {"v":1,"blockSpan":"touched"}
%%@ participant env {"h":90,"x":436,"w":250,"wrap":true}
%%@ message m1 {"labelSize":22}
%%@ block b3 {"labelSize":32,"dy":15}
```

and an ER diagram's:

```mmdx
%%@ canvas {"v":1,"routing":"orthogonal"}
%%@ style.entity workbench {"fill":"@paper","stroke":"@silver","strokeWidth":1,"radius":4,"mode":"table","showTypes":true}
%%@ entity acl_group {"preset":"workbench","x":575,"y":690,"mode":"compact","w":200,"pkUnderline":true,"fill":"@brown"}
%%@ rel object--relation#2 {"routing":"curved","curve":1}
```

and a mindmap's (no positions: the tree is laid out every time, nudged by `dx` / `dy`):

```mmdx
%%@ canvas {"v":1,"mindLayout":"right"}
%%@ node research {"side":"l","section":3}
%%@ node mm7 {"collapsed":true}
%%@ node mm12 {"dy":20,"img":"https://example.com/beta.png"}
```

and a state diagram's (pseudo-state ids URI-encoded):

```mmdx
%%@ canvas {"v":1,"composites":"palette"}
%%@ style.node done {"fill":"@sage","stroke":"@emerald"}
%%@ style.group tinted {"fill":"@pale-blue","stroke":"@cornflower"}
%%@ style.edge error {"color":"@red"}
%%@ style.note info {"fill":"@ice","stroke":"@teal","color":"@teal"}
%%@ node Delivered {"preset":"done"}
%%@ node %5B*%5Dstart {"x":40,"y":60}
%%@ group Fulfilment {"preset":"tinted"}
%%@ edge Validation->Cancelled {"preset":"error"}
%%@ note n1 {"preset":"info"}
```

## Ids

Most ids come from the Mermaid code: node, group, participant and entity ids as written. The rest are derived, so they stay stable as long as the code does:

| Item | Id | Example |
|---|---|---|
| Flowchart edge | its id when the code gives it one (`api e1@--> auth`), else `<from>-><to>` | `edge e1`, `edge api->auth` |
| Repeated edge between the same nodes | `#2`, `#3`, … appended | `edge api->auth#2` |
| ER relationship | `<A>--<B>`, repeated ones with `#2`, … (an end may be a subgraph's id) | `rel object--relation#2` |
| Sequence message, note, block, box | numbered in source order | `message m1`, `note n2`, `block b1`, `box box1` |
| Sequence activation | participant and the activation's number on it, in the order they open | `activation B:1` |
| State diagram start and end | `[*]start` / `[*]end` at the top level, `<composite>/[*]start` inside a composite, `<composite>/<n>/[*]start` in its n-th concurrency region (n ≥ 2); URI-encoded in the line | `node %5B*%5Dstart`, `node Busy%2F%5B*%5Dend` |
| State diagram transition | `<from>-><to>`, repeated ones with `#2`, … (pseudo-state ends by their ids, the whole id URI-encoded) | `edge Idle->Busy`, `edge %5B*%5Dstart-%3EIdle` |
| State diagram note | numbered in source order | `note n1` |
| Mindmap node | its written id (`research[User research]`) when no other node has it; else `mm<k>`, k being its place among all nodes in code order (1-based), `mm<k>_2` when a written id already takes that | `node research`, `node mm7` |

Items without a position are laid out automatically and keep their place once moved.

A mindmap node written as a bare line (`Goals`) or with brackets only (`[User research]`) has no id of its own, and neither do nodes that repeat a written id; their `mm<k>` ids change when lines are added or moved above them. The editor carries their metadata along with every edit, on the canvas or in its Code panel: a node is matched by its path of labels from the root and its rank among siblings with the same label, else by its label. A text editor outside mmdx does not move the `%%@` lines, so there the metadata stays with the number. Give a node an id (`goals[Goals]`) to tie its metadata to it for good.

A state diagram's notes are numbered in code order too; the editor carries a note's metadata along when notes are added or removed before it, matching it by its state and side, then by order.

An edge that gets an id in the code (`A e1@--> B`) still reads what its line had under `A->B`; the editor moves it to `edge e1` on the next edit, and back when the id is removed. An icon or image node's size is not metadata: it is `h` / `w` in the node data, in the code (see [Flowchart content](/guide/flowchart)).

## Style resolution

A style is resolved in this order, later wins:

1. the style's default of the item kind (`flowchart.node` in Clean, …), with its palette references resolved by the theme;
2. the diagram's base style of the kind (`%%@ style.node _base {…}`);
3. the preset — from metadata (`"preset":"warn"`) or a Mermaid class with a preset's name (`A:::core`);
4. Mermaid `classDef` / `style` / `linkStyle`;
5. the item's own metadata.

Nothing is per shape, and a preset never sets a shape: an item's shape is its own, its code's or the style's default. `shape` is not a preset key, so Save as preset keeps none and Reset style keeps the item's shape.

Presets are the diagram's own (`%%@ style.<kind> <name>`): themes and styles ship none, and a Mermaid shape or line type picks none (a cylinder, a diamond, a dotted or a thick line is drawn with the item type's default). A diagram of an earlier version that names a preset of the old built-in themes (`"preset":"core"`, `A:::db`) keeps loading: those items draw with the standard look, and the editor's Problems list says "Preset “core” is not defined in this diagram", with the fixes **Add the preset “core” as it was** (the preset of earlier versions, written into the diagram; a preset that drew a shape, like `db`, gives that shape to its items in the Mermaid code) and **Remove the preset name**. A diagram preset that still sets a shape is listed too, with the fix **Give its items the shape**.

## Colours

Colours in metadata and presets are usually palette references, so a diagram restyles itself when its theme changes:

| Value | Meaning |
|---|---|
| `"#d4e63a"` | A literal colour — the same in every theme |
| `"@lime"` | A palette colour — each theme has its own `lime` |
| `"@sand~=349.3,+53.5,-5.7"`, `"@lime~+12,-5,+8"` | A palette colour shifted by hue, saturation and lightness; the same shift applies to every theme's colour of that name (`=` sets the hue instead of shifting it, used for greys) |

A diagram can also define its own palette colours with `%%@ style.palette <name> {"color":"#…"}`. See [Themes](/guide/themes#palette-references).

## The theme is not in the file

A diagram does not carry a theme: the theme belongs to the component that shows it (the `theme` / `theme-dark` attributes, else the user's pick, else Default Light or Default Dark following the light / dark scheme). Files that still name a theme (`canvas.theme`, written before 0.2) keep loading; the field is dropped and the next save writes the file without it. The style, by contrast, is the diagram's: `canvas.style` names it, so a hand-drawn diagram stays hand-drawn in every viewer and theme.

## Plain .mmd files

Plain Mermaid files open too: they simply have no `%%@` lines, and every item is laid out automatically until it is moved or styled. A diagram with nothing to store stays pure Mermaid: no header and no `%%@` lines are written.

## Portable export

**Export → Portable Mermaid (.mmd)** writes a `.mmd` file with generated `classDef` / `linkStyle` lines instead of `%%@` lines, so stock renderers (GitHub, GitLab, Notion…) show the colours. Positions are lost there: stock Mermaid always lays the diagram out itself. Icon tokens in labels and `::icon()` are code and stay; pictures and catalogue shapes kept in metadata (`img`, `shape`) have no Mermaid syntax and are left out, and the editor says how many after the export and in its Plain Mermaid dialog ("1 image and 2 shapes are mmdx-only and are not in the portable file"; an image not chosen yet does not count).

## Working with the format in code

`@mmdx/studio/core` reads and writes the format without a DOM:

```ts
import { splitSource, joinSource, metaToLines, checkMetaLine } from '@mmdx/studio/core';

const { doc, diagnostics } = splitSource(source); // doc.code: Mermaid only; doc.meta: the parsed metadata
doc.meta.nodes ??= {};
doc.meta.nodes['a'] = { ...doc.meta.nodes['a'], x: 120, y: 80 };
const next = joinSource(doc); // Mermaid, the header comment, then the %%@ lines in a fixed order

checkMetaLine('%%@ node a {"x":1}'); // { kind: 'node', id: 'a', data: { x: 1 }, known: true, dropped: [] }
```

See [`@mmdx/studio/core`](/api/core) for the full API.
