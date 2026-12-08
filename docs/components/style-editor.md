# `<mmdx-style-editor>`

Edits a style: how the items of every diagram type look, whatever theme colours them. A **Global** page names the style and sets a few controls — hand-drawn %, fill style, corner radius, line weight, font and text size, connectors — for every diagram type, and a page per diagram type holds that type's own settings (fills, lines, layout options); the left half holds the page's controls and the right half previews the style in every theme. The editor opens a draft with stock Mermaid's look; **Use style** loads the settings of another style into it — the built-in styles (Clean, Sketch, Mermaid) and the host's are read only, so the draft is a copy of them, saved under a new id; a style the store saved is edited in place — or of a style file (**Import…**). Then you edit and **Save**. Saved styles are validated and registered in the shared registry, so open diagrams that use them redraw. A diagram picks its style with `%%@ canvas {"style": …}` (the editor's page toolbar and Properties). Colours are a theme's: see [`<mmdx-theme-editor>`](/components/theme-editor).

```ts
import '@mmdx/studio/style-editor'; // <mmdx-style-editor>, StyleEditor, style stores
```

<MmdxDemo kind="style-editor" />

## Usage

Give it a store to save styles in, and optionally the themes to preview them in:

```ts
import '@mmdx/studio/style-editor';
import { fetchThemeSource, localStorageAdapter, localStorageStyleStore } from '@mmdx/studio/style-editor';

const se = document.querySelector('mmdx-style-editor')!;
se.store = localStorageStyleStore(localStorageAdapter()); // or your own StyleStore
se.themeSource = fetchThemeSource('/themes/index.json');  // the preview shows the style in each of them
```

```html
<mmdx-style-editor style-id="sketch" preview-theme="dracula" style="height: 720px"></mmdx-style-editor>
```

Without `style-id` the editor opens a new draft with stock Mermaid's look (the built-in `mermaid` style); `style-id` loads a style into the draft instead, as Use style does (`style` is the element's CSS). Without a store it saves styles in memory. Without custom elements, mount `StyleEditor`:

```ts
import { StyleEditor, memoryStyleStore } from '@mmdx/studio/style-editor';

const se = new StyleEditor(host, { store: memoryStyleStore(), presentation: 'dialog' });
await se.ready;
se.open();
```

## Attributes and properties

Each attribute sets a `StyleEditorOptions` option (`can-edit` → `canEdit`, `style-id` → `style`, `preview-theme` → `previewTheme`); `new StyleEditor(host, options)` and `se.set(patch)` take every option.

| Attribute | Property | Type | Default | Description |
|---|---|---|---|---|
| — | `store` | `StyleStore` | in memory | Where styles are read and saved: `{ list, get, save, delete?, subscribe? }` |
| — | `source` | `StyleSource` | — | Read-only styles to start from (the host's), besides the built-in ones |
| — | `themeSource` | `ThemeSource` | — | Themes the preview shows the style in, besides Default Light, Default Dark and the themes registered in the shared registry |
| `style-id` | `styleId` | `string` | `mermaid` (a new draft) | The style loaded into the draft (Use style): a saved one is edited in place, a built-in or source one starts a copy; an unknown id opens a new draft. Setting it later loads that style (asking about unsaved changes). The property reads the style the draft was loaded from |
| `preview-theme` | — | `string` | `default-light` | The theme of the large preview |
| `can-edit` | — | `boolean` | `true` | `false`: browse and export only |
| `can-delete` | — | `boolean` | `false` | Offer Delete (when the store has `delete`) |
| `presentation` | — | `'inline' \| 'dialog'` | `inline` | `inline` fills the host; `dialog` is a modal over the page with a close button |
| `samples` | `samples` | `ThemeSamples` | built-in samples | Mermaid samples per diagram type for the preview; the attribute takes JSON |
| `ui` | — | `'light' \| 'dark' \| 'auto'` | `auto` | Chrome colour scheme |
| — | `storage` | `StorageAdapter` | `localStorage` (`mmdx.` keys), else in memory | UI preferences (the colour scheme picked) |
| — | — | `ctx: Partial<CoreContext>` | the shared context | `StyleEditor` option, read when it is created |

Read-only properties of the element: `instance` (the `StyleEditor`), `dirty` and `ready`.

## Methods

The element has `save()`, `select(id)` (Use style: loads a style into the draft, asking about unsaved changes; resolves `false` when you stay or there is no such style), `undo()`, `redo()`, `open()` and `close()`, as the [theme editor](/components/theme-editor#methods). `StyleEditor` also has `saveAsNew()`, `showPage(page)` and `currentPage` (`'global'` or a diagram type: `flowchart`, `sequence`, `er`, `state`, `mindmap`), `set(patch)`, `select(id, { force? })`, `reset()`, `discard()`, `importText(text)` (Import: loads a file into the draft), `options`, `dirty`, `styleId` (the id the draft is saved under), `startedFrom` (the style the draft was loaded from: `mermaid` for a new draft, an imported file's id), `draftStyle` (the draft, as a file), `ready`, `ctx` and `destroy()`.

**Saving.** Save writes the draft back to the saved style it was loaded from; a new draft, a copy of a built-in or host style and an imported file are saved as a new style — an imported file under its own id when no style has it, otherwise under an id made from the name. The draft then edits the saved style. **Save as new** (⋯ menu, for a saved style) saves a copy instead — named "… copy" when you kept the name — and leaves the original as it was. Built-in and host styles are never written.

## Events

All events bubble and are composed. Types: `StyleEditorEventMap`.

| Event | Detail | Cancelable | When |
|---|---|---|---|
| `mmdx-style-save` | `{ style: StyleFile }` | yes | Before a validated style is written to the store. Cancel it to stop the save |
| `mmdx-style-saved` | `{ style: StyleFile, version: string }` | no | The store saved the style; it is registered in the shared registry |
| `mmdx-style-dirty` | `{ id: string, dirty: boolean }` | no | The style became dirty or clean |
| `mmdx-style-select` | `{ id: string }` | no | A style was loaded into the draft (Use style, `style-id`, Import: the file's id), or a new draft opened (`mermaid`) |
| `mmdx-style-close` | `{ id: string }` | no | The dialog was closed |

## Layout

**Header**: the unsaved status, **Use style ▾** and the **⋯ menu**. **Use style** lists the built-in styles, the host's and the saved ones (the one the draft was loaded from is ticked) and, under them, **Import…** (a `.style.json` file); picking one loads its settings into the draft, asking first about unsaved changes. The ⋯ menu has **Save as new** (for a saved style), **Export** (the draft as a `.style.json` file) and **Delete** (with `can-delete`, for a saved style; the editor then opens a new draft).

**Across the top**, above both halves, the pages: **Global**, **Flowchart**, **Sequence**, **ER**, **State** and **Mindmap** (a tablist: arrow keys move between them; on a narrow editor it scrolls sideways). A type's tab has a dot while one of its settings differs from the style the draft was loaded from. Switching pages is not an undo step; undo and redo cover the edits of every page.

**Global**, the left half: the style's **Name**, then the settings of every diagram type.

- **Hand-drawn**, 0 (crisp) to 100 % (sketchy).
- **Fill style**: solid, hatched, cross-hatched, dotted, zigzag or none.
- **Corner radius**: a flowchart node's, in px; every other item follows in Clean's proportions (Clean's group is 1.2 times its node, its ER table 1.8 times).
- **Line weight**: line widths, 0.5 to 3 times those of the style the draft was loaded from.
- **Font** and **Text size** (S, M, L, XL: text sizes 0.85, 1, 1.15 or 1.3 times those of the style the draft was loaded from).
- **Connectors** (curved or straight) and **Arrow** (open, filled or none), for flowchart edges, sequence messages, ER relationships and state transitions.
- **Hand-drawn font**: the font while drawn by hand.

Global's preview shows one diagram type at a time: the arrows over its sides, the dots under the type's name, or ← / → while the large picture has the focus go through the five types; the strip shows that type in every theme.

**A diagram type's page** (Flowchart, Sequence, ER, State, Mindmap), the left half: only that type's own settings, by item — the rest is Global's.

| Page | Settings |
|---|---|
| Flowchart | Nodes: fill · Groups: fill, title (centred or left) · Connectors: line (solid, dashed, dotted) |
| Sequence | Participants: fill, repeat at the bottom · Messages: labels on the line, reply line · Notes: fill · Blocks: fill, tag (loop, alt…), width (all participants or its own) · Boxes: padding, space under the title (px) |
| ER | Tables: fill, layout (compact or table), column types, column comments, underlined keys · Relationships: line |
| State | States: fill · Composite states: fill · Transitions: line · Notes: fill |
| Mindmap | Root: fill · Branches: width |

Fills are colours by role, so each theme recolours them; a value of the style's own that none of the choices has (a Mermaid colour, a dash pattern) is offered as it is. A setting you change is marked with a bar on its left and gets ↺, which goes back to the value of the style the draft was loaded from. A type's page previews that type only: one large picture and the strip of it in every theme.

**Right half**: one large picture and a strip of the same diagram in every theme — the built-in light and dark ones first, then the host's. A thumbnail makes its theme the large picture.

**Footer**: **Reset** (back to the draft as it was loaded) and **Save**.

Only what you change is written: a copy of Sketch you only rename is Sketch (`"extends": "sketch"` and the name). Global's settings go to the style's `look` and to the items of every diagram type, a type's settings to the items of its section. A saved style edited in place keeps what it has over the style it extends and adds your changes.

## Permissions, presentation, keyboard

As the [theme editor](/components/theme-editor#permissions): `can-edit="false"` leaves Use style (to look at a style) and Export; `can-delete` offers Delete for a saved style edited in place. `presentation="dialog"` closes with Esc, the close button or a click outside (asking about unsaved changes) and sends `mmdx-style-close`. `⌘S` saves, `⌘Z` / `⇧⌘Z` undo and redo.

## See also

- [`<mmdx-theme-editor>`](/components/theme-editor) for the colours
- [Themes → Styles](/guide/themes#styles) and the [style file reference](/api/theme-file)
- [Adapters → styles](/api/adapters#styles), [Events](/api/events)
