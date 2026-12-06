# Changelog

All notable changes to `@mmdx/studio` (named `mmdx` before 0.3.0). The project follows [semantic versioning](https://semver.org/); below 1.0, a minor version may change public API, listed under **Changed (breaking)**.

## Unreleased

### Added

- Styles: how the items of every diagram type look is a style, separate from the theme (colours). A diagram picks its style with `%%@ canvas {"style": …}`; the built-in styles are Clean (the standard look), Sketch (hand-drawn, hatched fills) and Mermaid (stock Mermaid's classic look), and hosts add their own (`styles/*.style.json`, `registerStyles`, a `styleSource` on the viewer, editor and diff, `memoryStyleStore` and `localStorageStyleStore`). The themes Mermaid Default and Mermaid Dark show a diagram with the Mermaid style as stock Mermaid draws it.
- Hand-drawn lines and fill styles: a style's look draws every item by hand (0–100 %, a diagram's `handDrawn` over its style's) and paints fills solid, hatched, cross-hatched, dotted, zigzagged or not at all (`fillStyle` on an item, a preset, the diagram's base style or the style). The drawing is the same on every render, in the diff and in exports; layout, hit testing and guides use the crisp shapes. A hand-drawn diagram exports Mermaid's `look: handDrawn`.
- Editor: the page toolbar, Properties and, in Edit mode, a Styles column in the theme menu pick the diagram's style; the page toolbar and Properties also set its hand-drawn %; shape-like items get a Fill style field; the sequence page's block kind tags and the state page's coloured composites are page settings of their own.
- Style editor: `<mmdx-style-editor>` (`@mmdx/studio/style-editor`, `StyleEditor`, React `MmdxStyleEditor`) edits how diagrams look. It opens a draft with stock Mermaid's look; **Use style** loads a built-in, host or saved style into it, **Import…** a `.style.json` file; then you edit and **Save** — back to the saved style you loaded, otherwise as a new style under its name (built-in styles are never overwritten), with **Save as new** to copy a saved one. Its **Global** page has the name and sets hand-drawn, fill style, corner radius, line weight, font and text size, connectors, arrow heads and the hand-drawn font for every diagram type, previewed one type at a time (arrows, dots or ←/→ go through them); a page per diagram type (Flowchart, Sequence, ER, State, Mindmap) holds that type's own settings — fills, lines, group titles, block width, table layout, column types… — and previews that type only. The style is previewed in every theme beside it. `style-id` loads a style into the draft. Saved through a `StyleStore` (in memory by default); events `mmdx-style-save`, `-saved`, `-dirty`, `-select` and `-close`.
- Theme editor, redesigned like the style editor: it opens a draft with stock Mermaid's colours (Mermaid Default, or Mermaid Dark while the UI is dark, when the source has the shipped themes; else Default Light / Default Dark); **Use theme** loads a built-in, site or saved theme into it, **Import…** a `.theme.json` file; then you edit and **Save** — back to the saved theme you loaded, otherwise as a new theme under its name (built-in and site themes are never overwritten), with **Save as new** to copy a saved one. Its **Colours** page has the name, the appearance and the linked theme, and the four base colours (background, surface, text, lines) and six accents from which every named colour is derived; its **All colours** page the role colours and every named colour (picking one pins it). The theme is previewed in every style beside the controls (Clean, Sketch, Mermaid and the host's, `styleSource`; `preview-style` picks the large one), one diagram type at a time (arrows, dots or ←/→ go through them). The text contrast, Reset and Save are in the footer; save as new, export, revert, publish and delete in the ⋯ menu. `theme` loads a theme into the draft; `ThemeEditor` has `saveAsNew()`, `showPage()` and `currentPage`.
- Studio: **Theme & style** opens the theme editor and the style editor in one dialog, under two tabs. Each opens a new draft — the Theme tab with stock Mermaid's colours, the Style tab with stock Mermaid's look — and **Use theme** / **Use style** in the dialog's header load the diagram's or another theme or style. Each tab keeps its changes while you switch, ⌘S saves the open one, and closing asks once about the unsaved changes of both.
- The Problems list explains what earlier diagrams lose and offers fixes: a preset the diagram names but does not define ("Add the preset as it was", with its shape moved onto the items, or "Remove the preset name"), a Mermaid class naming such a preset, a page preset ("Write its settings into the page"), a preset that sets a shape ("Give its items the shape") and the ER attribute looks ("Write them as bold, italic and colour").

- Links in label text: `<a href='…'>words</a>` in any label (drawn as a link by stock Mermaid too) and `[words](url)` in a markdown string are drawn underlined in the link colour and open in View mode, through the link policy. In the editor, while words of a label are selected, the toolbar's **Link** links them, changes their link or takes it off.

### Changed (breaking)

- Themes are colours only: a theme file (schema 2) holds its palette, with the role colours `page`, `canvas`, `grid`, `border` and `lifeline`, its appearance and its linked theme; any other key (sections, font, canvas) is reported and ignored. Default Light's sizes, fonts and looks are the Clean style. Colour pickers no longer offer the role colours.
- Presets are the diagram's own (`%%@ style.<kind> <name> …`): themes and styles ship none, so the presets Default Light had (`core`, `api`, `sync`, `lane`…) and all page presets (Whiteboard, Grid paper, Technical, Slide…) are gone. Mermaid shapes and lines no longer pick presets (a cylinder `db`, a diamond `decision`, a dotted line `sync`, a thick line `strong`), and ER attributes have no built-in looks. Diagrams that name them draw those items with the standard look; the Problems list restores them.
- A preset never sets a shape: an item's shape is its own, its code's or the style's. The preset picker lists every preset of the item type, each drawn in the item's shape; Save as preset keeps no shape and Reset style keeps it.
- Nothing is per shape: `nodeShapes` and `participantShapes` are gone, and the theme editor's shape tabs with them.
- Sequence messages and ER relationships take the line colour (`@line`) in the light themes, as flowchart edges do.
- Theme editor: it edits a draft. Without `theme` it opens a new draft with stock Mermaid's colours (Mermaid Default / Mermaid Dark from the source, else Default Light / Default Dark) instead of a copy of Default Light. `theme`, the `theme` property's setter and `select(id)` load a theme into the draft (Use theme): a theme the store saved is edited in place, a built-in or source theme starts a copy, saved under an id made from its name; an unknown `theme` opens a new draft and `select()` of an unknown id resolves `false`. The `theme` property and `startedFrom` are the theme the draft was loaded from, `themeId` the id it is saved under. `mmdx-theme-select` also fires for a new draft and an import.
- Theme editor: **Import…** (now under Use theme) loads the file into the draft instead of saving it; **Save** stores it under its own id when no theme has it, otherwise under an id made from its name (it no longer replaces a theme of the same id). Importing a file with a built-in theme's id is refused. After **Delete** the editor opens a new draft. The default store starts empty.
- Theme editor: the theme list, the font and page settings, the preset and item tiles, the tile zoom and the editable sample code are gone, and with them the `teSamples` and `teZoom` storage keys; Start from and the Advanced section are gone too (the name is on the Colours page, the role and named colours on All colours), and the preview's diagram-type tabs gave way to arrows and dots. The `te.*` message keys changed: update your translations.

### Changed

- An embedded diagram acts like an image until you click it, tap it or Tab to it: the wheel (with Shift or ⌘ / Ctrl too) and touch scroll or zoom the page as over a picture, and scrolling past a diagram never zooms it. Once it is active (a thin ring shows it), the mouse wheel zooms the diagram at the pointer, Shift + wheel pans, and a trackpad or touch pinch zooms; clicking outside it, tabbing away or pressing Esc gives the wheel back to the page. ⌘ / Ctrl + wheel over an inactive diagram shows a short "Click to zoom" hint. This applies to every component (viewer, editor, diff, studio, History; Markdown blocks and `upgradeMermaidBlocks()` included); the first click still follows a link or selects as before. Set `wheel-activation="always"` (`wheelActivation: 'always'`) for the wheel to reach the diagram at once, as in a full-page app. The `wheel` attribute now says what the wheel does once the diagram is active, `zoom` in every component: `wheel="ctrl"` keeps only ⌘ / Ctrl + wheel zooming (the viewer's old default), `wheel="always"` makes the wheel pan (the editor's and diff's old default).
- The theme menu lists only the themes of the current light / dark mode, with the theme drawn ticked, and has no **Follow light / dark** entry any more: a theme you pick always follows the light / dark toggle through its linked theme (GitHub Light while light, GitHub Dark while dark), and a theme without a linked theme gives way to Default Light or Default Dark in the other mode. With nothing picked, Default Light / Default Dark are used, as before. The `theme.follow` message key is gone.
- A diagram without stored positions is arranged as stock Mermaid arranges it: flowcharts, state and ER diagrams are laid out with Mermaid's layout engine (dagre, from `dagre-d3-es`, bundled) and its spacing, with room for edge labels, and Mermaid's subgraph rules: a subgraph linked from outside is laid out with the nodes around it, one on its own runs in its `direction` or, without one, across its parent's. Node sizes stay mmdx's own. Files with stored positions keep them; diagrams with more than 500 links (which Mermaid does not draw) keep the faster layered layout. The core and viewer bundles grow by about 22 kB gzip.

### Fixed

- Mindmaps stay readable in every style and theme: a label drawn for a dark fill (the root's) takes a colour that reads once its fill is hatched or removed (Sketch, fill styles), with fainter hatching under it; a folded branch's +N badge keeps its fill under any fill style and its count reads on it; the green and teal branches of Default Light and Mermaid Default are a little darker, so every branch stands out from the page at 3:1. The same label rule fixes light text on dark fills in other diagram types, such as a sequence diagram's `loop` tags under Sketch.
- Editor: dragging a connection dot back onto its own node creates a connector to itself (`A --> A`), without first connecting to another node.
- A connector to itself without stored sides is drawn beside its node instead of through it.
- A curved connector next to a subgraph no longer cuts its corner when its ports move after routing.
- Diff with Layout off: the Before and Merged pictures place a kept or changed item where the After version draws it and a removed one where the Before version drew it, also for items laid out automatically (they were laid out again, so kept items moved and removed ones landed elsewhere).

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
