# Contributing

Pull requests are welcome. This page covers the development setup, the commands, the repository layout, tests and size budgets, and what to check before opening a pull request.

## Setup

The repository uses pnpm; `corepack enable` picks the version pinned in `package.json`:

```bash
git clone https://github.com/udamir/mmdx.git
cd mmdx
corepack enable
pnpm install
```

## Commands

```bash
pnpm dev              # the studio and one demo page per component at http://localhost:8790
pnpm storybook        # every component and feature as stories at http://localhost:6006
pnpm docs:dev         # this documentation portal at http://localhost:8791/mmdx/
pnpm test             # unit, geometry and golden SVG snapshots, security and DOM tests (Vitest + jsdom)
pnpm test:watch       # the tests in watch mode
pnpm typecheck        # strict TypeScript, plus a DOM-free check of src/core
pnpm build            # library (dist/), type declarations (dist/types) and the demo site
pnpm build:storybook  # static Storybook in storybook-static/
pnpm build:docs       # this portal in docs/.vitepress/dist/
pnpm build:pages      # the portal, the studio demo and Storybook together in _site/ (as deployed to GitHub Pages)
pnpm preview:pages    # serves _site/ at http://localhost:8792/mmdx/
pnpm size             # gzip size budgets per entry point
```

`pnpm build:pages` builds the portal, the demo site and Storybook, then `tools/pages.mjs` puts them together: the portal at the root, the studio demo at `studio/` and Storybook at `storybook/`. `pnpm preview:pages` serves the result the way GitHub Pages does, under `/mmdx/`.

## Repository layout

| Folder | Contents |
|---|---|
| `src/core` | Parsers, layout, renderers, metadata, themes — pure TypeScript, no DOM; each diagram type's code in its folder, `src/core/kinds/<type>/` |
| `src/dom` | DOM patcher, viewport, `DiagramCanvas`, pen strokes, worker client, export |
| `src/reactive` | Signals and `Owner` |
| `src/platform` | `configure()`, the shared themes, the stock Mermaid bridge, the kinds loaded on demand |
| `src/ui` | The primitives (`src/ui/kit`: dialogs, popovers, icons, tokens and base styles), the UI blocks (`src/ui/blocks`), the diagram widgets (`src/ui/diagram`: toolbars, previews, the code editor) and the blocks' strings |
| `src/view` | The view kernel (`ViewCore`), module host, scene sources and the standard view modules |
| `src/diff` | The diff session, scene and modules (`<mmdx-diff>` and History) |
| `src/editor` | The editor core (on the kernel), its store scene, its feature modules and each diagram type's edit kind (`src/editor/kinds/<type>/`) |
| `src/theme-editor` | The theme editor and the style editor |
| `src/elements` | The web components |
| `src/adapters`, `src/markdown`, `src/wrappers` | Host adapters, Markdown plugins, React wrappers |
| `themes/` | Built-in theme files (`node tools/build-themes.mjs` regenerates the generated ones) |
| `styles/` | Built-in style files (Clean, Sketch, Mermaid; `node tools/build-theme-data.mjs` writes the bundled copies) |
| `examples/` | Example diagrams used by the studio and the golden tests, and their version histories (`examples/history`) |
| `apps/studio-site/` | The demo site deployed to GitHub Pages, with the diff samples (`diff-samples/`) |
| `docs/` | This documentation portal (VitePress) |
| `stories/`, `.storybook/` | Storybook: the elements (the diff included), the UI pieces with mock APIs, core rendering and the semantic diff |
| `tests/` | Vitest tests, by area (`core`, `reactive`, `platform`, `dom`, `ui`, `view`, `editor`, `diff`, `elements`, `adapters`, `markdown`, `theme-editor`, `emoji`, `tools`), and the architecture checks (`arch`) |
| `tools/` | Build helpers: size budgets, the inline worker source, theme generation, the Pages assembly |
| `brand/` | Logo files |

[Architecture](/guide/architecture) explains how the pieces fit together.

## Adding a diagram type

A diagram type is a set of kinds in a folder of its own ([Architecture → Diagram kinds](/guide/architecture#diagram-kinds)). A type outside the repository is a kind plugin: it registers with `registerKindPlugin` and `registerEditorKind` and edits no file here (`tests/arch/kind-plugin.test.ts` is the smallest one). A built-in type also takes the five built-in tables:

1. Add the type to `BuiltinType` (`src/core/types.ts`), its header and starter to `KIND_INFO` (`src/core/kinds/info.ts`) and its names to `KIND_NAMES` (`src/core/kinds/names.ts`).
2. Write the model (`src/core/model.ts`), the parser (`src/core/kinds/<type>/parse.ts`) and the renderer with its geometry index (`src/core/kinds/<type>/render.ts`, `src/core/render/types.ts`).
3. Write the view, diff, ops and extras kinds (`view.ts`, `diff-kind.ts`, `ops-kind.ts`, `extras.ts` in the same folder) and add them to `all.ts`, `all-diff.ts`, `all-ops.ts` and `all-extras.ts`.
4. Write the edit kind (`src/editor/kinds/<type>/index.ts`, re-exporting the view, ops and extras kinds) and add it to `src/editor/kinds/all.ts`.
5. Fill the tables the compiler asks for: the kinds' importers (`kindModules` in `src/platform/kinds.ts`), the editor's (`src/editor/kinds/loader.ts`), the style section (`src/core/theme/types.ts`, the registry's `SECTION_DEFAULTS`, the type's defaults in `styles/clean.style.json`, `SECTION_UI` in `src/core/schema/style-fields.ts`, and samples, `DEFAULT_SAMPLES` in `src/theme-editor/constants.ts`), and the UI (`src/ui/diagram/kind-ui.ts`: the pictogram, the preview kinds of items that share a kind with the flowchart but look different, as mindmap nodes and states do, and the type's item preview samples, `SAMPLES`, which become its `previewSamples`). Shapes only the type draws are registered by its view kind's chunk (as `src/core/shapes/state.ts` is by `src/core/kinds/state/view.ts`), so a page without that type does not load them.
6. Gestures of the type's own (keys, handles, drags) go into an editor module in `src/editor/modules/<type>/`, listed in `src/editor/modules/index.ts` and allow-listed in `tests/arch/no-kind-branches.test.ts`, as the sequence, `er-table` and mindmap modules are.
7. Add an example to `examples/` (golden snapshots for every theme follow), parser and ops tests, a size row in `tools/size.mjs`, and the docs.

## Tests

`pnpm test` runs every `tests/**/*.test.ts` with Vitest (Node environment, jsdom where a test needs the DOM): unit and geometry tests of the core, golden SVG snapshots of the examples, security tests, and DOM tests of the canvas, the blocks, the kernel and the elements. `tests/examples/` opens every example (and every version of its history), diff sample, docs diagram and demo sample in the editor and fails when its Problems list is not empty; a sample written for an earlier version gets the Problems list's own fixes. Add a test next to the area you change; UI blocks also get a story.

Run one file or one name while you work:

```bash
pnpm vitest run tests/core/meta
pnpm vitest run -t "conflict"
```

## Size budgets

`pnpm size` measures the gzip size of what a browser downloads and fails when anything is over budget, in two ways:

- **Consumer bundles**: each entry bundled on its own the way a consumer's bundler ships it (esbuild, minified, code splitting). The viewer budget applies to the first diagram on screen: the viewer's static imports plus the lazily loaded parser and renderer of that diagram type. There are rows for the viewer with History opened, the editor (and with History), the theme editor, the style editor, the diff and the core.
- **The library build**: the real multi-entry build of `dist/`, whose shared chunks a per-entry bundle never sees, per entry and per scenario (a diagram kind, History opened).

A change that grows a budget says why in `tools/size.mjs`, next to the number.

## Documentation

The portal lives in `docs/`: the guide in `docs/guide/`, the components in `docs/components/`, the API reference in `docs/api/`. Live components on a page use `<MmdxDemo>` (see `docs/.vitepress/theme/MmdxDemo.vue`), and every ` ```mermaid ` block is a live viewer; ` ```mmdx ` shows code without rendering it. The changelog page includes `CHANGELOG.md`. Run `pnpm docs:dev` while writing, and `pnpm build:docs` to check for dead links.

## Before opening a pull request

- `pnpm typecheck` passes.
- `pnpm test` passes; new behaviour has a test (and a story for a UI piece).
- `pnpm size` passes, or the budget change is explained.
- User-facing changes are in `CHANGELOG.md` (under the unreleased version) and in the documentation portal (`docs/`); `README.md` is a short overview that links to it.
- Untrusted input stays untrusted: no `innerHTML` for document content, values validated where they enter, links through `safeUrl`.

CI runs the type check, the tests, the build and the size budgets on every pull request, and builds the Pages site (portal, demo and Storybook), so a broken page or a dead link in the docs fails the check.

## License

[MIT](https://github.com/udamir/mmdx/blob/master/LICENSE).
