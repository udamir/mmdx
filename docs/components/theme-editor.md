# `<mmdx-theme-editor>`

Edits a theme: the colours diagrams are drawn in. A **Colours** page names the theme and sets four base colours and six accents, from which every named colour of the palette is derived, and an **All colours** page has the role colours and every named colour; the left half holds the page's controls and the right half previews the theme in every style. The editor opens a draft with stock Mermaid's colours (Mermaid Default, or Mermaid Dark while the UI is dark); **Use theme** loads the colours of another theme into it — the built-in themes (Default Light, Default Dark) and the site's are read only, so the draft is a copy of them, saved under a new id; a theme the store saved is edited in place — or of a theme file (**Import…**). Then you edit and **Save**. Saved themes are validated and registered in the shared registry, so open viewers and editors redraw with them. How diagrams look (hand-drawn, fills, corners, fonts) is a style: see [`<mmdx-style-editor>`](/components/style-editor).

```ts
import '@mmdx/studio/theme-editor'; // <mmdx-theme-editor>, ThemeEditor, theme stores and sources
```

<MmdxDemo kind="theme-editor" />

## Usage

Give it a store to save themes in, and optionally a source of read-only themes to load into the draft:

```ts
import '@mmdx/studio/theme-editor';
import { fetchThemeSource, localStorageAdapter, localStorageThemeStore } from '@mmdx/studio/theme-editor';

const base = fetchThemeSource('/themes/index.json');  // the shipped themes, read only (Mermaid Default among them)
const te = document.querySelector('mmdx-theme-editor')!;
te.source = base;
te.store = localStorageThemeStore(localStorageAdapter(), base); // or your own ThemeStore
```

```html
<mmdx-theme-editor theme="ocean" can-publish style="height: 720px"></mmdx-theme-editor>
```

Without `theme` the editor opens a new draft with stock Mermaid's colours: Mermaid Default (`mermaid-default`), or Mermaid Dark (`mermaid-dark`) while the UI is dark — two of the shipped theme files, so the source has to have them; without them the draft starts from Default Light / Default Dark. An untouched new draft follows the UI's light / dark switch. `theme` loads a theme into the draft instead, as Use theme does. Without a store it saves themes in memory. Without custom elements, mount `ThemeEditor`:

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
| — | `source` | `ThemeSource` | — | Read-only themes to load into the draft (e.g. the shipped theme files), besides the built-in ones: `{ list, get, subscribe? }` |
| — | `styleSource` | `StyleSource` | — | Styles the preview shows the theme in, besides the built-in ones (Clean, Sketch, Mermaid) and the styles registered in the shared registry |
| `theme` | `theme` | `string` | `mermaid-default` (a new draft) | The theme loaded into the draft (Use theme): a saved one is edited in place, a built-in or source one starts a copy; an unknown id opens a new draft. Setting it later loads that theme (asking about unsaved changes; if the user stays, the attribute follows the draft). The property reads the theme the draft was loaded from |
| `preview-style` | — | `string` | `clean` | The style of the large preview |
| `can-edit` | — | `boolean` | `true` | `false`: browse and export only |
| `can-publish` | — | `boolean` | `false` | Offer Publish (when the store has `publish`) |
| `can-delete` | — | `boolean` | `false` | Offer Delete (when the store has `delete`) |
| `presentation` | — | `'inline' \| 'dialog'` | `inline` | `inline` fills the host; `dialog` is a modal over the page with a close button |
| `samples` | `samples` | `ThemeSamples` | built-in samples | Mermaid samples per diagram type for the preview, `{ flowchart?, sequence?, er?, mindmap?, state? }`; the attribute takes JSON |
| `ui` | — | `'light' \| 'dark' \| 'auto'` | `auto` | Chrome colour scheme |
| — | `storage` | `StorageAdapter` | `localStorage` (`mmdx.` keys), else in memory | UI preferences (the colour scheme picked) |
| — | — | `ctx: Partial<CoreContext>` | the shared context | `ThemeEditor` option, read when it is created |

Read-only properties of the element: `instance` (the `ThemeEditor`, `null` while not connected), `dirty` (the draft has unsaved changes) and `ready` (a promise that resolves when the theme list is loaded and the draft is open).

## Methods

| Method | Description |
|---|---|
| `save(): Promise<boolean>` | Validates and saves the draft (see **Saving** below); resolves `false` when nothing was saved |
| `select(id: string): Promise<boolean>` | Use theme: loads a theme into the draft (asks about unsaved changes); resolves `false` when the user stays or there is no such theme |
| `undo(): void`, `redo(): void` | Undo and redo edits |
| `open(): void` | Shows the dialog (`presentation="dialog"`) |
| `close(): Promise<boolean>` | Closes the dialog after asking about unsaved changes; resolves `false` when the user stays. Inline, it resolves `true` and does nothing |

`ThemeEditor` has the same methods, and also:

| Member | Description |
|---|---|
| `set(patch: Partial<ThemeEditorOptions>): Promise<string>` | Changes options; resolves with the theme the draft was loaded from once the change is done (a `theme` asked for before the list loaded loads when it is in) |
| `select(id, { force? })` | `force: true` loads without asking |
| `saveAsNew(): Promise<boolean>` | Saves the draft as a new theme (see **Saving**) |
| `showPage(page)`, `currentPage` | The page shown: `'colours'` or `'all'` (All colours) |
| `reset(): void`, `discard(): void` | Back to the draft as it was loaded (one undo step) |
| `importText(text: string): Promise<boolean>` | Import: loads a theme file's text into the draft (Save stores it); an invalid file is reported and the draft stays |
| `options: Readonly<ThemeEditorOptions>` | The current options |
| `dirty: boolean` | Unsaved changes |
| `themeId: string` | The id the draft is saved under: the saved theme it edits, or the new theme's (from its name) |
| `startedFrom: string` | The theme the draft was loaded from: `mermaid-default` / `mermaid-dark` for a new draft (`default-light` / `default-dark` without the shipped themes), an imported file's id |
| `draftTheme: ThemeFile \| null` | The draft, as a file |
| `ready: Promise<void>` | Resolves when the theme list is loaded and the draft is open |
| `ctx: CoreContext` | The core context |
| `destroy(): void` | Cancels open dialogs, stops listeners and timers, removes the DOM |

**Saving.** Save writes the draft back to the saved theme it was loaded from; a new draft, a copy of a built-in or site theme and an imported file are saved as a new theme — an imported file under its own id when no theme has it, otherwise under an id made from the name. The draft then edits the saved theme. **Save as new** (⋯ menu, for a saved theme) saves a copy instead — named "… copy" when you kept the name — and leaves the original as it was (a linked theme that links back to the original stays the original's). Built-in and site themes are never written.

## Events

All events bubble and are composed. Types: `ThemeEditorEventMap`.

| Event | Detail | Cancelable | When |
|---|---|---|---|
| `mmdx-theme-save` | `{ theme: ThemeFile }` | yes | Before a validated theme is written to the store. Cancel it to stop the save |
| `mmdx-theme-saved` | `{ theme: ThemeFile, version: string }` | no | The store saved the theme; it is registered in the shared registry |
| `mmdx-theme-dirty` | `{ id: string, dirty: boolean }` | no | The draft became dirty or clean |
| `mmdx-theme-select` | `{ id: string }` | no | A theme was loaded into the draft (Use theme, `theme`, Import: the file's id), or a new draft opened (`mermaid-default`, `mermaid-dark`…) |
| `mmdx-theme-close` | `{ id: string }` | no | The dialog was closed |

## Layout

**Header**: the title, the unsaved status, **Use theme ▾** and the **⋯ menu**. **Use theme** lists the built-in themes, the site's (`source`) and the saved ones (the one the draft was loaded from is ticked) and, under them, **Import…** (a `.theme.json` file); picking one loads its colours into the draft, asking first about unsaved changes. The ⋯ menu has **Save as new** (for a saved theme), **Export** (the draft as a `.theme.json` file), **Revert to file** (when the draft is a copy of a built-in or site theme this store holds earlier changes of, and the store has `delete`), **Publish** (with `can-publish`, for a saved theme, when the store has `publish`) and **Delete** (with `can-delete`, for a saved theme; the editor then opens a new draft).

**Across the top**, above both halves, the pages **Colours** and **All colours** (a tablist: arrow keys move between them). All colours' tab has a dot while a colour is pinned. Switching pages is not an undo step; undo and redo cover the edits of both pages.

**Colours**, the left half:

- The theme's **Name**.
- **Appearance** (Light or Dark: a label for the theme pickers) and the **linked theme** of the other appearance (shown instead when the UI switches light / dark; saving keeps the link mutual between saved themes).
- **Base colours**: Background (the page), Surface (the fill of nodes, tables, participants), Text and Lines.
- **Accents**: blue, orange, green, purple, red and yellow, each with the pale fill derived from it.

**All colours**, the left half: the [role colours](/api/theme-file#role-colours) (`page`, `canvas`, `grid`, `border`, `lifeline`), one row each, and every named colour of the palette. Picking one pins it: it keeps its colour whatever the swatches derive. *Clear pinned colours* unpins them all.

**Right half**: the preview shows one diagram type at a time (Flowchart, Sequence, ER, State, Mindmap and the kind plugins' types): the arrows over the sides of the large picture, the dots under the type's name, or ← / → while the large picture has the focus go through them. Under it, a strip of the same diagram in every style — Clean, Sketch, Mermaid, the styles of `styleSource` and those registered in the shared registry. A thumbnail makes its style the large picture.

**Footer**: the contrast of text on the surface (WCAG AA needs 4.5:1), **Reset** (back to the draft as it was loaded) and **Save**.

### How the colours are derived

Each named colour of the palette has a rule: pale fills mix the accent into the surface, deeper strokes darken it (lighten it in a dark theme), greys and outlines mix the text and the lines into the surface. A colour is derived again only when one of the swatches it comes from changed, so a theme is exactly as it was until a swatch is touched — a copy of a built-in theme that you only rename looks the same. A saved theme stores only what differs from the theme it extends.

## Store and source

The `store` reads, saves and optionally deletes and publishes themes; the `source` adds read-only themes to load into the draft. Built-in helpers (also in `@mmdx/studio/adapters`):

| Helper | What it is |
|---|---|
| `memoryThemeStore(initial?)` | Themes in memory (the default) |
| `localStorageThemeStore(storage, base?, key?)` | Themes edited in this browser, layered over a `base` source (key `themes`) |
| `fetchThemeSource(manifestUrl, init?)` | Read-only themes from a manifest such as `themes/index.json` |

`store.save(theme, { version })` returns `{ version }`, or `{ conflict: theirs }` when the theme changed since it was read: a dialog then offers **Overwrite**, **Load theirs** or **Cancel**.

## Permissions

| Attribute | Off (default for publish and delete) |
|---|---|
| `can-edit` | Read-only: no edits, Import or Save; Use theme (to look at a theme) and Export still work |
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
