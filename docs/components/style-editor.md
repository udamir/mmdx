# `<mmdx-style-editor>`

Edits a style: how the items of every diagram type look, whatever theme colours them. A **Global** page sets a few controls — hand-drawn %, fill style, corner radius, line weight, font and text size, connectors — for every diagram type, and a page per diagram type overrides them for that type; the left half holds the page's controls and the right half previews the style in every theme. The built-in styles (Clean, Sketch, Mermaid) and the host's are read only: editing one starts a copy, saved under a new id; a style the store saved is edited in place. Saved styles are validated and registered in the shared registry, so open diagrams that use them redraw. A diagram picks its style with `%%@ canvas {"style": …}` (the editor's page toolbar and Properties). Colours are a theme's: see [`<mmdx-theme-editor>`](/components/theme-editor).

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

The element has `save()`, `select(id)`, `undo()`, `redo()`, `open()` and `close()`, as the [theme editor](/components/theme-editor#methods). `StyleEditor` also has `showPage(page)` and `currentPage` (`'global'` or a diagram type: `flowchart`, `sequence`, `er`, `state`, `mindmap`), `set(patch)`, `select(id, { force? })`, `reset()`, `discard()`, `importText(text)`, `options`, `dirty`, `styleId` (the id the style is saved under), `startedFrom` (the style picked in Start from), `draftStyle` (the style being edited, as a file), `ready`, `ctx` and `destroy()`.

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

**Across the top**, above both halves: **Start from** — the built-in styles, the host's and the saved ones — and **Name**, then the pages: **Global**, **Flowchart**, **Sequence**, **ER**, **State** and **Mindmap** (a tablist: arrow keys move between them; on a narrow editor it scrolls sideways). A type's tab shows how many settings its page overrides. Switching pages is not an undo step; undo and redo cover the edits of every page.

**Global**, the left half: the settings every diagram type follows unless its page overrides them.

- **Hand-drawn**, 0 (crisp) to 100 % (sketchy).
- **Fill style**: solid, hatched, cross-hatched, dotted, zigzag or none.
- **Corner radius**: a flowchart node's, in px; every other item follows in Clean's proportions (Clean's group is 1.2 times its node, its ER table 1.8 times).
- **Line weight**: line widths, 0.5 to 3 times Clean's.
- **Font** and **Text size** (S, M, L, XL: text sizes 0.85, 1, 1.15 or 1.3 times Clean's; a style with sizes of its own shows them, as `0.89×`).
- **Connectors** (curved or straight) and **Arrow** (open, filled or none), for flowchart edges, sequence messages, ER relationships and state transitions.
- **Hand-drawn font**: the font while drawn by hand.

Global's preview shows one diagram type at a time: the arrows over its sides, the dots under the type's name, or ← / → while the large picture has the focus go through the five types; the strip shows that type in every theme.

**A diagram type's page** (Flowchart, Sequence, ER, State, Mindmap), the left half:

- **Overrides**: the same settings, for that type only — the connectors where the type has them (no arrow heads in ER, no connectors in a mindmap). Each shows the type's value and is marked **Global** while it follows Global or **Overridden** (with a bar on its left) once changed here; ↺ resets it to Global, **Reset all to Global** every one of the page. A value equal to Global's is no override, and changing a Global value changes every type that does not override it.
- **Items**: a few item settings of that type — flowchart node and group fills and the connector line; sequence participant and note fills, participants at the bottom too, message labels on the line and block tags; the ER table fill, layout (compact or table), column types, column comments, underlined key columns and the relationship line; state and composite state fills and the transition line; the mindmap root fill and branch width. Fills are colours by role, so each theme recolours them; ↺ goes back to the style's value.

A type's page previews that type only: one large picture and the strip of it in every theme.

**Right half**: one large picture and a strip of the same diagram in every theme — the built-in light and dark ones first, then the host's. A thumbnail makes its theme the large picture.

**Footer**: **Reset** and **Save**. **⋯ menu**: Import… and Export (`.style.json` files) and Delete.

Only what you change is written: a copy of Sketch you only rename is Sketch. Global's settings go to the style's `look` and to the items of every type that follows them; a type's overrides go to its section — hand-drawn %, fill style and fonts to the section's own [`look`](/api/theme-file#look), the rest to its items. A saved style stores what differs from the style it extends. Opening a style reads its settings back: Global's value of a setting is the one most diagram types share, and a type with another value overrides it (Clean's flowchart, with open arrow heads where sequence and state diagrams have filled ones, opens with its Arrow overridden).

## Permissions, presentation, keyboard

As the [theme editor](/components/theme-editor#permissions): `can-edit="false"` leaves Start from and Export; `can-delete` offers Delete for a saved style edited in place. `presentation="dialog"` closes with Esc, the close button or a click outside (asking about unsaved changes) and sends `mmdx-style-close`. `⌘S` saves, `⌘Z` / `⇧⌘Z` undo and redo.

## See also

- [`<mmdx-theme-editor>`](/components/theme-editor) for the colours
- [Themes → Styles](/guide/themes#styles) and the [style file reference](/api/theme-file)
- [Adapters → styles](/api/adapters#styles), [Events](/api/events)
