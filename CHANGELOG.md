# Changelog

All notable changes to `@mmdx/studio` (named `mmdx` before 0.3.0). The project follows [semantic versioning](https://semver.org/); below 1.0, a minor version may change public API, listed under **Breaking changes** (**Changed (breaking)** in earlier entries).

## 0.6.0 — 2026-12-07

Themes and styles, a style editor and a new theme editor.

### Highlights

- **Themes and styles.** A theme is colours; how the items look is a style, which each diagram picks with `%%@ canvas {"style": …}`: Clean (the standard look), Sketch (hand-drawn, hatched fills), Mermaid (stock Mermaid's classic look) or one of the host's. With the new Mermaid Default and Mermaid Dark themes and the Mermaid style, a diagram looks as stock Mermaid draws it.
- **Hand-drawn lines and fill styles.** A style or a diagram draws its items by hand (0–100 %) and fills them solid, hatched, cross-hatched, dotted, zigzagged or not at all; the picture is the same on every render, in the diff and in exports.
- **A style editor and a new theme editor.** `<mmdx-style-editor>` edits a style and `<mmdx-theme-editor>` works the same way: a draft, **Use style** / **Use theme** to load one, then **Save**. In the studio both open from one **Theme & style** button.
- **Laid out as stock Mermaid.** Flowcharts, state and ER diagrams without stored positions are arranged as Mermaid arranges them.
- **Diagrams act like images until you use them.** Scrolling a page past an embedded diagram scrolls the page; click, tap or Tab to the diagram and the wheel zooms it.
- **Links in labels.** `<a href>` and markdown `[text](url)` in label text are drawn as links and open in View mode.

### Breaking changes

See the guide **Migrating to 0.6** for before and after examples.

- Theme files hold colours only (`schemaVersion: 2`): a theme is its `palette`, with the role colours `page`, `canvas`, `grid`, `border` and `lifeline`, its `appearance` and its linked theme (`counterpart`). A theme's `font`, `canvas` and diagram-type sections (`flowchart`, `sequence`, `er`, `mindmap`, `state`) are reported and ignored, and `ThemeFile` no longer has them. Move sizes, fonts and item looks into a style file (`*.style.json`, registered with `registerStyles` or a `styleSource`) and name it in the diagram with `%%@ canvas {"style": …}`; Default Light's sizes, fonts and looks are now the Clean style.
- Presets are the diagram's own (`%%@ style.<kind> <name> {…}`): themes and styles hold none, so a theme's `…Presets` keys, Default Light's presets (`core`, `api`, `db`, `sync`, `lane`…) and the page presets (Whiteboard, Grid paper, Technical, Slide; `%%@ canvas {"preset": …}`) are gone. Mermaid shapes and lines no longer pick presets (a cylinder `db`, a diamond `decision`, a dotted line `sync`, a thick line `strong`) and ER attributes have no built-in looks. Items that name a missing preset are drawn with the standard look; the editor's Problems list adds the preset to the diagram as it was, writes a page preset's settings into the page and writes ER attribute looks as bold, italic and colour.
- A preset never sets a shape: `shape` and `for` in a preset are ignored, and `for` is gone from `StyleProps` and `ItemMeta`. An item's shape is its own, its code's or the style's; for a preset that set one, the Problems list offers "Give its items the shape".
- Nothing is per shape: `nodeShapes` and `participantShapes` are gone from theme files and from `ResolvedTheme`. Style the item type in a style file, or the items themselves.
- `wheel` defaults to `zoom` in every component (the viewer's was `ctrl`; the editor's, the diff's, the studio's and History's `always`), and an embedded diagram takes the wheel only once it is active (`wheel-activation`, default `focus`). In a full-page app set `wheel-activation="always"`; `wheel="ctrl" wheel-activation="always"` is the viewer's old wheel and `wheel="always" wheel-activation="always"` the editor's.
- `<mmdx-theme-editor>` edits a draft. Without `theme` it opens a new draft with stock Mermaid's colours instead of Default Light; `theme`, the `theme` property and `select(id)` load a theme into the draft (a saved theme is edited in place, a built-in or source theme starts a copy, saved under an id made from its name; an unknown `theme` opens a new draft and `select()` of an unknown id resolves `false`). `importText()` and **Import…** load the file into the draft instead of saving it (**Save** stores it under its own id when no theme has it), and a file with a built-in theme's id is refused. After **Delete** the editor opens a new draft, and the default store starts empty instead of holding the built-in themes.
- Theme editor: the theme list, the font and page settings, the preset and item tiles, the tile zoom and the editable sample code are gone, and with them the `teSamples` and `teZoom` storage keys.
- Message keys: the `te.*` keys of the theme editor changed and `theme.follow` is gone. Update your translations.

### New

- Styles for hosts: `registerStyles`, a `styleSource` option and property on the viewer, the editor, the diff and the theme editor, `StyleSource`, `StyleStore`, `memoryStyleStore` and `localStorageStyleStore`; in `@mmdx/studio/core` `validateStyle`, `BUILTIN_STYLES`, `BASE_STYLE_ID`, `FILL_STYLES`, `PALETTE_ROLES` and the types `StyleFile`, `StyleInfo`, `LookSettings`, `FillStyle` and `PaletteRole`. The built-in style files are in `@mmdx/studio/styles/*`.
- `%%@ canvas {"style": …}` picks a diagram's style and `%%@ canvas {"handDrawn": …}` its hand-drawn % over the style's; `fillStyle` sets how an item, a preset or the diagram's base style is filled. A hand-drawn diagram exports Mermaid's `look: handDrawn`.
- Themes Mermaid Default and Mermaid Dark (`@mmdx/studio/themes/mermaid-default.theme.json`, `mermaid-dark.theme.json`), stock Mermaid's colours.
- `<mmdx-style-editor>` (`@mmdx/studio/style-editor`, `StyleEditor`, React `MmdxStyleEditor`) edits how diagrams look. It opens a draft with stock Mermaid's look; **Use style** loads a built-in, host or saved style into it and **Import…** a `.style.json` file; **Save** writes back to the saved style you loaded, otherwise a new style under its name (built-in styles are never overwritten), and **Save as new** copies a saved one. Its **Global** page sets hand-drawn, fill style, corner radius, line weight, font and text size, connectors, arrow heads and the hand-drawn font for every diagram type; a page per diagram type holds that type's own settings. The style is previewed in every theme. `style-id` and `select()` load a style into the draft; events `mmdx-style-save`, `mmdx-style-saved`, `mmdx-style-dirty`, `mmdx-style-select` and `mmdx-style-close`.
- Theme editor: **Use theme** loads a built-in, site or saved theme into the draft and **Import…** a `.theme.json` file; **Save** writes back to the saved theme you loaded, otherwise a new theme under its name (built-in and site themes are never overwritten), and **Save as new** copies a saved one. Its **Colours** page has the name, the appearance, the linked theme, four base colours (background, surface, text, lines) and six accents from which every named colour is derived; **All colours** has the role colours and every named colour (picking one pins it). The theme is previewed in every style (`preview-style` picks the large one), one diagram type at a time. `ThemeEditor` has `saveAsNew()`, `showPage()`, `currentPage` and `startedFrom`, and `mmdx-theme-select` also fires for a new draft and an import.
- Studio: **Theme & style** opens the theme editor and the style editor in one dialog under two tabs. Each tab opens a new draft, and **Use theme** / **Use style** in the dialog's header load the diagram's or another theme or style; each tab keeps its changes while you switch, ⌘S saves the open one, and closing asks once about the unsaved changes of both. It replaces the **Theme editor** button.
- Editor: the page toolbar and Properties pick the diagram's style and Properties sets its hand-drawn %, and in Edit mode the theme menu has a Styles column; shape-like items have a **Fill style** field; the sequence page's block kind tags and the state page's coloured composites are page settings of their own.
- `wheel-activation` (`wheelActivation: 'focus' | 'always'`) on the viewer, the editor, the diff and the studio. While it is `focus`, the wheel and touch scroll or zoom the page over a diagram until you click it, tap it or Tab to it; then a thin ring shows it is active, and clicking outside, tabbing away or Esc gives the wheel back to the page. ⌘ / Ctrl + wheel over an inactive diagram shows a short "Click to zoom" hint. Markdown blocks, `upgradeMermaidBlocks()` and History behave the same.
- Links in label text: `<a href='…'>words</a>` in any label and `[words](url)` in a markdown string are drawn underlined in the link colour, through the link policy (a refused link is plain text). In the editor, while words of a label are selected, the toolbar's **Link** links them, changes their link or takes it off.
- Editor: dragging a connection dot back onto its own node creates a connector to itself (`A --> A`).
- Editor: with the `editThemes` feature (off by default), the theme menu has **Edit theme…** under the themes and **Edit style…** under the styles; they send `mmdx-edit-themes` with `{ tab: 'theme' | 'style' }` so the host can open its theme or style editor. In the studio they open the **Theme & style** dialog on that tab.
- The `WheelMode` and `WheelActivation` types (the `wheel` and `wheelActivation` options) are exported from `@mmdx/studio/viewer`, `/editor`, `/diff` and the studio entry.

### Changed

- The theme menu lists only the themes of the current light / dark mode, with the theme drawn ticked, and has no **Follow light / dark** entry: a theme you pick follows the light / dark toggle through its linked theme (GitHub Light while light, GitHub Dark while dark), and a theme without one gives way to Default Light or Default Dark in the other mode.
- A diagram without stored positions is laid out as stock Mermaid lays it out: flowcharts, state and ER diagrams with Mermaid's layout engine (dagre) and spacing, room for edge labels and Mermaid's subgraph rules (a subgraph linked from outside is laid out with the nodes around it; one on its own runs in its `direction`, else across its parent's). Node sizes stay mmdx's own; files with stored positions keep them, and diagrams with more than 500 links keep the faster layered layout. The layout engine adds about 22 kB gzip to core and the viewer: with the rest of this release, the viewer with its first flowchart is about 128 kB gzip (about 100 kB in 0.5.0) and the editor with its first flowchart about 270 kB (241 kB).
- Sequence messages and ER relationships take the line colour (`@line`) in the light themes, as flowchart edges do.
- Borders and lifelines are darker in Catppuccin Latte and Rosé Pine Dawn, and borders are lighter in Catppuccin Mocha, GitHub Dark and Default Dark, so they stand out on the page at 3:1 or more; the built-in dark themes extend Default Dark instead of Default Light.

### Fixes

- Mindmaps stay readable in every style and theme: a label drawn for a dark fill (the root's) takes a colour that reads once its fill is hatched or removed, with fainter hatching under it; a folded branch's +N badge keeps its fill under any fill style and its count reads on it; the green and teal branches of Default Light are a little darker, so every branch stands out from the page. The same rule fixes light text on hatched dark fills in other diagram types, such as a sequence diagram's `loop` tags under Sketch.
- The Mermaid style is readable in the dark themes: Default Dark, GitHub Dark, Catppuccin Mocha and Dracula draw it with Mermaid Dark's colours instead of dark grey text and lines on a dark page, and ER attributes and sequence block labels take the Mermaid text colour.
- Labels on a palette colour or another fill pick a colour that reads: a label below 4.5:1 on its fill or halo (3:1 for large text) is drawn in the theme's text colour, the paper colour, black or white, whichever reads first. This also applies to a label colour the diagram sets, and colour names (`color:white`) and `rgb()` are judged like `#hex` colours.
- Sequence diagrams: autonumber digits and block tags (`loop`, `alt`…) take white or black, whichever reads on their disc or tag; box titles take the theme's title colour instead of a fixed dark grey; labels on the line, number discs and block tags are no longer hatched through by Sketch and other fill styles.
- A connector to itself without stored sides is drawn beside its node instead of through it, and its two ends stay apart when one is dragged onto the other's side.
- A curved connector next to a subgraph no longer cuts its corner when its ports move after routing.
- Diff with Layout off: the Before and Merged pictures place a kept or changed item where the After version draws it and a removed one where the Before version drew it, also for items laid out automatically (they moved or landed elsewhere).

## 0.5.0 — 2026-11-14

Smart guides in the editor.

### Added

- Smart guides: moving or resizing a shape shows and snaps to aligned edges and centres, equal spacing and equal margins inside a subgraph; Alt turns them off.

### Changed (breaking)

- The `"layout":"legacy"` canvas option is removed: flowcharts with subgraphs always use the subgraph layout of 0.4. A file that still has it loads with the key kept and ignored; diagrams whose nodes all have stored positions look the same.
- `CanvasMeta` no longer has `layout`.

### Fixed

- Compare: two versions can be picked on the timeline (the last two clicked), and A and B can be dragged to another version.
- A drag in Chrome no longer snaps back when the browser releases the pointer just before the button goes up.

## 0.4.0 — 2026-11-14

Mindmaps, state diagrams, icons and images.

### Added

- Mindmaps and state diagrams in every component.
- All Mermaid flowchart shapes.
- Icons: icon packs, a built-in Tabler set, Font Awesome look-alikes.
- Images: image and icon nodes in flowcharts, state diagrams, mindmaps and sequence diagrams, and an image library from the host (`images`, `ImageStore`).
- Rich text labels, an emoji picker and animated connectors in the editor.
- Mermaid's full sequence and ER syntax, including ER subgraphs.
- Pinch to zoom on touch screens, and `wheel: 'zoom'`.
- Editor modules for hosts: `EditorModuleApi`, `EditorEventMap` and a guide, [Extending the editor](https://udamir.github.io/mmdx/guide/editor-modules).

### Changed

- Flowchart subgraphs no longer overlap (`layout: "legacy"` keeps the old layout).
- Sequence and ER diagrams are read and drawn as Mermaid does.
- Edits keep the Mermaid code as written.
- Faster on large diagrams: zoom, pan, dragging, diffs and History.
- Diff badges and legends show icons instead of letters.

### Changed (breaking)

- Stock Mermaid is not bundled: a bundled app passes `configure({ mermaid: () => import('mermaid') })`.
- The studio no longer keeps the diagram in the URL; `encodeHash` and `decodeHash` are removed.
- `CoreContext` needs `icons` and `imagePolicy`; `rehypeMmdx` may return a promise; model types include `mindmap` and `state`, and `DiagramType` is open.
- `EditorCore` is no longer exported; kernel types (`ViewCore`, `ViewActions`, `ViewEvents`, `ViewModule`) are trimmed and read-only to modules; `DiffSession` has one `shown` model.
- Removed: `ViewerOptions.rehydrate`, `Config.debug`, the editor actions `toggleHelp`, `editTable`, `gotoMetaLine`, `unlockAll`, `pasteStyle`, and the message key `te.inheritFont`.
- Editor panel storage keys changed: remembered panel sizes reset once.

### Fixed

- Long lines and statements no longer freeze the parsers.
- Mermaid syntax: quoted ER ids, `autonumber` options, quoted `}` in node data, `classDef default`, `</br>`.
- The diff reports changes it missed and ignores key order.
- The React wrapper passes `className`, `aria-*` and `data-*`.

## 0.3.0 — Hooks for sandboxed hosts

Hooks for hosts that embed mmdx in sandboxed iframes (no `allowfullscreen`, no `localStorage`, no fetches, no module workers from URLs).

### Added

- **Host full screen** for the viewer: a `fullscreen` property (`HostFullscreen`) and a cancelable `mmdx-fullscreen-request` event; `setControls()` changes the controls at run time.
- **`preloadedStorage(read, write)`**: a `StorageAdapter` over an async key-value store.
- **`registerThemes(files)`** and **`registerBuiltinThemes()`**: register bundled theme files without fetching.
- **`starterSource(type)`**: the starting source of a new flowchart, sequence or ER diagram.
- **`@mmdx/studio/worker-inline`**: `useInlineWorker()` starts the render worker from a `blob:` URL; `setWorkerUrl` takes the worker type.
- **Editor**: `setSource` passes `fit` and `markSaved` through (restore a draft as unsaved changes); `whenLoaded()` and the `mmdx-load` event.
- **Hide the light / dark toggle** and keep the theme menu: the editor's `schemeToggle` feature, the viewer's `scheme-toggle` attribute.
- **Documentation portal** at [udamir.github.io/mmdx](https://udamir.github.io/mmdx/), with the studio demo at `/studio/` and Storybook at `/storybook/`.

### Changed

- **The package is `@mmdx/studio`** (`mmdx` cannot be published). Entries keep their paths (`@mmdx/studio/viewer`, …); the root is the studio entry.

### Fixed

- Apps that bundle mmdx build: the library's asset URLs are relative.
- Emoji and Persian or Indic text keep their joiners (ZWJ, ZWNJ).
- Long runs of spaces no longer freeze the editor or the parser.
- A node named `__v0`, `__v1`… is laid out like any other node.
- Diff change badges sit beside the item instead of covering it.
- Side by side in the editor's History is drawn like the editor.

## 0.2.0 — History and diff

The editor and the viewer get a History of the diagram, `<mmdx-diff>` compares any two versions, and a DOM-free diff API serves CI bots. Every component shares the editor's chrome.

### Added

- **`<mmdx-diff>` and `DiagramDiff`**: Before, Merged, After and Side by side views of two versions, with change filters, Code, history, change list and Layers panels, review tools and exports (PNG, SVG, `.mmdx`, patch, Markdown or JSON report).
- **History in the editor and the viewer**: a `history` property adds a History button to view, compare and (in the editor) restore older versions; `mmdx-history-*` events and `historySession`.
- **History adapters**: `staticHistory(versions)` and `httpHistoryAdapter(url)`.
- **Core diff API** (`@mmdx/studio/core`): `diffDiagrams`, `renderDiffToSvg`, `diffReport`, `unifiedDiff` and more.
- **Studio**: document versions (Save version, ⌘S), Diff mode, example previews and example histories.
- **The theme menu everywhere**, the editor's chrome in the viewer, and `compact` and `features` attributes.
- The clipboard carries content between documents; elements keep their state when moved in the DOM.
- React wrapper `MmdxDiff`.

### Changed

- The editor's ⋯ menu is gone; hosts use the `openFiles` and `autoLayout` actions.

### Changed (breaking)

- **`canvas.theme` left the `.mmdx` format**: the theme comes from the component (`theme` / `theme-dark`, the user's pick, or the default pair).
- Theme and light / dark are independent.
- `EditorModule` is `ViewModule<EditorCore>` (`install(scope)`).
- Remembered preferences use per-component keys.
- `element.instance` is `null` while the element is not connected.
- An attribute applies one option; removing it restores the default.

### Upgrading from 0.1

- Set the theme on the element or through the `theme` option of `renderToSvg` and the markdown plugins.
- Rewrite custom editor modules as `{ id, install(scope) { const core = scope.core; … } }`.
- Check for `element.instance === null` instead of `undefined`.

## 0.1.0 — Mermaid Studio

First release: `<mmdx-viewer>`, `<mmdx-editor>`, `<mmdx-theme-editor>`, `<mmdx-studio>`, the `.mmdx` format, themes, `@mmdx/studio/core` with server-side rendering, Markdown plugins and React wrappers.
