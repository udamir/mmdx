# `<mmdx-style-editor>`

Edits a style: how the items of every diagram type look, whatever theme colours them. The left half holds a few controls — hand-drawn %, fill style, corner radius, line weight, font and text size, connectors — and the right half previews the style in every theme. The built-in styles (Clean, Sketch, Mermaid) and the host's are read only: editing one starts a copy, saved under a new id; a style the store saved is edited in place. Saved styles are validated and registered in the shared registry, so open diagrams that use them redraw. A diagram picks its style with `%%@ canvas {"style": …}` (the editor's page toolbar and Properties). Colours are a theme's: see [`<mmdx-theme-editor>`](/components/theme-editor).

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

The style to open is the `style-id` attribute (`style` is the element's CSS). Without a store it saves styles in memory. Without custom elements, mount `StyleEditor`:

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
| `style-id` | `styleId` | `string` | `clean` | The style opened: a saved one is edited in place, a built-in or source one starts a copy. Setting it later switches (asking about unsaved changes) |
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

The element has `save()`, `select(id)`, `undo()`, `redo()`, `open()` and `close()`, as the [theme editor](/components/theme-editor#methods). `StyleEditor` also has `set(patch)`, `select(id, { force? })`, `reset()`, `discard()`, `importText(text)`, `options`, `dirty`, `styleId` (the id the style is saved under), `startedFrom` (the style picked in Start from), `draftStyle` (the style being edited, as a file), `ready`, `ctx` and `destroy()`.

## Events

All events bubble and are composed. Types: `StyleEditorEventMap`.

| Event | Detail | Cancelable | When |
|---|---|---|---|
| `mmdx-style-save` | `{ style: StyleFile }` | yes | Before a validated style is written to the store. Cancel it to stop the save |
| `mmdx-style-saved` | `{ style: StyleFile, version: string }` | no | The store saved the style; it is registered in the shared registry |
| `mmdx-style-dirty` | `{ id: string, dirty: boolean }` | no | The style became dirty or clean |
| `mmdx-style-select` | `{ id: string }` | no | A style was opened (picked in Start from) |
| `mmdx-style-close` | `{ id: string }` | no | The dialog was closed |

## Layout

**Left half**, one scrolling column:

- **Start from** — the built-in styles, the host's and the saved ones — and **Name**.
- **Hand-drawn**, 0 (crisp) to 100 % (sketchy).
- **Fill style**: solid, hatched, cross-hatched, dotted, zigzag or none.
- **Corner radius**: a flowchart node's, in px; every other item follows in Clean's proportions (Clean's group is 1.2 times its node, its ER table 1.8 times).
- **Line weight**: every line width times 0.5 to 3.
- **Font** and **Text size** (S, M, L, XL: every text size times 0.85, 1, 1.15 or 1.3).
- **Connectors** (curved or straight) and **Arrow** (open, filled or none), for flowchart edges, sequence messages, ER relationships and state transitions.
- **Advanced**: per diagram type a few item fields — node, group, participant, note, table, state and root fills (by role, so each theme recolours them), connector and transition lines, the ER table layout and column types, participants at the bottom too, the mindmap's branch width — the hand-drawn font, and *Clear item overrides*.

**Right half**: the diagram-type tabs, one large picture, and a strip of the same diagram in every theme — the built-in light and dark ones first, then the host's. A thumbnail makes its theme the large picture.

**Footer**: **Reset** and **Save**. **⋯ menu**: Import… and Export (`.style.json` files) and Delete.

Only the controls you change write anything: a copy of Sketch you only rename is Sketch. A saved style stores what differs from the style it extends.

## Permissions, presentation, keyboard

As the [theme editor](/components/theme-editor#permissions): `can-edit="false"` leaves Start from and Export; `can-delete` offers Delete for a saved style edited in place. `presentation="dialog"` closes with Esc, the close button or a click outside (asking about unsaved changes) and sends `mmdx-style-close`. `⌘S` saves, `⌘Z` / `⇧⌘Z` undo and redo.

## See also

- [`<mmdx-theme-editor>`](/components/theme-editor) for the colours
- [Themes → Styles](/guide/themes#styles) and the [style file reference](/api/theme-file)
- [Adapters → styles](/api/adapters#styles), [Events](/api/events)
