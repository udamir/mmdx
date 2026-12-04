# `<mmdx-theme-editor>`

Edits a theme: the colours diagrams are drawn in. The left half holds the controls — four base colours and six accents, from which every named colour of the palette is derived — and the right half previews the theme in every style. A built-in or shipped theme is read only: editing it starts a copy, saved under a new id; a theme the store saved is edited in place. Saved themes are validated and registered in the shared registry, so open viewers and editors redraw with them. How diagrams look (hand-drawn, fills, corners, fonts) is a style: see [`<mmdx-style-editor>`](/components/style-editor).

```ts
import '@mmdx/studio/theme-editor'; // <mmdx-theme-editor>, ThemeEditor, theme stores and sources
```

<MmdxDemo kind="theme-editor" />

## Usage

Give it a store to save themes in, and optionally a source of read-only themes to start from:

```ts
import '@mmdx/studio/theme-editor';
import { fetchThemeSource, localStorageAdapter, localStorageThemeStore } from '@mmdx/studio/theme-editor';

const base = fetchThemeSource('/themes/index.json');  // read-only themes to start from
const te = document.querySelector('mmdx-theme-editor')!;
te.source = base;
te.store = localStorageThemeStore(localStorageAdapter(), base); // or your own ThemeStore
```

```html
<mmdx-theme-editor theme="ocean" can-publish style="height: 720px"></mmdx-theme-editor>
```

Without a store it saves themes in memory. Without custom elements, mount `ThemeEditor`:

```ts
import { ThemeEditor, memoryThemeStore } from '@mmdx/studio/theme-editor';

const te = new ThemeEditor(host, { store: memoryThemeStore(), presentation: 'dialog' });
await te.ready;
te.open();
```

Recipes:

```ts
// a read-only gallery of the company's themes
te.setAttribute('can-edit', 'false');

// review every save before it is written
te.addEventListener('mmdx-theme-save', (e) => {
  if (!approved(e.detail.theme)) e.preventDefault();
});

// your own preview samples per diagram type, and your styles in the preview
te.samples = { flowchart: 'flowchart LR\n  a[Order] --> b{Paid?}', er: 'erDiagram\n  CUSTOMER ||--o{ ORDER : places' };
te.styleSource = myStyles;
```

## Attributes and properties

Each attribute sets the `ThemeEditorOptions` option of the same name in camelCase (`can-edit` → `canEdit`); `new ThemeEditor(host, options)` and `te.set(patch)` take every option. The Property column lists the element's own properties.

| Attribute | Property | Type | Default | Description |
|---|---|---|---|---|
| — | `store` | `ThemeStore` | in memory | Where themes are read and saved: `{ list, get, save, delete?, publish?, usage?, listWithUsage?, subscribe? }` |
| — | `source` | `ThemeSource` | — | Read-only themes to start from (e.g. the shipped theme files): `{ list, get, subscribe? }` |
| — | `styleSource` | `StyleSource` | — | Styles the preview shows the theme in, besides the built-in ones (Clean, Sketch, Mermaid) and the styles registered in the shared registry |
| `theme` | `theme` | `string` | `default-light` | The theme opened: a saved one is edited in place, a built-in or source one starts a copy. Setting it later switches (asking about unsaved changes; if the user stays, the attribute follows the open theme). The property returns the theme picked in Start from |
| `preview-style` | — | `string` | `clean` | The style of the large preview |
| `can-edit` | — | `boolean` | `true` | `false`: browse and export only |
| `can-publish` | — | `boolean` | `false` | Offer Publish (when the store has `publish`) |
| `can-delete` | — | `boolean` | `false` | Offer Delete (when the store has `delete`) |
| `presentation` | — | `'inline' \| 'dialog'` | `inline` | `inline` fills the host; `dialog` is a modal over the page with a close button |
| `samples` | `samples` | `ThemeSamples` | built-in samples | Mermaid samples per diagram type for the preview, `{ flowchart?, sequence?, er?, mindmap?, state? }`; the attribute takes JSON |
| `ui` | — | `'light' \| 'dark' \| 'auto'` | `auto` | Chrome colour scheme |
| — | `storage` | `StorageAdapter` | `localStorage` (`mmdx.` keys), else in memory | UI preferences (the colour scheme picked) |
| — | — | `ctx: Partial<CoreContext>` | the shared context | `ThemeEditor` option, read when it is created |

Read-only properties of the element: `instance` (the `ThemeEditor`, `null` while not connected), `dirty` (the theme has unsaved changes) and `ready` (a promise that resolves when the theme list is loaded).

## Methods

| Method | Description |
|---|---|
| `save(): Promise<boolean>` | Validates and saves the theme (a copy under a new id, from its name); resolves `false` when nothing was saved |
| `select(id: string): Promise<boolean>` | Opens another theme (asks about unsaved changes); resolves `false` when the user stays |
| `undo(): void`, `redo(): void` | Undo and redo edits |
| `open(): void` | Shows the dialog (`presentation="dialog"`) |
| `close(): Promise<boolean>` | Closes the dialog after asking about unsaved changes; resolves `false` when the user stays. Inline, it resolves `true` and does nothing |

`ThemeEditor` has the same methods, and also:

| Member | Description |
|---|---|
| `set(patch: Partial<ThemeEditorOptions>): Promise<string>` | Changes options; resolves with the theme open once the change is done (a `theme` asked for before the list loaded opens when it is in) |
| `select(id, { force? })` | `force: true` switches without asking |
| `reset(): void`, `discard(): void` | Back to the theme as it was opened (one undo step) |
| `importText(text: string): Promise<boolean>` | Imports a theme file's text; an invalid file is reported and nothing is saved |
| `options: Readonly<ThemeEditorOptions>` | The current options |
| `dirty: boolean` | Unsaved changes |
| `themeId: string` | The id the theme is saved under: the theme edited in place, or the new copy's (from its name) |
| `startedFrom: string` | The theme picked in Start from |
| `draftTheme: ThemeFile \| null` | The theme being edited, as a file |
| `ready: Promise<void>` | Resolves when the theme list is loaded and the first theme is open |
| `ctx: CoreContext` | The core context |
| `destroy(): void` | Cancels open dialogs, stops listeners and timers, removes the DOM |

## Events

All events bubble and are composed. Types: `ThemeEditorEventMap`.

| Event | Detail | Cancelable | When |
|---|---|---|---|
| `mmdx-theme-save` | `{ theme: ThemeFile }` | yes | Before a validated theme is written to the store. Cancel it to stop the save |
| `mmdx-theme-saved` | `{ theme: ThemeFile, version: string }` | no | The store saved the theme; it is registered in the shared registry |
| `mmdx-theme-dirty` | `{ id: string, dirty: boolean }` | no | The theme became dirty or clean |
| `mmdx-theme-select` | `{ id: string }` | no | A theme was opened (picked in Start from) |
| `mmdx-theme-close` | `{ id: string }` | no | The dialog was closed |

## Layout

The dialog has a header (the title, the unsaved status and the ⋯ menu), two halves of the same width and a footer.

**Left half**, one scrolling column:

- **Start from** — every theme, grouped Light and Dark — and **Name**.
- **Appearance** (Light or Dark: a label for the theme pickers) and the **linked theme** of the other appearance (shown instead when the UI switches light / dark; saving keeps the link mutual between saved themes).
- **Colours**: Background (the page), Surface (the fill of nodes, tables, participants), Text and Lines.
- **Accents**: blue, orange, green, purple, red and yellow, each with the pale fill derived from it.
- **Advanced**: the [role colours](/api/theme-file#role-colours) (`page`, `canvas`, `grid`, `border`, `lifeline`), one row each, and every named colour of the palette. Picking one pins it: it keeps its colour whatever the swatches derive. *Clear pinned colours* unpins them all.

**Right half**: the diagram-type tabs (Flowchart, Sequence, ER, Mindmap, State and the kind plugins' types), one large picture, and a strip of the same diagram in every style — Clean, Sketch, Mermaid, the styles of `styleSource` and those registered in the shared registry. A thumbnail makes its style the large picture.

**Footer**: the contrast of text on the surface (WCAG AA needs 4.5:1), **Reset** (back to the theme as opened) and **Save**.

**⋯ menu**: Import… and Export (`.theme.json` files), Revert to file (a source theme this store changed, when the store has `delete`), Publish and Delete, as the permissions and the store allow.

### How the colours are derived

Each named colour of the palette has a rule: pale fills mix the accent into the surface, deeper strokes darken it (lighten it in a dark theme), greys and outlines mix the text and the lines into the surface. A colour is derived again only when one of the swatches it comes from changed, so a theme is exactly as it was until a swatch is touched — a copy of a built-in theme that you only rename looks the same. A saved theme stores only what differs from the theme it extends.

## Store and source

The `store` reads, saves and optionally deletes and publishes themes; the `source` adds read-only themes to start from. Built-in helpers (also in `@mmdx/studio/adapters`):

| Helper | What it is |
|---|---|
| `memoryThemeStore(initial?)` | Themes in memory (the default) |
| `localStorageThemeStore(storage, base?, key?)` | Themes edited in this browser, layered over a `base` source (key `themes`) |
| `fetchThemeSource(manifestUrl, init?)` | Read-only themes from a manifest such as `themes/index.json` |

`store.save(theme, { version })` returns `{ version }`, or `{ conflict: theirs }` when the theme changed since it was read: a dialog then offers **Overwrite**, **Load theirs** or **Cancel**.

## Permissions

| Attribute | Off (default for publish and delete) |
|---|---|
| `can-edit` | Read-only: no edits, Import or Save; Start from and Export still work |
| `can-publish` | No Publish. On, Publish saves the theme first, then calls `store.publish(id)` |
| `can-delete` | No Delete. On, Delete is offered for a saved theme the editor edits in place (not a built-in or source one) when the store has `delete` |

Permissions only shape the UI; enforce them in your store as well.

## Presentation

`presentation="inline"` (the default) fills the host element, which needs a height. `presentation="dialog"` shows a modal over the page with a close button: `open()` shows it, `close()`, the close button, a click outside and Esc ask about unsaved changes and then close it with `mmdx-theme-close`. On a narrow screen the halves stack, the preview first.

## Validation

Theme files are validated when they are saved and imported: an invalid import lists the values to fix in the file and saves nothing. `contrastRatio(a, b)` is exported for your own checks. See the [theme file reference](/api/theme-file).

## Keyboard shortcuts

While the focus is inside the theme editor (keys never reach the page behind it):

| Keys | Action |
|---|---|
| `⌘S` | Save |
| `⌘Z`, `⇧⌘Z` / `⌘Y` | Undo, redo |
| `Esc` | Close the menu, then close the dialog |

## See also

- [`<mmdx-style-editor>`](/components/style-editor) for how diagrams look
- [Components overview](/components/) for the behaviour every element shares
- [Themes](/guide/themes) and the [theme and style file reference](/api/theme-file)
- [Adapters](/api/adapters), [Configuration](/guide/configuration)
- [Events](/api/events)
- [Playgrounds](/components/playgrounds) and [Storybook](/storybook/){target="_self"}
