# Changelog

All notable changes to `@mmdx/studio` (named `mmdx` before 0.3.0). The project follows [semantic versioning](https://semver.org/); below 1.0, a minor version may change public API, listed under **Breaking changes** (**Changed (breaking)** in earlier entries).

## Unreleased

### New

- Sequence boxes have two spacing settings: `pad`, the padding around their participants, and `padTop`, the space between the title and the participants. Set them for a style under **Boxes** on the style editor's Sequence page, or for one box in Properties (**Padding**, **Space under the title**).

### Changed

- The built-in styles use one text scale per diagram type. Clean and Sketch: labels 16 px, subgraph and composite titles 15, edge and transition labels 14, sequence participants 18 (was 30) in smaller boxes, ER tables 17 / 15. Mermaid: every label 16 px, as stock Mermaid draws it. Diagrams without stored sizes come out a little smaller.

### Fixes

- Connectors are drawn on the layer of the items they join: a flowchart link, a state transition or an ER relationship is never hidden under a subgraph that holds one of its ends, and a link across another subgraph is drawn over that subgraph's nodes instead of under them. A subgraph (composite state, ER subgraph) is drawn with everything in it, and the pointer hits what is drawn on top.
- The examples are tidied: no overlapping items, subgraphs or labels, connectors kept off the items they do not join, the same places in every version of their histories, and no text sizes that fight the style.
- Sequence diagrams: a block's kind tag, condition and section labels (`else`, `and`, `option`) are drawn over the lifelines and activation bars that cross them, on a background of the block's colour, so an activation no longer hides their letters.
- Sequence diagrams: a message's text wraps to cover at most 90% of its arrow, so the arrow stays visible. A self message's text wraps before the next lifeline. Line breaks you write are kept, a label shows at most three lines, and a longer text ends with "…" and shows in full as a tooltip.
- Sequence diagrams: a box's title sits above its participants, never on them. A long title wraps to the box width, shows at most three lines, and ends with "…" with the full title as a tooltip. Boxes without a title look as before in Clean and Sketch. In the Mermaid style, boxes are a little tighter, closer to stock Mermaid.
- Sequence diagrams: participant headers no longer overlap when participants are placed by hand. Headers keep at least 10 px between them, and a box keeps its padding around its participants.

## 0.6.0 — 2026-12-07

Themes are now colours only and a new style file sets how diagrams look, with editors for both.

### Highlights

- **Themes and styles.** A theme holds the colours; a style (Clean, Sketch, Mermaid or your own) holds how items look, and each diagram picks its style.
- **Hand-drawn lines and fill styles.** Items can be drawn by hand and filled solid, hatched, dotted or not at all, the same on every render and export.
- **A style editor and a new theme editor.** `<mmdx-style-editor>` and the reworked `<mmdx-theme-editor>` edit a draft that you save; the studio opens both from **Theme & style**.
- **Closer to stock Mermaid.** New Mermaid Default and Mermaid Dark themes, and flowcharts, state and ER diagrams without stored positions are laid out as Mermaid lays them out (the layout engine makes the bundles larger).
- **Diagrams act like images until you use them.** Scrolling passes over an embedded diagram; click, tap or Tab to it and the wheel zooms it.
- **Links in labels.** HTML and markdown links in label text are drawn as links and open in View mode.
- **Readable in every theme and style.** Labels, badges, borders and lifelines take colours that stand out from their fill and the page.

### Breaking changes

Each item is explained with before and after examples in the guide **Migrating to 0.6**.

- Theme files hold colours only: fonts, page settings, item looks and per-shape looks in a theme are ignored and gone from the theme types. Move them into a style file and name it in the diagram.
- Presets belong to the diagram: themes and styles hold none, the page presets are gone, Mermaid shapes and lines no longer pick presets, and a preset no longer sets a shape (its `shape` and `for` are ignored, and `for` is gone from the types). Open affected diagrams in the editor and apply the fixes its Problems list offers.
- The mouse wheel zooms in every component, and an embedded diagram takes it only once it is clicked, tapped or tabbed to. Set `wheel-activation="always"` in a full-page app; the guide lists the settings that keep the 0.5 wheel.
- `<mmdx-theme-editor>` always edits a draft: it no longer opens Default Light, loading or importing a theme fills the draft instead of saving it, and its default store starts empty. Give it a theme `source` and save after an import.
- The theme editor's old controls and their saved settings are gone, its message keys changed and the theme menu's **Follow light / dark** entry is gone. Update your translations and any instructions that name the old controls.
- Rendered diagrams look different: the new layout, darker or lighter borders and lifelines in some built-in themes, line-coloured sequence messages and ER relationships, and label colours replaced where they do not read on their fill. Review image snapshots.

### New

- Host API for styles: register, store and validate them; the built-in style files ship in the package.
- Editor: pick the diagram's style and hand-drawn amount, set an item's fill style, link selected label words and draw a connector from a node to itself; with the `editThemes` feature the theme menu offers **Edit theme…** and **Edit style…**.

### Fixes

- A connector from a node to itself is drawn beside the node, a curved connector next to a subgraph no longer cuts its corner, and the diff with Layout off places each item where its version draws it.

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
