# Themes

mmdx keeps colours and looks apart. A **theme** is colours only: a palette of named colours, a few of them role colours such as the page and the outlines. A **style** is how the standard items of every diagram type look — sizes, corners, line widths, arrows, fonts, hand-drawn lines and fill patterns — and it refers to colours only by their palette names. The host picks the theme, and light and dark themes are linked, so a diagram follows the page's light / dark mode; the diagram picks its style, so a hand-drawn diagram stays hand-drawn wherever it is shown. Presets belong to neither: they are the diagram's own.

## A theme file

A theme is identity plus a palette. Only the base theme (Default Light) defines every name; other themes `extend` it and store only what they change:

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

| Theme key | Holds |
|---|---|
| `id`, `name`, `extends` | Identity and the theme it builds on (`default-light` when omitted) |
| `appearance`, `counterpart` | `light` or `dark`, and the linked theme of the other appearance |
| `palette` | Named colours (`"sky": "#cfe8ff"`, referenced as `@sky`), the role colours among them |
| `schemaVersion`, `description`, `source` | The file format version (2), a description and where a generated theme comes from |

Any other key — the item sections, `canvas` and `font` of earlier theme files — is reported (`theme.not-colour`) and ignored. Version-1 files load the same way, with their palette. The [theme file reference](/api/theme-file) lists every key.

### Role colours

Some palette names are roles the styles draw with, which every theme sets for its own page:

| Role | Colours |
|---|---|
| `page` | The page background of the page settings |
| `canvas` | The default background of every diagram (Default Light leaves it unset: no background) |
| `grid` | The page grid lines |
| `border` | The outlines of nodes, participants, notes and tables |
| `lifeline` | Sequence lifelines |

Default Light's palette also holds the Mermaid colours (`mermaid-fill`, `mermaid-border`, `mermaid-text`, `mermaid-line`, `mermaid-cluster`, `mermaid-cluster-border`, `mermaid-note`, `mermaid-lifeline`, `mermaid-activation`) that the Mermaid style draws with, so every theme has them; Default Dark holds Mermaid Dark's, and the built-in dark themes extend Default Dark, so the Mermaid style reads on a dark page too. The built-in themes' `border` and `lifeline` stand out on their page at 3:1 or more. The colour pickers do not offer the role names (except `page` in the page toolbar) or the Mermaid colours, and a picked colour is never stored relative to one of them.

## Extends

A theme names the theme it builds on in `extends` (`default-light` when omitted). Its palette is merged over that theme's, name by name, so a theme that only changes a few colours is a few lines long. A component that loads a theme whose base it does not have loads the base too (see [Theme sources](#theme-sources)). Styles extend styles the same way (`clean` when omitted).

## Palette references

Colours in styles and diagrams are usually references to the palette, not literal colours:

| Value | Meaning |
|---|---|
| `"#d4e63a"` | A literal colour — the same in every theme |
| `"@sky"` | The palette colour `sky` — each theme has its own |
| `"@sand~=349.3,+53.5,-5.7"`, `"@lime~+12,-5,+8"` | A palette colour shifted by hue, saturation and lightness; the same shift is applied to every theme's colour of that name (`=` sets the hue instead of shifting it, for greys) |

When a user picks a colour in the editor, it is stored as the nearest palette colour plus a shift, so it follows theme switches too. A name the theme does not have falls back to the base theme's palette. A diagram can add its own palette colours (`%%@ style.palette <name> {"color":"#…"}`).

`@mmdx/studio/core` exposes the same resolution: `resolveColor(value, palette)` and `relativeColor(hex, palette)`.

## Styles

A style defines how the standard items of every diagram type look: a `look` (font, hand-drawn %, fill style, hand-drawn font), the page defaults (`canvas`) and one default per item type of each diagram type — node, group and edge of a flowchart; participant, lifeline, activation, message, note, block, box and the layout of a sequence diagram; and so on. Its colours are palette names, so every theme recolours it. A style holds no presets and nothing per shape. See the [style file reference](/api/theme-file#style-file).

### Picking a style

A diagram picks its style in its page settings; without one it is drawn with Clean:

```mmdx
%%@ canvas {"v":1,"style":"sketch"}
```

In the editor, the page toolbar and Properties → Page have a **Style** choice, and Properties → Page a **Hand-drawn** slider. The viewer and the host pick only the theme, as before: switching the theme recolours the diagram, its style stays.

```mermaid controls="zoom code"
flowchart LR
  a([Request]) --> b{Cached?}
  b -->|yes| c[Serve]
  b -->|no| d[(Database)]
  d --> c

%%@ canvas {"v":1,"style":"sketch"}
```

### Built-in styles

| Style | Id | Look |
|---|---|---|
| Clean | `clean` | The standard mmdx look: crisp lines and solid fills. The base style every other style extends |
| Sketch | `sketch` | Clean drawn by hand: `handDrawn: 60`, `fillStyle: hachure` |
| Mermaid | `mermaid` | Stock Mermaid's classic look: `#ECECFF` fill, `#9370DB` border, `#333` text and lines, `"trebuchet ms"` 16 px, Mermaid's subgraph, note and lifeline colours and sizes from Mermaid's defaults |

The built-in styles are bundled in every component and are also files in `@mmdx/studio/styles/*` (`clean.style.json`, `sketch.style.json`, `mermaid.style.json`). With the Mermaid style and the Mermaid Default or Mermaid Dark theme, a diagram looks as stock Mermaid draws it.

### Hand-drawn and fill styles

`look.handDrawn` (0–100) draws every item's lines by hand: `0` is crisp, Sketch uses `60`. A diagram overrides its style's value with `%%@ canvas {"handDrawn": 40}`. The lines are seeded per item, so the picture is the same on every render, in the diff and in exports; layout, hit testing, ports and alignment use the crisp geometry. `look.handFont` is a font used while the diagram is hand-drawn.

`fillStyle` paints a fill `solid`, `hachure`, `cross-hatch`, `dots`, `zigzag` or `none`. The style's `look.fillStyle` is the default; an item, a preset or the diagram's base style overrides it, and the editor shows a **Fill style** field for every item that has a fill:

```mmdx
%%@ style.node _base {"fillStyle":"cross-hatch"}
%%@ node cache {"fillStyle":"dots"}
```

Before the look is applied, every label is checked against what is behind it (its halo, else its item's fill): one that does not reach 4.5:1 there (3:1 for large text) — the theme's text on a dark palette colour picked as a fill, a classDef's colour on a fill of another theme — takes the theme's text colour, the paper colour, black or white, the first that reads. Labels on a patterned fill get a halo, and a fill the colour of the page is hatched in the outline's colour at 35 %. A label that would not stand out on the page once its fill is hatched or removed — light text drawn for a dark fill, as on a mindmap's root — takes the fill's colour (else the outline's, else the theme's text colour), and that fill is hatched fainter. The portable Mermaid export of a hand-drawn diagram carries `config.look: handDrawn` in its frontmatter; the percentage and the fill styles have no Mermaid equivalent.

### Presets live in the diagram

A preset is a named look the diagram defines for itself and its items use, by metadata or by a Mermaid class of that name:

```mmdx
%%@ style.node core {"fill":"@lime","stack":true}
%%@ node api {"preset":"core"}
```

or, in the code, `api:::core`. Themes and styles ship no presets, and a Mermaid shape or line type picks none. A preset never sets a shape: the editor's preset picker lists Default, the diagram's presets and Save as preset, each tile drawn in the selected item's own shape. A diagram of an earlier version that names a preset of the old built-in themes keeps loading; its items draw with the standard look, and the editor's Problems list offers to add the preset as it was. See [The .mmdx format](/guide/mmdx-format#style-resolution).

### Registering styles

`registerStyles(files)` registers style files into the shared registry, like `registerThemes`, and returns the validation diagnostics; every element entry exports it. A host that keeps styles elsewhere gives `<mmdx-viewer>`, `<mmdx-editor>` and `<mmdx-diff>` a `styleSource` (see [Styles adapters](/api/adapters#styles)):

```ts
import { registerStyles } from '@mmdx/studio/viewer';
import house from './house.style.json';

registerStyles([house]);   // a diagram with %%@ canvas {"style":"house"} draws with it
```

A diagram that names a style the page does not have is drawn with Clean, with an info diagnostic (`style.missing`).

## Light and dark pairs

Every theme has an `appearance` (`light` or `dark`) and names the linked theme of the other appearance in `counterpart`. When a component's chrome is dark and its `theme-dark` is `auto`, it shows the counterpart of its `theme`. A theme without a usable link falls back to the house pair, Default Light and Default Dark. A theme the user picks in the theme menu always follows the light / dark toggle through its link (see [How a component picks its theme](#how-a-component-picks-its-theme)). The diagram's style is the same in both.

```html
<!-- GitHub Light on a light page, GitHub Dark on a dark one -->
<mmdx-viewer src="/arch.mmdx" theme="github-light" theme-dark="auto"></mmdx-viewer>

<!-- a fixed dark theme while the chrome is dark -->
<mmdx-viewer src="/arch.mmdx" theme="github-light" theme-dark="dracula"></mmdx-viewer>
```

## Built-in themes

| Light | Dark |
|---|---|
| Default Light (`default-light`) | Default Dark (`default-dark`) |
| GitHub Light (`github-light`) | GitHub Dark (`github-dark`) |
| Catppuccin Latte (`catppuccin-latte`) | Catppuccin Mocha (`catppuccin-mocha`) |
| Rosé Pine Dawn (`rose-pine-dawn`) | Dracula (`dracula`) |
| Mermaid Default (`mermaid-default`) | Mermaid Dark (`mermaid-dark`) |

Default Light and Default Dark are bundled: Default Light is part of every component, Default Dark loads as a chunk of the library on first use. The others are files in `@mmdx/studio/themes/*` (`github-light.theme.json`, …, with a manifest `index.json`); load them through a [theme source](#theme-sources) or [register](#registering-themes) them. Mermaid Default and Mermaid Dark hold stock Mermaid's colours; with the Mermaid style they show a diagram as stock Mermaid draws it. The ids `studio`, `baseline` and `studio-dark` of earlier versions are still accepted.

The `theme` control adds the light / dark toggle and the theme menu to a viewer; switch between the registered themes here (this page registers only the bundled pair):

<MmdxDemo example="microservice-patterns" controls="zoom theme" />

## How a component picks its theme

A diagram does not carry a theme: the theme belongs to the component that shows it. Each component resolves it in this order:

1. a theme the user picked in this component's theme menu during this session;
2. the host's `theme` attribute — and while the chrome is dark, `theme-dark` (`auto`: the counterpart of `theme`; a `theme` that is already dark stays);
3. the user's pick remembered in the component's storage, per component kind (`viewer.theme`, `editor.theme`, `diff.theme`);
4. Default Light or Default Dark, following the chrome's light / dark scheme.

A picked theme always follows the light / dark toggle: picking a theme picks its family. Pick GitHub Light, switch the chrome to dark, and the diagram is shown in GitHub Dark; switch back and it is GitHub Light again. A theme with no linked theme of the other appearance is shown in its own appearance only; in the other one the diagram uses Default Light or Default Dark, and the picked theme comes back with its appearance. The toggle never changes the pick itself, and picking a theme never switches the chrome (see [`ui`](/guide/styling#light-dark-and-auto)). Picking a theme never writes the document.

The theme menu lists the themes of the chrome's current appearance — the light themes while the chrome is light, the dark ones while it is dark — with the theme the diagram is drawn in ticked; with nothing picked, that is Default Light or Default Dark. (A host's `theme` of the other appearance without `theme-dark` is listed and ticked too, as it is what the diagram shows.) In the editor, in Edit mode, the menu has a second column, **Styles**: the built-in styles and the host's, with the diagram's style ticked; picking one writes `%%@ canvas {"style": …}` as the page toolbar's Style choice does (one undo step). The viewer and the diff show the themes only, since the style belongs to the diagram. ↑ / ↓ move within a column, ← / → between the columns, Esc closes the menu; in a narrow component the two columns stack. With the editor's `editThemes` feature (on in `<mmdx-studio>`), **Edit theme…** ends the Themes column and **Edit style…** the Styles column; they send `mmdx-edit-themes` for the host to open its theme or style editor.

The viewer shows the theme menu with `controls="theme"`; the editor and the diff show it by default. Hosts that set `ui` themselves can hide the light / dark toggle and keep the menu: `scheme-toggle="false"` on the viewer, the `schemeToggle` feature on the editor.

## Theme sources

A component looks up a theme id in the shared registry. A built-in id loads on demand. Any other id is loaded through a `ThemeSource` — the component's `themeSource` property, else the one set with `configure({ themeSource })` — and registered; a theme that extends another unknown theme pulls that one in too. When no source has the theme, the diagram is drawn with Default Light and the component reports an info diagnostic (`theme.missing`).

```ts
import { configure } from '@mmdx/studio/viewer';
import { fetchThemeSource } from '@mmdx/studio/adapters';

// a manifest { "themes": ["default-light.theme.json", …] }, files resolved relative to it
configure({ themeSource: fetchThemeSource('/themes/index.json') });
```

To serve the built-in theme files, copy `node_modules/@mmdx/studio/themes/` to your site (the folder has an `index.json` manifest). A `ThemeSource` is `{ list(), get(id), subscribe?(cb) }`; write your own for any backend. `@mmdx/studio/adapters` has `fetchThemeSource(manifestUrl)`, `memoryThemeStore(themes)` and `localStorageThemeStore(storage, base?)`.

## Registering themes

`registerThemes(files)` registers theme files into the shared registry every component reads, with no fetch; the theme menus list them. It is exported by every element entry and returns the validation diagnostics. Import the files you want from `@mmdx/studio/themes/*`:

```ts
import { registerThemes } from '@mmdx/studio/viewer';
import { BUILTIN_THEMES } from '@mmdx/studio/core';
import github from '@mmdx/studio/themes/github-light.theme.json';
import githubDark from '@mmdx/studio/themes/github-dark.theme.json';

registerThemes([...BUILTIN_THEMES, github, githubDark]);
```

After `registerThemes(BUILTIN_THEMES)` the components load nothing for Default Light and Default Dark. `registerBuiltinThemes()` resolves once both are registered. A file with the id of a registered theme replaces it, and open components redraw. This is the way to go in [sandboxed iframes](/guide/sandboxed-iframes), where a `themeSource` that fetches does not work.

In Node, `renderToSvg` and the Markdown plugins use their own context; register extra themes there (see [Server-side rendering](/guide/ssr#themes)).

## Validation

Theme and style files are untrusted input. They are validated when loaded, registered or saved, and invalid values are dropped with a diagnostic; the rest of the file still applies. `validateTheme(file)`, `migrateTheme(file)` and `validateStyle(file)` from `@mmdx/studio/core` run the same checks.

## The theme and style editors

Two components edit them, each with its controls on the left half and a preview on the right half:

- [`<mmdx-theme-editor>`](/components/theme-editor) edits a theme's colours: on its Colours page the name, four base colours (background, surface, text, lines) and six accents, from which every named colour is derived, and on its All colours page the role colours and every named colour. It opens a new draft with stock Mermaid's colours (Mermaid Default, or Mermaid Dark while the UI is dark; Default Light or Default Dark when its theme source lacks them); Use theme loads another theme into it, Import a file. The preview shows the theme in each style.
- [`<mmdx-style-editor>`](/components/style-editor) edits a style: on its Global page the name, hand-drawn %, fill style, corner radius, line weight, font and text size and connectors for every diagram type, and on a page per diagram type that type's own settings (fills, lines, layout options). It opens a draft with stock Mermaid's look; Use style loads another style into it, Import a file. The preview shows the style in each theme.

Built-in and shipped themes and styles are read only: editing one starts a copy, saved under a new id. Themes are saved through a `ThemeStore`, styles through a `StyleStore`; both are validated and registered in the shared registry, so open viewers and editors redraw with them:

```ts
import '@mmdx/studio/theme-editor';
import '@mmdx/studio/style-editor';
import { fetchThemeSource, localStorageAdapter, localStorageThemeStore } from '@mmdx/studio/theme-editor';
import { localStorageStyleStore } from '@mmdx/studio/style-editor';

const base = fetchThemeSource('/themes/index.json');  // the shipped themes, read only
const te = document.querySelector('mmdx-theme-editor')!;
te.source = base;
te.store = localStorageThemeStore(localStorageAdapter(), base);
const se = document.querySelector('mmdx-style-editor')!;
se.store = localStorageStyleStore(localStorageAdapter());
se.themeSource = base;  // the style previewed in each of these themes
```

<MmdxDemo kind="theme-editor" />
