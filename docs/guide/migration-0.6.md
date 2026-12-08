# Migrating to 0.6

0.6 splits what a theme held in two: a theme is colours, and how the items look is a style. Presets move into the diagrams that use them, the theme editor edits a draft, and an embedded diagram takes the mouse wheel only once you click it. Diagrams that use only the built-in themes and no presets look the same, apart from the new layout of diagrams without stored positions, the built-in styles' new text sizes and the other changes listed under [Changes a host may notice](#changes-a-host-may-notice). This page lists everything a host can notice, with what to do.

## Changes that need an edit

### Theme files hold colours only

A theme file (`schemaVersion: 2`) is its `palette`, its `appearance` and its linked theme (`counterpart`). The palette has five role colours besides the hues: `page`, `canvas` (the default background of every diagram), `grid`, `border` and `lifeline`. Any other key of an earlier theme file — `font`, `canvas` and the sections `flowchart`, `sequence`, `er`, `mindmap` and `state` — is reported (`theme.not-colour`) and ignored, and `ThemeFile` no longer has them. Sizes, fonts and item looks go into a style file, which a diagram names with `%%@ canvas {"style": …}`. Default Light's own sizes, fonts and looks are the built-in style Clean, so a style of your own extends it and stores only what differs.

```json
// before: ocean.theme.json (0.5)
{
  "id": "ocean", "name": "Ocean", "extends": "default-light",
  "palette": { "sky": "#cfe8ff" },
  "font": "Inter, sans-serif",
  "canvas": { "background": "#f8fbff" },
  "flowchart": { "node": { "radius": 12 }, "nodePresets": { "core": { "fill": "@sky" } } }
}
```

```json
// after: ocean.theme.json — colours only
{
  "id": "ocean", "name": "Ocean", "extends": "default-light", "schemaVersion": 2,
  "palette": { "sky": "#cfe8ff", "canvas": "#f8fbff" }
}
```

```json
// after: ocean.style.json — how the items look, in every theme
{
  "id": "ocean", "name": "Ocean", "extends": "clean",
  "look": { "font": "Inter, sans-serif" },
  "flowchart": { "node": { "radius": 12 } }
}
```

Register the style like a theme (every element entry exports `registerStyles`), or give the components a `styleSource`, and name it in the diagrams:

```ts
import { registerStyles } from '@mmdx/studio/viewer';
import ocean from './ocean.style.json';

registerStyles([ocean]); // returns the validation diagnostics
```

```
%%@ canvas {"style":"ocean"}
```

A diagram that names no style uses Clean. The theme's presets (`nodePresets` above) go into the diagrams: see the next section. See [Themes](./themes) and the [theme file and style file reference](/api/theme-file).

### Presets are the diagram's own

Themes and styles hold no presets. A preset is a `%%@ style.<kind> <name> {…}` line of the diagram that uses it, so Default Light's presets (`core`, `api`, `db`, `sync`, `lane`, …), a theme's `…Presets` keys and the page presets (Whiteboard, Grid paper, Technical, Slide) are gone. Mermaid shapes and lines no longer pick presets — a cylinder took `db`, a diamond `decision`, a dotted line `sync` and a thick line `strong` — and ER attributes have no built-in looks. Items that name a preset the diagram does not define are drawn with the standard look of their style.

```
%% before: the preset came from the theme
flowchart LR
  api[API]:::core --> db[(Orders)]
```

```
%% after: the diagram defines it
flowchart LR
  api[API]:::core --> db[(Orders)]
%%@ style.node core {"fill":"@sky"}
```

You need not write these by hand: open the diagram in the editor (or the studio), and its Problems list offers a fix for each.

| Problem | Fix |
|---|---|
| An item or a Mermaid class names a preset the diagram does not define | **Add the preset “…” as it was** (the preset as the earlier theme had it, its shape moved onto its items), or **Remove the preset name** |
| A page preset (`%%@ canvas {"preset":"technical"}`) | **Write its settings into the page**, or **Remove the page preset name** |
| A preset sets a shape | **Give its items the shape** |
| An ER table uses the attribute looks of earlier versions | **Write them as bold, italic and colour** |

Then save the diagram.

### A preset never sets a shape

`shape` and `for` in a preset are ignored, and `for` is gone from `StyleProps` and `ItemMeta`. An item's shape is its own (its metadata's `shape`), its Mermaid code's or its style's default. Write the shape on the items, or let the Problems list do it:

```
%% before
%%@ style.node store {"shape":"cylinder","fill":"@sand"}
%%@ node orders {"preset":"store"}

%% after
%%@ style.node store {"fill":"@sand"}
%%@ node orders {"preset":"store","shape":"cylinder"}
```

### Nothing is per shape

`nodeShapes` and `participantShapes` are gone from theme files (a style file drops them with `style.no-shapes`) and from `ResolvedTheme`. A style has one look per item type, whatever its shape; style particular items with a preset or their own metadata.

### The wheel

`wheel` is `zoom` in every component: the plain wheel zooms at the pointer, Shift + wheel and a sideways scroll pan. The new `wheel-activation` (`wheelActivation`) decides when the wheel reaches the diagram: `focus` (the default) only once the diagram is active — clicked, tapped or tabbed to — so scrolling a page past an embedded diagram scrolls the page; `always` at once, as in a full-page app.

| 0.5 | 0.6 |
|---|---|
| Viewer, default: only ⌘ / Ctrl + wheel zooms (`wheel="ctrl"`) | The wheel zooms once the diagram is active. For the old behaviour: `wheel="ctrl" wheel-activation="always"` |
| Editor, diff, studio and History, default: the wheel pans, ⌘ / Ctrl + wheel zooms (`wheel="always"`) | The wheel zooms once the diagram is active. For the old behaviour: `wheel="always" wheel-activation="always"` |
| A full-page editor or studio | Add `wheel-activation="always"`, so the first wheel reaches the canvas |

```html
<!-- an editor that fills the page -->
<mmdx-editor wheel-activation="always" style="height: 100vh"></mmdx-editor>
```

### The theme editor edits a draft

`<mmdx-theme-editor>` always edits a draft. Without `theme` it opens a new draft with stock Mermaid's colours (Mermaid Default, or Mermaid Dark while the UI is dark, when the `source` has the shipped themes; else Default Light / Default Dark) instead of opening Default Light. `theme`, the `theme` property and `select(id)` load a theme into the draft: a theme the store saved is edited in place, a built-in or source theme starts a copy, which **Save** stores under an id made from its name. An unknown `theme` opens a new draft, and `select()` of an unknown id resolves `false`.

```ts
// before: opened ocean for editing
te.theme = 'ocean';

// after: loads ocean into the draft; false when there is no such theme
if (!(await te.select('ocean'))) console.warn('no theme "ocean"');
te.startedFrom; // 'ocean': the theme the draft was loaded from
te.themeId;     // the id Save writes
```

`importText()` and **Import…** load the file into the draft instead of saving it; save it with `save()`. It is stored under its own id when no theme has it, else under an id made from its name; a file with a built-in theme's id is refused.

```ts
// before: imported and saved
await te.importText(text);

// after: imported into the draft, then saved
if (await te.importText(text)) await te.save();
```

After **Delete** the editor opens a new draft. The default store starts empty: give the editor a `source` (for example `fetchThemeSource('/themes/index.json')`) for themes to start from.

## Changes a host may notice

| Change | What to check |
|---|---|
| The theme editor's theme list, font and page settings, preset and item tiles, tile zoom and editable sample code are gone; its pages are **Colours** and **All colours**, and **Use theme**, **Import…**, **Save as new**, Revert to file, Publish and Delete are in its header and ⋯ menu | Host instructions or tests that referred to the old controls |
| The `teSamples` and `teZoom` storage keys are no longer read or written | Nothing; a host may clear them |
| The theme editor's `te.*` message keys changed, and `theme.follow` is gone; the style editor's keys and the viewer's `view.clickToZoom` (the "Click to zoom" hint) are new | A host's translation catalog: take the keys from [Configuration](/api/configuration) |
| The theme menu lists only the themes of the current light / dark mode, ticks the theme drawn, and has no **Follow light / dark** entry: a picked theme follows the light / dark toggle through its linked theme, and one without a linked theme gives way to Default Light or Default Dark in the other mode | Nothing, unless users relied on a picked theme staying in the other mode |
| The studio's **Theme editor** button is **Theme & style**, a dialog with the theme editor and the style editor under two tabs | Host instructions that named the button |
| Flowcharts, state and ER diagrams without stored positions are laid out as stock Mermaid lays them out (dagre) | Pictures of such diagrams in tests or screenshots; diagrams with stored positions keep them |
| Sequence messages and ER relationships take the line colour (`@line`) in the light themes | Snapshot tests of rendered diagrams |
| The built-in styles use one text scale per diagram type. Clean and Sketch: node, state, message and block labels 16 px, subgraph, composite and box titles 15, edge, transition and relationship labels and notes 14, sequence participants 18 (was 30) in smaller heads, ER tables 17 / 15; Mermaid: 16 px throughout (the mindmap root 20). Diagrams without stored sizes come out a little smaller | Pictures and snapshot tests of rendered diagrams; to keep the old sizes, set them in a style of your own (`extends: "clean"`) or in the diagram's presets |
| Connectors are drawn on the layer of the items they join: a subgraph (composite state, ER subgraph) is drawn with everything in it, and a link over the frames of the subgraphs that hold its ends | Snapshot tests of rendered diagrams (the order of the elements changed) |
| Sequence diagrams: a box keeps a title area above its participants, set by the new `pad` and `padTop` of the style's `sequence.box` (12 and 18 in Clean and Sketch, 10 and 10 in Mermaid) or per box, so a box with a title is taller; message labels wrap to 90% of their arrow, at most three lines; participant heads placed by hand closer than 10 px are pushed apart | Snapshot tests of sequence diagrams; a style of your own may set `sequence.box.pad` and `padTop` |
| Borders and lifelines stand out on the page at 3:1 or more: darker in Catppuccin Latte and Rosé Pine Dawn, borders lighter in Catppuccin Mocha, GitHub Dark and Default Dark; Default Light's green and teal mindmap branches are a little darker | Snapshot tests of rendered diagrams |
| The built-in dark themes (GitHub Dark, Catppuccin Mocha, Dracula) extend Default Dark instead of Default Light, and Default Dark holds Mermaid Dark's colours for the Mermaid style | A theme of yours that extends one of them inherits Default Dark's values where it sets none |
| A label whose colour does not reach 4.5:1 on its fill or halo (3:1 for large text) is drawn in the theme's text colour, the paper colour, black or white, whichever reads first; this includes a colour the diagram sets (`color:white`, `rgb()`, `#hex`) | Diagrams that rely on a low-contrast label colour; snapshot tests |
| Sequence diagrams: autonumber digits and block tags take white or black, whichever reads on their disc or tag; box titles take the box's text colour, else the theme's title colour, instead of a fixed dark grey; number discs, block tags and labels on the line are drawn solid under Sketch and the other fill styles | Snapshot tests of sequence diagrams |
| `<a href>` and markdown `[text](url)` in labels are drawn as links through the link policy | Labels that showed such markup as text |
| The core and viewer bundles are about 22 kB (gzip) larger, for the Mermaid layout | Size budgets of a host's bundle |

## New in 0.6

- Styles: the built-in Clean, Sketch and Mermaid (`@mmdx/studio/styles/*`), hand-drawn lines and fill styles, `registerStyles`, `styleSource`, `memoryStyleStore` and `localStorageStyleStore`; see [Themes](./themes).
- The themes Mermaid Default and Mermaid Dark: with the Mermaid style, a diagram looks as stock Mermaid draws it.
- [`<mmdx-style-editor>`](/components/style-editor) and the new [`<mmdx-theme-editor>`](/components/theme-editor); the studio's **Theme & style** dialog.
- `wheel-activation` on the viewer, the editor, the diff and the studio.
- Links in label text, and the editor toolbar's **Link**.
- Sequence box settings `pad` and `padTop`, in the style (**Boxes** on the style editor's Sequence page) and per box (Properties).
