# `<mmdx-studio>`

The complete app, **Mermaid Studio**, in one element: the [editor](/components/editor), an examples gallery, opening and dropping files, the [theme editor](/components/theme-editor) and the [style editor](/components/style-editor) in one dialog, and versions you save in the browser. It is the app of the live demo; open it in the [studio](/studio/){target="_self"}.

```ts
import '@mmdx/studio'; // <mmdx-studio>, DiagramStudio
```

## Usage

```html
<script type="module">
  import '@mmdx/studio';
</script>

<mmdx-studio examples="./examples/index.json" themes="./themes/index.json" persist="local" style="height: 100vh"></mmdx-studio>
```

The element fills its parent's height (at least 480 px). Without custom elements, mount `DiagramStudio`:

```ts
import { DiagramStudio } from '@mmdx/studio';

const studio = new DiagramStudio(host, { examples: '/examples/index.json', persist: ['local'] });
studio.editor?.setSource(source);
studio.destroy();
```

The studio has no backend: saving downloads the file, and documents, versions, edited themes and preferences stay in browser storage. The inner editor's events are composed, so `mmdx-change`, `mmdx-dirty` and the others reach listeners on `<mmdx-studio>`; `studio.editor` is the `DiagramEditor` for anything else.

## Attributes and properties

The attributes are read when the studio is created; changing them later has no effect (a property set on a live studio warns once), except `images`.

| Attribute | Property | Type | Default | Description |
|---|---|---|---|---|
| `examples` | — | `string` | — | URL of the examples manifest. Without it, Examples shows nothing and a new studio opens a flowchart starter |
| `themes` | — | `string` | — | URL of a theme manifest (`themes/index.json`). `?themes=<url>` on the page overrides it |
| `persist` | — | `'local'[]` | `local` | `local` keeps the last document in browser storage; empty keeps nothing |
| `initial` | — | `string` | the first example | Example id to open when nothing is stored |
| `wheel` | — | `'zoom' \| 'always' \| 'ctrl' \| 'never'` | `zoom` | The mouse wheel on the canvas (the editor's `wheel`) |
| `wheel-activation` | — | `'focus' \| 'always'` | `focus` | When the wheel reaches the canvas: once the editor is clicked or focused, or `always` at once (the editor's `wheel-activation`) |
| — | `storage` | `StorageAdapter` | `localStorage` (`mmdx.` keys), else in memory | Where the document, the versions, edited themes and preferences are kept |
| — | `images` | [`ImageStore`](/api/adapters#images) or `null` | `null` | The host's image store, handed to the editor: its image library and where uploads go (see the editor's [`images`](/components/editor#images)). It can be set at any time |

Read-only properties of the element: `instance` (the `DiagramStudio`, `null` while not connected) and `editor` (the inner `DiagramEditor`).

## Methods

| Method | Description |
|---|---|
| `openFiles(files: FileList \| File[]): Promise<void>` | Opens files as the Open button does: `.mmdx`, `.mmd`, `.md` (its first Mermaid block), `.txt`, and a `.json` layout sidecar merged into the diagram. Asks before discarding unsaved changes |

`DiagramStudio` (`new DiagramStudio(host, options?: StudioOptions)`) has `openFiles()`, `setImages(store)`, the `editor` getter and `destroy()`.

## Events

The studio dispatches no events of its own; the inner editor's [events](/components/editor) bubble out of it. Its `mmdx-save` is handled by the studio (download and record a version) and arrives with `defaultPrevented` set.

## Top bar

| Control | What it does |
|---|---|
| **＋ New** | A new flowchart, sequence diagram, ER diagram, mindmap or state diagram from the starter (`starterSource(type)` from `@mmdx/studio/core`) |
| **Examples** | A gallery of the examples, two to a row, each with its thumbnail or a preview of its newest version in the current theme |
| **Open** | Opens `.mmdx`, `.mmd`, `.md`, `.txt` and `.json` files; files dropped anywhere on the studio open the same way |
| File name | The open document's name, with a dot while it has unsaved changes |
| **Edit / View / Diff** | The mode switch (below) |
| **Save version** | Records the current diagram as a version, with a message, in its history |
| **Theme & style** | Opens the theme and style dialog (below) |
| **Plain Mermaid** | The diagram rendered by stock Mermaid, as GitHub or YouTrack show it (the editor's `plainMermaid()`; a bundled app gives it Mermaid with `configure({ mermaid: () => import('mermaid') })`) |

Opening a document while the current one has unsaved changes asks first.

## Edit, View and Diff

The mode switch has **Edit** and **View** (the editor's modes) and **Diff**. Diff opens the editor's History on the newest change compared (the working copy, or the newest version, against the version before) and stays selected while a comparison shows; Edit or View leave it. Diff is disabled until the document has a version to compare with.

## Versions

The studio gives the editor the versions of the open diagram, so its **History** button works:

- An example's own history: the `history` file of its manifest entry. The bundled examples each come with six versions that touch every kind of change, and open at their newest version.
- The versions you record with **Save version** (with a message) or ⌘S (which also downloads the `.mmdx` file and marks the document saved). They are kept in browser storage per document, newest first, at most 30; saving the same source twice in a row records one version.

History lists your versions first, then the example's. Restore brings any of them back as an undoable change.

## Examples manifest

`examples` points at a JSON file listing the examples. Paths are relative to the manifest.

```json
{
  "examples": [
    {
      "id": "simple-flow",
      "title": "Flowchart: auto layout",
      "file": "simple-flow.mmdx",
      "tags": ["flowchart"],
      "history": "history/simple-flow.json"
    }
  ]
}
```

| Key | Required | Meaning |
|---|---|---|
| `file` | yes | The diagram (`.mmdx` or `.mmd`); entries without it are skipped |
| `id` | no | The example's id (for `initial`); defaults to `file` |
| `title` | no | The card title; defaults to `file` |
| `tags` | no | Shown under the title |
| `thumbnail` | no | An image URL for the card; without it the newest version is rendered |
| `history` | no | A history file: `{ "versions": [{ "id", "message", "author", "date", "source" }] }`, newest first. An example with a history opens at its newest version |

A history file:

```json
{
  "versions": [
    { "id": "9fb38e6", "message": "Remove a step", "author": "Damir", "date": "2026-10-30T16:25:00.000Z", "source": "flowchart LR\n  …" },
    { "id": "d2eb0b1", "message": "Recolour a service", "author": "Priya", "date": "2026-10-28T13:08:00.000Z", "source": "flowchart LR\n  …" }
  ]
}
```

Versions without a string `id` and `source` are skipped.

## Persistence

On start the studio opens, in this order: the last document from browser storage (`persist` with `local`), the `initial` example, the first example, or a new flowchart.

`local` stores the open document with its name, so a reload continues where you were.

## Theme and style dialog

**Theme & style** opens one dialog with two tabs in its header: **Theme** (`<mmdx-theme-editor>`, the colours — on a Colours page and an All colours page) and **Style** (`<mmdx-style-editor>`, how diagrams look: hand-drawn, fills, corners, lines, fonts — on a Global page for every diagram type, and each type's own settings on its page). Each tab's pages sit under the dialog's header. It opens on Theme. The editor's theme menu opens it too: **Edit theme…** under the themes on the Theme tab, **Edit style…** under the styles (Edit mode) on the Style tab.

- **Theme** opens a new draft with stock Mermaid's colours (Mermaid Default, or Mermaid Dark in the dark UI), previewed in each style (the diagram's style first); **Use theme** in the header loads another theme into it — the diagram's, a built-in or shipped one (as a copy: they are read only) or one you saved — and **Import…** a theme file. Save stores it as a new theme, or back to the saved theme you loaded.
- **Style** opens a new draft with stock Mermaid's look, previewed in each theme (the diagram's theme first); **Use style** in the header loads another style into it — the diagram's, a built-in one or one you saved — and **Import…** a style file. Save stores it as a new style, or back to the saved style you loaded.
- Both stay open while you switch tabs (← / → move between them): each keeps its changes and its undo history. The header shows the open tab's unsaved status and its menus (Use theme or Use style, in the same place; ⋯: save as new, export…), and a dot on a tab that has unsaved changes.
- **Save** in the footer, or ⌘S / Ctrl+S, saves the open tab. A saved theme or style applies to the open diagram and appears in the other tab's preview.
- Closing (×, Esc or a click outside) with unsaved changes in either tab asks once, listing them: save them, drop them or stay.

## Themes

The studio loads the themes of the `themes` manifest (or `?themes=<url>`) and registers them, with the built-in pair. Themes saved in its theme editor and styles saved in its style editor are stored in browser storage (`mmdx.themes`, `mmdx.styles`), and the editor redraws with them. The light / dark choice is remembered.

## See also

- [Live studio](/studio/){target="_self"}
- [`<mmdx-editor>`](/components/editor), [`<mmdx-theme-editor>`](/components/theme-editor) and [`<mmdx-style-editor>`](/components/style-editor)
- [History](/guide/history), [Themes](/guide/themes)
- [Adapters](/api/adapters): storage
- [Components overview](/components/)
