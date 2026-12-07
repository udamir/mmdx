// Bundle size gate (§2, §14, R5; component architecture §10). Two measurements, both gzipped per chunk and summed (what a browser downloads), exit 1 when anything is over budget:
// 1. Consumer bundles: each entry bundled on its own the way a consumer's bundler ships it (esbuild, minified, code splitting). The viewer budget applies to the first diagram on screen: the viewer's static imports plus the lazily loaded parser/renderer of that diagram type.
// 2. The library build: the real multi-entry `vite build` of vite.lib.config.ts (what `dist/` ships), whose shared chunks a per-entry bundle never sees. A row is the static import closure of an entry plus the lazy chunks a scenario loads (a diagram kind, History opened), each chunk's whitespace minified first (the library build keeps it for its pure annotations).
import { build } from 'esbuild';
import { transform } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzip } from 'pako';
import { build as viteBuild } from 'vite';
import { cssTemplatesEsbuild } from './css-templates.mjs';

const KB = 1024;
// a private directory per run: several checkouts (worktrees) share node_modules
const out = mkdtempSync(join(tmpdir(), 'mmdx-size-'));
// gzip through pako (a JavaScript port of zlib), not node:zlib: Node's zlib is whichever the binary was built with (the
// official builds bundle Chromium's fork, Homebrew's links the system zlib) and the two compress the same chunk to sizes up
// to 1 kB apart, so the gate would pass on one machine and fail on another
const gzipSize = (data) => gzip(data, { level: 9 }).length;
const gz = (f) => gzipSize(readFileSync(f));
let failed = false;
const report = (name, bytes, budget) => {
  const ok = bytes <= budget;
  failed ||= !ok;
  console.log(`${name.padEnd(32)} ${(bytes / KB).toFixed(1).padStart(6)} kB gzip / ${budget / KB} kB  ${ok ? 'ok' : 'OVER BUDGET'}`);
};

// ---- 1. consumer bundles (esbuild, one entry at a time) ---------------------------------------------------------------

async function bundle(entry) {
  const dir = `${out}/esbuild/${entry}`;
  const r = await build({
    entryPoints: [`src/${entry}.ts`], bundle: true, format: 'esm', minify: true, splitting: true, outdir: dir,
    // no `external`: a consumer without the optional `mermaid` peer must bundle every entry (old D5)
    metafile: true, logLevel: 'error', plugins: [cssTemplatesEsbuild()],
  });
  const outs = r.metafile.outputs;
  const closure = (f, seen = new Set()) => {
    if (seen.has(f)) return seen;
    seen.add(f);
    for (const i of outs[f].imports) if (i.kind === 'import-statement') closure(i.path, seen);
    return seen;
  };
  const main = Object.keys(outs).find((k) => k.endsWith(`/${entry}.js`));
  const base = closure(main);
  const size = (files) => [...files].reduce((n, f) => n + gz(f), 0);
  return { outs, closure, base, size };
}

/** The chunks a dynamic import of `input` adds to what is loaded already. */
const lazy = (b, input, loaded) => {
  const f = Object.keys(b.outs).find((x) => b.outs[x].entryPoint === input);
  return f ? [...b.closure(f)].filter((x) => !loaded.has(x)) : [];
};

console.log('consumer bundles (esbuild, per entry)');
const v = await bundle('viewer');
const flow = [];
for (const k of ['flowchart', 'sequence', 'er', 'mindmap', 'state']) {
  const f = Object.keys(v.outs).find((x) => v.outs[x].entryPoint === `src/core/kinds/${k}/view.ts`);
  const extra = [...v.closure(f)].filter((x) => !v.base.has(x));
  if (k === 'flowchart') flow.push(...extra);
  // sequence 76.2 and ER 84.7 kB with participant types, icons and images (T10.2: 75.8 kB measured, +2.5 kB: the boundary, control, entity, collections and queue heads, decorate() and icon runs in names, messages and notes) and ER title icons (T10.3: 84.3 kB measured, +2 kB: decorate() in the ER chunk, icon runs in relationship labels and subgraph titles)
  // flowchart 87.1, sequence 73.7, ER 82.7, mindmap 73.3 and state 87.2 kB with media in every kind and the sequence and ER fixes (86.7, 73.3, 82.3, 72.9 and 86.8 kB measured): T10.1 / T10.4 +0.1 kB in every viewer and +1.2 / +1.3 kB in the mindmap's and the state's chunks (decorate(): icon positions, image boxes and fits); T11's sequence +1.9 kB in every viewer (the link menu of items with several links, the sequence theme's new defaults and page preset, the accessible title) and +3.6 kB in its chunk (autonumber, the 26 arrows and central connections, create / destroy, links, the 12.1 syntax); T11's ER +13 kB in its chunk (its lexer reproduced rule by rule, classes and styles, subgraphs with the compound layout and router, self-relationships, markdown aliases)
  // flowchart 85.2, sequence and ER 67.9, mindmap 70.1 kB with state diagrams (T09: 84.8, 67.7, 67.5 and 69.7 kB measured; every viewer +0.5 kB: the state section of the bundled default theme, the type's header, names, metadata keys and style fields); state 84.1 kB (83.7 kB measured: its parser, the compound layout and router it shares with the flowchart, the renderer, the state shapes and presets in its own chunk)
  // flowchart 84, sequence and ER 67.4 kB with mindmaps (T08: 83.6, 67 and 66.7 kB measured; every viewer +0.2 kB: the mindmap section of the bundled default theme, the type's header, names and metadata keys); mindmap 69.3 kB (68.9 kB measured: its parser, the tidy tree layout and the renderer in its own chunk; bang, cloud and the media kit load with the shapes beyond the 17)
  // flowchart 83.4 kB with the compound layout (T07: 83 kB measured, +5.1 kB: the compound layout (core/layout/compound.ts, 3.5 kB) and the router around subgraphs (core/layout/route.ts, 0.7 kB), which the flowchart's renderer uses statically, and the renderer's own part, +0.8 kB; sequence and ER unchanged, 66.5 and 66.3 kB, the engine is in the flowchart's chunk only)
  // flowchart 77.9, sequence and ER 66.9 kB with flowchart content (T06: 77.5, 66.5 and 66.1 kB measured; every viewer +0.7 kB: the browser's image size lookup, the edge animation CSS, the accessible title and description, the "Animate edges" setting; the flowchart's parser and renderer +4.8 kB: icon and image node layout, markdown and icon-token labels through the media kit, invisible links, edge ids and data, curves, the frontmatter settings, `classDef default`, tooltips, the title. The media kit itself — rich text, icons, images — is a lazy chunk loaded with the shapes beyond the 17, in the "more shapes" row)
  // flowchart 72.4, sequence and ER 66 kB with the icon registry (T04: 72, 65.5 and 65.2 kB measured; +2.8 kB: the registry every context carries — packs, lazy loaders, lookups, change events, the worker's snapshot, Mermaid's pack list — the reference forms and the scan of a source for the icons the worker needs; the code that validates and decodes icon bodies and the built-in set are lazy chunks)
  // flowchart 69.6, sequence and ER 63.1 kB with media in the scene (T03: 69.2, 62.7 and 62.4 kB measured; +0.8 kB: the grapheme-counting static measurer, the serializer and the patcher drawing `<image>` and styled runs, the image policy's default in every context, the render's diagnostics, the PNG export's missing-images report; the policy check, the placeholder, rich text and the PNG image inlining are not in it)
  // flowchart: 68.8 kB once the shapes beyond the 17 load on demand (T02.9: 68.4 kB measured, their geometry a chunk of its own, the "extended shapes" row; what stays over the 62 kB before the catalogue is the 17's outlines, text boxes and sizing, the outline clipping of connector ends, the node data reader and the name table of every shape, which the parser needs). Sequence and ER 62.4 kB: 62.0 and 61.6 kB measured (+0.4 kB: the viewer's base loads the shapes when a render misses one); the name table comes with the flowchart's parser.
  // 72.6 kB with the shape catalogue (T02: Mermaid's 53 flowchart shapes plus the figures, each with its outline, text box and sizing, the node data reader and the outline clipping of connector ends; 72.2 kB measured, the catalogue alone about 8 kB). Sequence and ER only load the 17 shapes every renderer draws (61.6 and 61.2 kB measured).
  // 62.4 kB with the kind descriptor (T01: the kinds registry and the type's view kind, +0.6 kB); 61.6 kB with the 0.3 host hooks (+0.4 kB: the host's full screen in the zoom bar, setControls, registerThemes); 61 kB with the 0.3 fixes (+0.2 kB: own-key reads and writes in the metadata parser, the patcher drawing the diff's styled runs itself instead of through a hook the diff installed). 60.8 kB with the view kernel (component architecture §10.1: 60.3 kB once the kernel was split into modules, the blocks gained roving focus and the elements a shared lifecycle; 53.4 kB with every chrome module but the zoom bar on demand; 46 kB before). Provisional (decision 19 is open).
  // flowchart 87.8, sequence 77, ER 85.5, mindmap 74 and state 88 kB with rich text labels, animated connectors, an image node's source and the responsive canvas merged in (87.4, 76.6, 85.1, 73.6 and 87.6 kB measured)
  // flowchart 88.3 kB (87.9 measured), state 89.9 kB (89.5 measured) with image and icon states drawn as the flowchart's image nodes (render/media-node.ts, shared)
  // sequence 79.5 kB (79.1 measured), mindmap 76 kB (75.6 measured) with images in mindmaps and sequence diagrams as the flowchart's image node (render/media-node.ts in their chunks)
  // flowchart 93.2, sequence 84.2, ER 88.6, mindmap 80 and state 95 kB (92.8, 83.8, 88.2, 79.6 and 94.6 measured) with the codebase audit's fixes (001 Phase 1–3: the metadata key registry, the parsers' step budget and line-indexed lexers, the elements' upgrade and inline-source handling, the History working copy, the hot paths' indexes and caches)
  // flowchart 93.8, sequence 84.7, ER 89, mindmap 80.4 and state 95.5 kB with Stage 1's A3 and A4 (the signals' robustness and Owner, the platform split, the kind registry's fail-closed lookups)
  // flowchart 94.4, sequence 85.4, ER 89.7, mindmap 81.1 and state 96.1 kB with Stage 2's A7 (the kernel's owner methods, claim and contributeAll, the HistoryHost port)
  // flowchart 95.4, sequence 86.4, ER 90.7, mindmap 82.1 and state 97.1 kB with Stage 2's A8 (the component shell)
  // flowchart 95.9, sequence 86.4, ER 91.2, mindmap 82.1 and state 97.6 kB 4.3: the parser kit as modules of its own (frontmatter rule, kit, jison; +0.1 kB of module boundaries)
  // flowchart 96.5, sequence 87.3, ER 91.8, mindmap 83 and state 98.2 kB 4.4: the renderers share the graph kit and the title block (one copy, its own chunks: +0.2–0.6 kB of chunk overhead for one diagram type, less code once several load)
  // flowchart 96.5, sequence 87.3, ER 91.8, mindmap 83 and state 98.6 kB A11d: the ER table and sequence gestures load with their diagram type (when.kind): the editor's first chunk is ~16 kB smaller; budgets tightened to keep it
  // flowchart 96.5, sequence 87.7, ER 92.3, mindmap 83.4 and state 99.1 kB kernel enterStage/leaveStage + HistoryStage class (A13d)
  // flowchart 97.3, sequence 88.7, ER 93, mindmap 84.1 and state 99.8 kB kind registries open to plugin types: KindInfo, kind modules, extras, theme sections, KindUi (A11c)
  // flowchart 99.1, sequence 89.6, ER 94.5, mindmap 84.3 and state 101 kB (98.7, 89.2, 94.1, 83.9 and 100.6 measured) the final size pass (BUG-017): re-set to measured + 0.4 kB (the mindmap's 84.1 kB had 0.2 kB); over the last budget: the BUG-003 phase splits (the parsers and renderers over explicit records, the compound layout in steps, the graph kit's scene part the flowchart, state and ER renderers share) and the one layout cache (BUG-010)
  // flowchart 99.8, sequence 90.3, ER 95.2, mindmap 84.9 and state 101.7 kB (99.4, 89.9, 94.8, 84.5 and 101.3 measured): the 001 view/diff stream (BUG-013–016, BUG-023: the kernel lists and services, the shared attribute parsers and kernel options, History on the session's one shown model) after the size pass, re-set to measured + 0.4 kB; then ComponentShell without the dialogs (the studio and the theme editor make their own, BUG-017: −0.8 to −1.1 kB in every viewer and diff row), tightened to measured + 0.4 kB
  // viewer (first flowchart) 123.4 kB (123.0 measured): the auto layout as Mermaid's (dagre from dagre-d3-es and the lodash-es functions it uses, bundled: +22–25 kB wherever a graph renderer loads), re-set to measured + 0.4 kB
  // viewer (first er) 118.9 kB (118.5 measured): the auto layout as Mermaid's (dagre from dagre-d3-es and the lodash-es functions it uses, bundled: +22–25 kB wherever a graph renderer loads), re-set to measured + 0.4 kB
  // viewer (first state) 125.4 kB (125.0 measured): the auto layout as Mermaid's (dagre from dagre-d3-es and the lodash-es functions it uses, bundled: +22–25 kB wherever a graph renderer loads), re-set to measured + 0.4 kB
  // viewer (first flowchart) 124 kB (123.6 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
  // viewer (first sequence) 90 kB (89.6 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
  // viewer (first er) 119.5 kB (119.1 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
  // viewer (first mindmap) 84.7 kB (84.3 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
  // viewer (first state) 126 kB (125.6 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
  // viewer (first flowchart / sequence / er / mindmap / state) 127.4, 93.6, 123, 88.3 and 129.6 kB (127.0, 93.2, 122.6, 87.9 and 129.2 measured): design 006 (the theme / style split: the look pass — hand-drawn lines and fill styles, render/look.ts, about 3 kB in every first chunk — the Sketch and Mermaid styles, the style registry and validation), re-set to measured + 0.4 kB
  // viewer (first flowchart / sequence / er / mindmap / state) 127.9, 94.2, 123.5, 89 and 130 kB (127.5, 93.8, 123.1, 88.6 and 129.6 measured): mindmap readability (labels on a patterned or removed fill take a colour that reads on the page and a fainter hatching, render/look.ts in the main thread's and the worker's bundles; the mindmap's +N badge kept solid with a readable count), re-set to measured + 0.4 kB
  // viewer (first flowchart / sequence / er / mindmap / state) 128.5, 94.8, 124.1, 89.6 and 130.6 kB (128.1, 94.4, 123.7, 89.2 and 130.2 measured): wheel activation (the kernel's focus gate for the wheel, pinch and touch: the activation state and its listeners, the viewport's gate, the touch-action and ring CSS, the `wheel-activation` option of every product, the "Click to zoom" hint), re-set to measured + 0.4 kB
  // viewer (first flowchart / sequence / er / mindmap / state) 129.5, 96, 125.2, 90.6 and 131.7 kB (129.1, 95.6, 124.8, 90.2 and 131.3 measured): readable labels in every diagram type (render/look.ts's label pass before the look, with the CSS colour names its contrast reads; the sequence badges' and tags' text by contrast and look-solid; Default Dark's Mermaid colours in the bundled theme), re-set to measured + 0.4 kB
  // viewer (first flowchart / sequence / er / mindmap / state) 130.1, 96.4, 125.7, 91 and 132.3 kB (129.7, 96.0, 125.3, 90.6 and 131.9 measured): the measurement's gzip moved from node:zlib to pako (the same chunks: node:zlib compresses with whichever zlib the Node binary carries, and the official builds' Chromium zlib, which CI runs, measured 0.4 to 1.1 kB more than the system zlib these budgets were measured with), re-set to measured + 0.4 kB
  // viewer (first flowchart / sequence / er / mindmap / state) 130.6, 96.9, 126.2, 91.5 and 132.8 kB (130.2, 96.5, 125.8, 91.1 and 132.4 measured): connector layers (core/render/stack.ts in every render: a container drawn with everything in it, a connector on the layer of its higher end), re-set to measured + 0.4 kB
  // viewer (first sequence) 97.4 kB (97.0 measured): sequence message labels fitted to their arrow (text/fit.ts: word wrap, long words broken, three lines with "…" and the whole text as a tooltip; the renderer's label widths for arrows and self messages), re-set to measured + 0.4 kB
  // viewer (first sequence) 98.3 kB (97.9 measured): 0.6.0 fixes: connector layers, text scale, sequence labels and boxes, re-set to measured + 0.4 kB
  report(`viewer (first ${k})`, v.size(v.base) + v.size(extra), ({ flowchart: 130.6, sequence: 98.3, er: 126.2, mindmap: 91.5, state: 132.8 })[k] * KB);
}
// a flowchart that draws one of the shapes beyond the 17 (T02.9): their geometry, 4.3 kB, loads before it renders (72.7 kB measured; 73.5 kB with media in the scene, T03; 76.3 kB with the icon registry, T04); since T06 the chunk also holds the media kit (rich labels, icons, images), which a flowchart with markdown, icon tokens, icon or image nodes loads the same way (86.8 kB measured: +5.5 kB the flowchart's own growth, +5 kB the kit); 92.7 kB with the compound layout (T07, 92.3 kB measured: the flowchart's +5.1 kB)
// 97.1 kB with media in every kind and the sequence and ER fixes (T10, T11: 96.7 kB measured, the viewer's +2 kB)
// 93.4 kB with mindmaps (T08, 93 kB measured: the viewer's +0.2 kB); 95.2 kB with state diagrams (T09, 94.8 kB measured: the viewer's +0.5 kB and the flowchart's chunk)
// 98 kB with rich text labels, animated connectors, an image node's source and the responsive canvas merged in (97.6 kB measured)
// 98.5 kB (98.1 kB measured) with image and icon states drawn as the flowchart's image nodes (render/media-node.ts, shared)
// 103.4 kB (103 kB measured) with the codebase audit's fixes (001 Phase 1–3: the metadata key registry, the parsers' step budget and line-indexed lexers, the elements' upgrade and inline-source handling, the History working copy, the hot paths' indexes and caches)
// 103.9 kB (103.5 kB measured) with Stage 1's A3 and A4 (the signals' robustness and Owner, the platform split, the kind registry's fail-closed lookups)
// 104.6 kB (104.2 kB measured) with Stage 2's A7 (the kernel's owner methods, claim and contributeAll, the HistoryHost port)
// 105.6 kB (105.2 kB measured) with Stage 2's A8 (the component shell)
// 106 kB (105.6 kB measured) 4.3: the parser kit as modules of its own (frontmatter rule, kit, jison; +0.1 kB of module boundaries)
// 106.6 kB (106.2 kB measured) 4.4: the renderers share the graph kit and the title block (one copy, its own chunks: +0.2–0.6 kB of chunk overhead for one diagram type, less code once several load)
// 107.4 kB (107.0 kB measured) kind registries open to plugin types: KindInfo, kind modules, extras, theme sections, KindUi (A11c)
// 109.2 kB (108.8 kB measured) the final size pass (BUG-017): re-set to measured + 0.4 kB; over the last budget: the BUG-003 phase splits (the parsers and renderers over explicit records, the compound layout in steps, the graph kit's scene part the flowchart, state and ER renderers share) and the one layout cache (BUG-010)
// 109.9 kB (109.5 measured): the 001 view/diff stream (BUG-013–016, BUG-023: the kernel lists and services, the shared attribute parsers and kernel options, History on the session's one shown model) after the size pass, re-set to measured + 0.4 kB; then ComponentShell without the dialogs (the studio and the theme editor make their own, BUG-017: −0.8 to −1.1 kB in every viewer and diff row), tightened to measured + 0.4 kB
// viewer (flowchart, more shapes) 133.5 kB (133.1 measured): the auto layout as Mermaid's (dagre from dagre-d3-es and the lodash-es functions it uses, bundled: +22–25 kB wherever a graph renderer loads), re-set to measured + 0.4 kB
// viewer (flowchart, more shapes) 134.4 kB (134.0 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
// viewer (flowchart, more shapes) 137.8 kB (137.4 measured): design 006 (the theme / style split: the look pass — hand-drawn lines and fill styles, render/look.ts, about 3 kB in every first chunk — the Sketch and Mermaid styles, the style registry and validation), re-set to measured + 0.4 kB
// viewer (flowchart, more shapes) 138.2 kB (137.8 measured): mindmap readability (labels on a patterned or removed fill take a colour that reads on the page and a fainter hatching, render/look.ts in the main thread's and the worker's bundles; the mindmap's +N badge kept solid with a readable count), re-set to measured + 0.4 kB
// viewer (flowchart, more shapes) 138.8 kB (138.4 measured): wheel activation (the kernel's focus gate for the wheel, pinch and touch: the activation state and its listeners, the viewport's gate, the touch-action and ring CSS, the `wheel-activation` option of every product, the "Click to zoom" hint), re-set to measured + 0.4 kB
// viewer (flowchart, more shapes) 139.9 kB (139.5 measured): readable labels in every diagram type (render/look.ts's label pass before the look, with the CSS colour names its contrast reads; the sequence badges' and tags' text by contrast and look-solid; Default Dark's Mermaid colours in the bundled theme), re-set to measured + 0.4 kB
// viewer (flowchart, more shapes) 140.4 kB (140.0 measured): the measurement's gzip moved from node:zlib to pako (the same chunks: node:zlib compresses with whichever zlib the Node binary carries, and the official builds' Chromium zlib, which CI runs, measured 0.4 to 1.1 kB more than the system zlib these budgets were measured with), re-set to measured + 0.4 kB
// viewer (flowchart, more shapes) 141 kB (140.6 measured): connector layers (core/render/stack.ts in every render: a container drawn with everything in it, a connector on the layer of its higher end), re-set to measured + 0.4 kB
report('viewer (flowchart, more shapes)', v.size(v.base) + v.size(new Set([...flow, ...lazy(v, 'src/core/extras.ts', new Set([...v.base, ...flow]))])), 141 * KB);
// the built-in icon set (T04 §4.7: about 250 Tabler icons with keywords and the Font Awesome look-alikes), a lazy chunk of its own that loads with the first built-in icon; the decoder (body validation and transforms) loads with the first icon of any pack (19.1 and 2.5 kB measured; 20.1 kB in the library build)
{
  const icons = lazy(v, 'src/icons/builtin.ts', v.base);
  if (!icons.length) {
    failed = true;
    console.log('the built-in icon set is not a lazy chunk of the viewer  FAILED');
  }
  // 19.5 kB (19.1 kB measured) the final size pass (BUG-017): tightened to measured + 0.4 kB (§4.7: at most 25 kB); the decoder 2.9 kB (2.5 kB measured), re-set to measured + 0.4 kB, the headroom of every row
  report('built-in icons (lazy chunk)', v.size(new Set(icons)), 19.5 * KB);
  report('icon decoder (lazy chunk)', v.size(new Set(lazy(v, 'src/core/icons/decode.ts', v.base))), 2.9 * KB);
}
// the viewer with History opened on a flowchart (no `@mmdx/studio/diff` on the page any more)
{
  const loaded = new Set([...v.base, ...flow]);
  const hist = [...lazy(v, 'src/diff/history.ts', loaded), ...lazy(v, 'src/core/kinds/flowchart/diff-kind.ts', loaded)];
  // 144.9 kB with the compound layout (T07, 144.5 kB measured: the flowchart's +5.1 kB)
  // 139.4 kB with flowchart content (T06, 139 kB measured: the viewer's +0.7 kB and the flowchart's +4.8 kB)
  // 133.9 kB with the icon registry (T04, 133.5 kB measured: the viewer's +2.8 kB)
  // 131.1 kB with media in the scene (T03, 130.7 kB measured: the viewer's +0.8 kB, and the diff's marks inside styled runs); 130 kB once the shapes beyond the 17 load on demand (T02.9, 129.6 kB measured); 133.8 kB with the shape catalogue (T02, 133.3 kB measured); 123.6 kB with the kind descriptor too (History also loads the flowchart's diff kind: 123.1 kB measured); 123.6 kB with the 0.3 fixes and host hooks together; 122.6 kB with History in place (the version panel first, the version view, animated switches, the overlay scrollbars); 113.4 kB once History loaded no parser or renderer it did not need
  // 145.6 kB with mindmaps (T08, 145.2 kB measured: the viewer's +0.2 kB and the diff's)
  // 146.8 kB with state diagrams (T09, 146.4 kB measured: the viewer's +0.5 kB and the diff's)
  // 147.3 kB with media in every kind and the sequence and ER fixes (T10, T11: 146.9 kB measured)
  // 148 kB with rich text labels, animated connectors, an image node's source and the responsive canvas merged in (147.6 kB measured)
  // 148.5 kB (148.1 kB measured) with image and icon states drawn as the flowchart's image nodes (render/media-node.ts, shared)
  // 153.3 kB (152.9 kB measured) with the codebase audit's fixes (001 Phase 1–3: the metadata key registry, the parsers' step budget and line-indexed lexers, the elements' upgrade and inline-source handling, the History working copy, the hot paths' indexes and caches)
  // 153.7 kB (153.3 kB measured) with Stage 1's A5 and A17 (the StatusBox block, the built-in themes as typed modules)
  // 154.3 kB (153.9 kB measured) with Stage 2's A7 (the kernel's owner methods, claim and contributeAll, the HistoryHost port)
  // 155.3 kB (154.9 kB measured) with Stage 2's A8 (the component shell)
  // 155.8 kB (155.4 kB measured) 4.3: the parser kit as modules of its own (frontmatter rule, kit, jison; +0.1 kB of module boundaries)
  // 156.4 kB (156.0 kB measured) 4.4: the renderers share the graph kit and the title block (one copy, its own chunks: +0.2–0.6 kB of chunk overhead for one diagram type, less code once several load)
  // 157.2 kB (156.8 kB measured) kernel enterStage/leaveStage + HistoryStage class (A13d)
  // 157.8 kB (157.4 kB measured) kind registries open to plugin types: KindInfo, kind modules, extras, theme sections, KindUi (A11c)
  // 159.6 kB (159.2 kB measured) the final size pass (BUG-017): re-set to measured + 0.4 kB; over the last budget: the BUG-003 phase splits (the parsers and renderers over explicit records, the compound layout in steps, the graph kit's scene part the flowchart, state and ER renderers share) and the one layout cache (BUG-010)
  // 161 kB (160.6 measured): the 001 view/diff stream (BUG-013–016, BUG-023: the kernel lists and services, the shared attribute parsers and kernel options, History on the session's one shown model) after the size pass, re-set to measured + 0.4 kB; then ComponentShell without the dialogs (the studio and the theme editor make their own, BUG-017: −0.8 to −1.1 kB in every viewer and diff row), tightened to measured + 0.4 kB
  // 160.7 kB (160.3 measured): the Compare timeline's pair from the last two dots clicked and After / Before dragged to another row, measured + 0.4 kB
  // viewer + History opened 185.2 kB (184.8 measured): the auto layout as Mermaid's (dagre from dagre-d3-es and the lodash-es functions it uses, bundled: +22–25 kB wherever a graph renderer loads), re-set to measured + 0.4 kB
  // viewer + History opened 185.8 kB (185.4 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
  // viewer + History opened 186.2 kB (185.8 measured): the layout-off diff's pinned places (both versions' drawn boxes pinned, removed items where the old version drew them), re-set to measured + 0.4 kB
  // viewer + History opened 189.6 kB (189.2 measured): design 006 (the theme / style split: the look pass — hand-drawn lines and fill styles, render/look.ts, about 3 kB in every first chunk — the Sketch and Mermaid styles, the style registry and validation), re-set to measured + 0.4 kB
  // viewer + History opened 190.6 kB (190.2 measured): wheel activation (the kernel's focus gate for the wheel, pinch and touch: the activation state and its listeners, the viewport's gate, the touch-action and ring CSS, the `wheel-activation` option of every product, the "Click to zoom" hint), re-set to measured + 0.4 kB
  // viewer + History opened 191.6 kB (191.2 measured): readable labels in every diagram type (render/look.ts's label pass before the look, with the CSS colour names its contrast reads; the sequence badges' and tags' text by contrast and look-solid; Default Dark's Mermaid colours in the bundled theme), re-set to measured + 0.4 kB
  // viewer + History opened 192.3 kB (191.9 measured): the measurement's gzip moved from node:zlib to pako (the same chunks: node:zlib compresses with whichever zlib the Node binary carries, and the official builds' Chromium zlib, which CI runs, measured 0.4 to 1.1 kB more than the system zlib these budgets were measured with), re-set to measured + 0.4 kB
  // viewer + History opened 192.9 kB (192.5 measured): connector layers (core/render/stack.ts in every render: a container drawn with everything in it, a connector on the layer of its higher end), re-set to measured + 0.4 kB
  report('viewer + History opened', v.size(loaded) + v.size(new Set(hist)), 192.9 * KB);
}
// core includes the diff engine (diffs, merged model, annotations, reports, renderDiffToSvg)
// editor: 180 kB once the editor loads diagram types on demand (T01.9: 178.2 kB without the code of the types not shown; every type's editor code is a chunk of its own, measured in the "editor (first <type>)" rows); 188.2 kB with the view kernel (187.7 kB after the kernel split, the blocks merge and the element lifecycle; 173.2 kB measured in phase 3; 184.3 kB summed per chunk once History loads the clipboard ops on demand, which splits them into chunks of their own: 177.9 kB as one stream, as before; 165 kB before the kernel), provisional like the viewer's
// diff: 86.5 kB with the kind descriptor (the per-type diffs left the entry for the diff kinds: 85.5 kB measured); 88.2 kB with the 0.3 fixes and host hooks together (87.8 kB before; 87.3 kB with animated pair switches, the Layers card and the overlay scrollbars; 84.8 kB after the kernel split, the blocks merge and the element lifecycle; component architecture §10.1: 81.8 kB once the all-kinds `diffDiagrams` left the entry and the side panels load on demand; 90.8 kB in phase 4a). The 60 kB target needs the kernel split further (decision 19).
// core 64.8 and editor 192.2 kB with the shape catalogue (T02: 64.4 and 191.8 kB measured; the editor's first chunk already held the flowchart's parser and ops, which now read the catalogue, and the ops splice statements instead of regenerating lines)
// core 64.4, editor 188.1 and diff 86.3 kB once the shapes beyond the 17 load with the flowchart's editor code (T02.9: 64, 187.7 and 85.9 kB measured; the parser and the ops read the name table only, the diff loads the shapes when a render misses one)
// core 65.7, editor 189.1 and diff 87.3 kB with media in the scene (T03: 65.3, 188.7 and 86.9 kB measured; what the viewer gained, plus in core the image policy check exported and in the diff its marks inside styled runs)
// core 70.8, editor 191.5 and diff 89.6 kB with the icon registry (T04: 70.4, 191.1 and 89.2 kB measured; the registry stub in the editor and the diff, +2.4 and +2.3 kB; in core also `createIconRegistry` with the decoder loaded at once, for synchronous lookups on the server, and `iconNamesOf`, +5.1 kB)
// editor 197 kB with the insert dock (T05: 196.5 kB measured, +5.4 kB: the dock's Text, Image, Icons, Container and Connector buttons, their shortcuts and labels, the emoji button of the inline editor, the toolbar's and Properties' media hooks, the menu drag shared with the icon picker, the popover's focus trap; the shape palette block, the pickers, the Connector and Container tools and the emoji data are lazy chunks, measured in their own rows)
// theme-editor: 117.5 kB with T05 (113.8 kB before; its style toolbar's shape picker is the ShapePalette block)
// core 79.5, theme editor 127.3 and diff 90.4 kB with flowchart content (T06: 79.1, 126.9 and 90 kB measured; core and the theme editor carry the flowchart's parser and renderer and the media kit statically, +8.7 and +9.4 kB; the diff +0.8 kB, what every viewer gained). The editor stays within 197 kB (196.1 kB measured): the flowchart's renderer left its base chunk (the presets the portable export reads are a module of their own), which makes room for the parser's growth, the inline editor's Bold, Italic and "Make rich text" and the resize of icon and image nodes
// core 85.4, theme editor 133.3 and editor 197.4 kB with the compound layout (T07: 85, 132.9 and 197 kB measured; core and the theme editor carry the flowchart's renderer statically, +5.9 kB with "Reset positions in this group" in core's ops; the editor's base +0.9 kB: that action in the group toolbar's menu, the board menu on a group and Properties). The diff is unchanged (90.1 kB)
// core 94.1, theme editor 141.4, editor 199.3 and diff 91 kB with mindmaps (T08: 93.7, 141, 198.9 and 90.6 kB measured; core and the theme editor carry every kind statically, +8.3 and +7.7 kB: the mindmap's parser, tidy tree layout, renderer, ops and diff; the editor +1.5 kB: the mindmap module's keys, which come before the canvas's, the type's names, the Page properties hook, previews per diagram type and the theme section — its kinds and gestures are lazy chunks, measured in the "editor (first mindmap)" row; the diff +0.2 kB, what every viewer gained)
// theme editor 142.2 kB with the dash patterns drawn at the line's width and the text block's "T" preview (141.8 kB measured: it carries every renderer and the shape previews statically)
// core 111.2, theme editor 157.9, editor 200.2 and diff 91.6 kB with state diagrams (T09: 110.8, 157.5, 199.8 and 91.2 kB measured; core and the theme editor carry every kind statically, +16.9 and +15.5 kB: the state diagram's parser, renderer, shapes, ops and diff; the editor +1.8 kB: the type's names, strings, the rows and kind controls of Properties, the theme section and its previews — its kinds are a lazy chunk, measured in the "editor (first state)" row; the diff +0.5 kB, what every viewer gained)
// core 124.2, theme editor 171.2 and editor 207.1 kB with icons and images in sequence and ER (T10.2, T10.3: 123.8, 170.8 and 206.7 kB measured; core and the theme editor +1.4 kB, the editor +1.2 kB: the participant shape picker's types, the Icon button on participants and tables, the icon position default and the token hint in Properties)
// core 122.8, theme editor 169.8 and editor 205.9 kB with media in every kind and the sequence and ER fixes (122.4, 169.4 and 205.5 kB measured; core and the theme editor carry every kind statically: T10.1–T10.6 +0.9 and +0.8 kB, T11's sequence +2.6 and +3.3 kB, T11's ER +8.1 and +7.8 kB; the editor +0.5 kB with the Properties controls of icon positions and image boxes and the portable export's note, +3.8 kB with the sequence's toolbar actions, arrow picker, note placement, branches and link menu, +1.4 kB with ER subgraphs). The diff is unchanged (91.5 kB)
// core 124.6, theme editor 173.2, editor 209.8 and diff 92.6 kB with rich text labels, animated connectors, an image node's source and the responsive canvas merged in (124.2, 172.8, 209.4 and 92.2 kB measured)
// editor 210.6 kB (210.2 measured) with the image library (ImageStore: the image tool's Library, Upload and URL tabs; Source and Properties open each)
// core 125.2 kB (124.8 measured), theme-editor 173.6 kB (173.2 measured) with images in mindmaps and sequence diagrams as the flowchart's image node (render/media-node.ts in their chunks)
// core 128.8, theme-editor 175, editor 214.6 and diff 95.2 kB (128.4, 174.6, 214.2 and 94.8 measured) with the codebase audit's fixes (001 Phase 1–3: the metadata key registry, the parsers' step budget and line-indexed lexers, the elements' upgrade and inline-source handling, the History working copy, the hot paths' indexes and caches)
// core 128.8, theme-editor 175.5, editor 215.7 and diff 95.2 kB with Stage 1's A3 and A4 (the signals' robustness and Owner, the platform split, the kind registry's fail-closed lookups)
// core 128.8, theme-editor 175.5, editor 216.4 and diff 95.2 kB with Stage 2's A7 (the kernel's owner methods, claim and contributeAll, the HistoryHost port)
// core 128.8, theme-editor 176, editor 216.4 and diff 95.2 kB with Stage 2's A8 (the component shell)
// core 128.8, theme-editor 176, editor 216.9 and diff 95.2 kB with Stage 2's A9 (the elements' schema and kernel options)
// core 128.8, theme-editor 176, editor 217.6 and diff 95.2 kB A10g: the editor's group tree, kind loader, version source and host services as their own modules (+0.6–0.8 kB)
// core 128.8, theme-editor 176, editor 218.1 and diff 95.2 kB 5.3/5.4: DocumentSync and the canvas selection split into five files (+0.1 kB of module boundaries)
// core 128.8, theme-editor 176, editor 218.6 and diff 95.2 kB 5.5: the sequence module split into its parts (+0.1–0.2 kB of module boundaries)
// core 128.8, theme-editor 176, editor 219.6 and diff 95.2 kB 4.4: the renderers share the graph kit and the title block (one copy, its own chunks: +0.2–0.6 kB of chunk overhead for one diagram type, less code once several load)
// core 128.8, theme-editor 176, editor 204.3 and diff 95.2 kB A11d: the ER table and sequence gestures load with their diagram type (when.kind): the editor's first chunk is ~16 kB smaller; budgets tightened to keep it
// core 128.8, theme-editor 176, editor 204.7 and diff 95.2 kB 5.9: the kind modules' labels and toasts in the editor's message catalog (+0.4 kB)
// core 128.8, theme-editor 176, editor 205.2 and diff 95.2 kB kernel enterStage/leaveStage + HistoryStage class (A13d)
// core 128.8, theme-editor 176, editor 205.7 and diff 95.6 kB shared adapter helpers (http, subscribers, base64) and ownPreset (4.12)
// core 128.8, theme-editor 176, editor 205.7 and diff 96.1 kB kind registries open to plugin types: KindInfo, kind modules, extras, theme sections, KindUi (A11c)
// core 126.9, theme-editor 176.3, editor 207.6 and diff 96.2 kB (126.5, 175.9, 207.2 and 95.8 measured) the final size pass (BUG-017): every one re-set to measured + 0.4 kB (core's tightened, the theme editor's and the diff's had 0.1 and 0.3 kB); the editor's order slider walk and the types' OrderSims load on demand (−0.7 kB), then re-set to measured + 0.4 kB (over the last budget: the BUG-003 flowchart parser phases, the BUG-008 popover host)
// editor 208.1 and diff 97.2 kB (207.7 and 96.8 measured): the 001 view/diff stream (BUG-013–016, BUG-023: the kernel lists and services, the shared attribute parsers and kernel options, History on the session's one shown model) after the size pass, re-set to measured + 0.4 kB; then ComponentShell without the dialogs (the studio and the theme editor make their own, BUG-017: −0.8 to −1.1 kB in every viewer and diff row), tightened to measured + 0.4 kB
// editor 211.1 kB (210.7 measured): 0.5.0's smart guides (task 005: the guide engine, session and overlay in the editor's first chunk, +2.8–3.1 kB; the flowchart's legacy layout removed, −0.2 kB in its chunk), re-set to measured + 0.4 kB
// core 152.2 kB (151.8 measured): the auto layout as Mermaid's (dagre from dagre-d3-es and the lodash-es functions it uses, bundled: +22–25 kB wherever a graph renderer loads), re-set to measured + 0.4 kB
// theme-editor 201.4 kB (201.0 measured): the auto layout as Mermaid's (dagre from dagre-d3-es and the lodash-es functions it uses, bundled: +22–25 kB wherever a graph renderer loads), re-set to measured + 0.4 kB
// core 152.9 kB (152.5 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
// theme-editor 202.4 kB (202.0 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
// editor 212.6 kB (212.2 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
// core 153.3 kB (152.9 measured): the layout-off diff's pinned places (both versions' drawn boxes pinned, removed items where the old version drew them), re-set to measured + 0.4 kB
// diff 97 kB (96.6 measured): the layout-off diff's pinned places (both versions' drawn boxes pinned, removed items where the old version drew them), re-set to measured + 0.4 kB
// core 156.1, theme-editor 206.1, editor 217.1 and diff 100.5 kB (155.7, 205.7, 216.7 and 100.1 measured): design 006 (the theme / style split: the look pass — hand-drawn lines and fill styles, render/look.ts, about 3 kB in every first chunk — the Sketch and Mermaid styles, the style registry and validation), re-set to measured + 0.4 kB
// theme-editor 163 kB (162.6 measured) and style-editor 162.4 kB (162.0 measured, a new entry): the theme editor and the style editor as two split dialogs over the theme and style models (no style toolbar, item tiles, field rows or pan-zoom preview any more; each still carries every renderer for its previews), re-set to measured + 0.4 kB
// editor 217.5 kB (217.1 measured): the theme menu's Styles column (the two-column theme and style popover, the editor's style choice), re-set to measured + 0.4 kB
// theme-editor 163.8, style-editor 163.2, editor 218.1 and diff 101.2 kB (163.4, 162.8, 217.7 and 100.8 measured): mindmap readability (labels on a patterned or removed fill take a colour that reads on the page and a fainter hatching, render/look.ts in the main thread's and the worker's bundles; the mindmap's +N badge kept solid with a readable count), re-set to measured + 0.4 kB
// editor 218.7 and diff 101.8 kB (218.3 and 101.4 measured): wheel activation (the kernel's focus gate for the wheel, pinch and touch: the activation state and its listeners, the viewport's gate, the touch-action and ring CSS, the `wheel-activation` option of every product, the "Click to zoom" hint), re-set to measured + 0.4 kB
// theme-editor 165.8 and style-editor 167.2 kB (165.4 and 166.8 measured): the style editor's pages (Global and a page per diagram type with overrides, the style model's per-type overrides and section looks, the preview's type arrows and dots; the editors share the messages, the CSS, the shell and the preview), re-set to measured + 0.4 kB
// style-editor 166.1 kB (165.7 measured): the style editor's type pages hold only the type's own settings, the style
// model back to Global's controls only (no per-type overrides or section looks), Use style and Import load a draft;
// tightened to measured + 0.4 kB
// theme-editor 166.4 kB (166.0 measured): the theme editor edits a draft as the style editor does (Use theme and its
// menu, Import into the draft, Save as new, the Colours / All colours pages in place of Start from and Advanced, the
// preview's type arrows and dots in place of its tabs), re-set to measured + 0.4 kB
// core 157.3, theme-editor 167.6, style-editor 167.2, editor 219.9 and diff 102.9 kB (156.9, 167.2, 166.8, 219.5 and 102.5 measured): readable labels in every diagram type (render/look.ts's label pass before the look, with the CSS colour names its contrast reads; the sequence badges' and tags' text by contrast and look-solid; Default Dark's Mermaid colours in the bundled theme; the theme menu's Edit theme… / Edit style… behind the editor's editThemes), re-set to measured + 0.4 kB
// core 158.1, theme-editor 168.5, style-editor 168, editor 220.8 and diff 103.3 kB (157.7, 168.1, 167.6, 220.4 and 102.9 measured): the measurement's gzip moved from node:zlib to pako (the same chunks: node:zlib compresses with whichever zlib the Node binary carries, and the official builds' Chromium zlib, which CI runs, measured 0.4 to 1.1 kB more than the system zlib these budgets were measured with), re-set to measured + 0.4 kB
// core 158.7, theme-editor 169.1, style-editor 168.6, editor 221.3 and diff 103.8 kB (158.3, 168.7, 168.2, 220.9 and 103.4 measured): connector layers (core/render/stack.ts in every render: a container drawn with everything in it, a connector on the layer of its higher end), re-set to measured + 0.4 kB
// core 159.1, theme-editor 169.5 and style-editor 169.1 kB (158.7, 169.1 and 168.7 measured): sequence message labels fitted to their arrow (text/fit.ts: word wrap, long words broken, three lines with "…" and the whole text as a tooltip; the renderer's label widths for arrows and self messages), re-set to measured + 0.4 kB
// core 159.5, theme-editor 169.9 and style-editor 169.6 kB (159.1, 169.5 and 169.2 measured): sequence box title areas and participant spacing (the box's pad / padTop and wrapped title, heads kept apart; the style editor's Boxes fields), re-set to measured + 0.4 kB
// core 160.1, theme-editor 170.5 and style-editor 170.2 kB (159.7, 170.1 and 169.8 measured): 0.6.0 fixes: connector layers, text scale, sequence labels and boxes, re-set to measured + 0.4 kB
for (const [entry, budget] of [['core', 160.1], ['theme-editor', 170.5], ['style-editor', 170.2], ['editor', 221.3], ['diff', 103.8]]) {
  const b = await bundle(entry);
  report(entry, b.size(b.base), budget * KB);
  if (entry === 'editor') {
    // the editor with a document of each type: its view, ops and edit kinds in one chunk (T01.9; 181.9, 187.4 and 180.4 kB measured)
    // 201.5 kB with the shape catalogue (T02: 195.4, 201 and 194 kB measured); 197.3 kB once the shapes beyond the 17 load with the flowchart's editor code (T02.9: 195.9, 196.9 and 189.9 kB measured)
    // 198.4 kB with media in the scene (T03: 197, 198 and 190.9 kB measured); 200.8 kB with the icon registry (T04: 199.4, 200.4 and 193.4 kB measured)
    // 207 kB with the insert dock (T05: 206.5, 205.8 and 198.7 kB measured; the editor's +5.4 kB, and in the flowchart's edit kind the icon and image node ops and the palette's sections)
    // 219 kB with flowchart content (T06: 218.6, 205.7 and 198.4 kB measured; the flowchart's +12.1 kB: its renderer's growth, the media kit, which the catalogue the edit kind reads registers with the shapes, and the parser's growth in the base)
    // 225.6 kB with the compound layout (T07: 225.2, 206.6 and 199.2 kB measured; the flowchart's +5.1 kB and the editor's +0.9 kB)
    // 227.6 kB with mindmaps (T08: 227.2, 208.4 and 201.1 kB measured: the editor's +1.5 kB)
    // 229.7 kB with state diagrams (T09: 229.3, 209.3 and 202 kB measured: the editor's +1.8 kB; the flowchart's chunk +0.8 kB)
    // 237.8 kB with icons and images in sequence and ER (T10.2, T10.3: 237.4 kB measured, the editor's +1.2 kB; every editor row below grows the same way)
    // 237 kB with media in every kind and the sequence and ER fixes (T10, T11: 236.6, 216.7 and 222.4 kB measured: the editor's +5.7 kB; the ER's chunk +14.6 kB, its parser, renderer and subgraph editing)
    // 241.4 kB with rich text labels, animated connectors, an image node's source and the responsive canvas merged in (241, 233.7 and 228.3 kB measured)
    // 242.4 kB (242 kB measured) with image and icon states drawn as the flowchart's image nodes (render/media-node.ts, shared)
    // 243 kB (242.6 kB measured) with the image library (ImageStore: the image tool's Library, Upload and URL tabs; Source and Properties open each)
    // 247.4 kB (the flowchart's 247 kB measured) with the codebase audit's fixes (001 Phase 1–3: the metadata key registry, the parsers' step budget and line-indexed lexers, the elements' upgrade and inline-source handling, the History working copy, the hot paths' indexes and caches)
    // 247.9 kB (247.5 kB measured) with core untangled (A2: the extended shapes and the media kit register from core/extras.ts, which the editor's flowchart kind imports itself)
    // 248.7 kB (248.3 kB measured) with Stage 1's A3 and A4 (the signals' robustness and Owner, the platform split, the kind registry's fail-closed lookups)
    // 249.4 kB (249.0 kB measured) with Stage 2's A7 (the kernel's owner methods, claim and contributeAll, the HistoryHost port)
    // 249.9 kB (249.5 kB measured) with Stage 2's A9 (the elements' schema and kernel options)
    // 250.6 kB (250.2 kB measured) A10g: the editor's group tree, kind loader, version source and host services as their own modules (+0.6–0.8 kB)
    // 251 kB (250.6 kB measured) 5.3/5.4: DocumentSync and the canvas selection split into five files (+0.1 kB of module boundaries)
    // 251.6 kB (251.2 kB measured) 5.5: the sequence module split into its parts (+0.1–0.2 kB of module boundaries)
    // 252.5 kB (252.1 kB measured) 4.4: the renderers share the graph kit and the title block (one copy, its own chunks: +0.2–0.6 kB of chunk overhead for one diagram type, less code once several load)
    // 253 kB (252.6 kB measured) 4.5: the ops kinds share the ops kit (a chunk of its own: +0.1–0.4 kB for one diagram type)
    // 237.7 kB (237.3 kB measured) A11d: the ER table and sequence gestures load with their diagram type (when.kind): the editor's first chunk is ~16 kB smaller; budgets tightened to keep it
    // with its own modules where the type has them (A11d: they load with the type); 239 kB: the sequence diagram with
    // its gestures is 238.6 kB measured; 239.4: with 5.9's catalog strings (239.0); 239.9: kernel enterStage/leaveStage + HistoryStage class (A13d, 239.5 measured); 240.5: shared adapter helpers (4.12, 240.1 measured); 241.3: the kernel panel stacks (A16, 240.9 measured)
    // flowchart 245.1, sequence 244.3 and ER 244.1 kB (244.7, 243.9 and 243.7 measured) the final size pass (BUG-017): the order slider's walk and the types' OrderSims load on demand (−0.6 to −2.2 kB), then re-set to measured + 0.4 kB; over the last budget: the BUG-003 phase splits, the BUG-008 popover host and the editor's shared helpers
    const KIND_MODULES = { sequence: 'src/editor/modules/sequence/index.ts', er: 'src/editor/modules/er-table/index.ts' };
    for (const k of ['flowchart', 'sequence', 'er']) {
      const kind = lazy(b, `src/editor/kinds/${k}/index.ts`, b.base);
      const mods = KIND_MODULES[k] ? lazy(b, KIND_MODULES[k], new Set([...b.base, ...kind])) : [];
      // flowchart 245.6, sequence 244.8 and ER 244.6 kB (245.2, 244.4 and 244.2 measured): the 001 view/diff stream (BUG-013–016, BUG-023: the kernel lists and services, the shared attribute parsers and kernel options, History on the session's one shown model) after the size pass, re-set to measured + 0.4 kB
      // flowchart 248.4, sequence 247.8 and ER 247.5 kB (248.0, 247.4 and 247.1 measured): 0.5.0's smart guides (task 005: the guide engine, session and overlay in the editor's first chunk, +2.8–3.1 kB; the flowchart's legacy layout removed, −0.2 kB in its chunk), re-set to measured + 0.4 kB
      // editor (first flowchart) 273.2 kB (272.8 measured): the auto layout as Mermaid's (dagre from dagre-d3-es and the lodash-es functions it uses, bundled: +22–25 kB wherever a graph renderer loads), re-set to measured + 0.4 kB
      // editor (first er) 272.2 kB (271.8 measured): the auto layout as Mermaid's (dagre from dagre-d3-es and the lodash-es functions it uses, bundled: +22–25 kB wherever a graph renderer loads), re-set to measured + 0.4 kB
      // editor (first flowchart) 274.8 kB (274.4 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
      // editor (first sequence) 249.6 kB (249.2 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
      // editor (first er) 273.7 kB (273.3 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
      // editor (first flowchart / sequence / er) 279.2, 254.1 and 278.2 kB (278.8, 253.7 and 277.8 measured): design 006 (the theme / style split: the look pass — hand-drawn lines and fill styles, render/look.ts, about 3 kB in every first chunk — the Sketch and Mermaid styles, the style registry and validation), re-set to measured + 0.4 kB
      // editor (first flowchart / sequence / er) 280.1, 255 and 279.1 kB (279.7, 254.6 and 278.7 measured): mindmap readability (labels on a patterned or removed fill take a colour that reads on the page and a fainter hatching, render/look.ts in the main thread's and the worker's bundles; the mindmap's +N badge kept solid with a readable count), re-set to measured + 0.4 kB
      // editor (first flowchart / sequence / er) 280.7, 255.6 and 279.7 kB (280.3, 255.2 and 279.3 measured): wheel activation (the kernel's focus gate for the wheel, pinch and touch: the activation state and its listeners, the viewport's gate, the touch-action and ring CSS, the `wheel-activation` option of every product, the "Click to zoom" hint), re-set to measured + 0.4 kB
      // editor (first flowchart / sequence / er) 281.9, 256.9 and 280.9 kB (281.5, 256.5 and 280.5 measured): readable labels in every diagram type (render/look.ts's label pass before the look, with the CSS colour names its contrast reads; the sequence badges' and tags' text by contrast and look-solid; Default Dark's Mermaid colours in the bundled theme; the theme menu's Edit theme… / Edit style… behind the editor's editThemes), re-set to measured + 0.4 kB
      // editor (first flowchart / sequence / er) 282.9, 257.9 and 281.9 kB (282.5, 257.5 and 281.5 measured): the measurement's gzip moved from node:zlib to pako (the same chunks: node:zlib compresses with whichever zlib the Node binary carries, and the official builds' Chromium zlib, which CI runs, measured 0.4 to 1.1 kB more than the system zlib these budgets were measured with), re-set to measured + 0.4 kB
      // editor (first flowchart / sequence / er) 283.4, 258.4 and 282.4 kB (283.0, 258.0 and 282.0 measured): connector layers (core/render/stack.ts in every render: a container drawn with everything in it, a connector on the layer of its higher end), re-set to measured + 0.4 kB
      // editor (first sequence) 258.9 kB (258.5 measured): sequence message labels fitted to their arrow (text/fit.ts: word wrap, long words broken, three lines with "…" and the whole text as a tooltip; the renderer's label widths for arrows and self messages), re-set to measured + 0.4 kB
      // editor (first sequence) 259.8 kB (259.4 measured): 0.6.0 fixes: connector layers, text scale, sequence labels and boxes, re-set to measured + 0.4 kB
      report(`editor (first ${k})`, b.size(b.base) + b.size(kind) + b.size(mods), ({ flowchart: 283.4, sequence: 259.8, er: 282.4 })[k] * KB);
    }
    {
      // a mindmap: its kinds and the mindmap module's gestures, both loaded with the first mindmap (T08: 228.3 kB measured; the view, ops and edit kinds with the geometry of bang and cloud and the media kit, which its edit kind registers as the flowchart's does, and the drag, handles and keys of the outline)
      const kind = lazy(b, 'src/editor/kinds/mindmap/index.ts', b.base);
      const gestures = lazy(b, 'src/editor/modules/mindmap/gestures.ts', new Set([...b.base, ...kind]));
      // 230.3 kB with state diagrams (T09, 229.9 kB measured: the editor's +1.8 kB)
      // 237 kB with media in every kind and the sequence and ER fixes (T10, T11: 236.6 kB measured)
      // 240.6 kB with rich text labels, animated connectors, an image node's source and the responsive canvas merged in (240.2 kB measured)
      // 241.1 kB (240.7 kB measured) with image and icon states drawn as the flowchart's image nodes (render/media-node.ts, shared)
      // 241.7 kB (241.3 kB measured) with the image library (ImageStore: the image tool's Library, Upload and URL tabs; Source and Properties open each)
      // 243.4 kB (243 kB measured) with images in mindmaps and sequence diagrams as the flowchart's image node (render/media-node.ts in their chunks)
      // 247.6 kB (247.2 kB measured) with the codebase audit's fixes (001 Phase 1–3: the metadata key registry, the parsers' step budget and line-indexed lexers, the elements' upgrade and inline-source handling, the History working copy, the hot paths' indexes and caches)
      // 248.2 kB (247.8 kB measured) with core untangled (A2: the extended shapes and the media kit register from core/extras.ts, which the editor's flowchart kind imports itself)
      // 249 kB (248.6 kB measured) with Stage 1's A3 and A4 (the signals' robustness and Owner, the platform split, the kind registry's fail-closed lookups)
      // 249.7 kB (249.3 kB measured) with Stage 2's A7 (the kernel's owner methods, claim and contributeAll, the HistoryHost port)
      // 250.2 kB (249.8 kB measured) with Stage 2's A9 (the elements' schema and kernel options)
      // 250.9 kB (250.5 kB measured) A10g: the editor's group tree, kind loader, version source and host services as their own modules (+0.6–0.8 kB)
      // 251.3 kB (250.9 kB measured) 5.3/5.4: DocumentSync and the canvas selection split into five files (+0.1 kB of module boundaries)
      // 251.8 kB (251.4 kB measured) 5.5: the sequence module split into its parts (+0.1–0.2 kB of module boundaries)
      // 252.7 kB (252.3 kB measured) 4.4: the renderers share the graph kit and the title block (one copy, its own chunks: +0.2–0.6 kB of chunk overhead for one diagram type, less code once several load)
      // 253.5 kB (253.1 kB measured) 4.5: the ops kinds share the ops kit (a chunk of its own: +0.1–0.4 kB for one diagram type)
      // 238.2 kB (237.8 kB measured) A11d: the ER table and sequence gestures load with their diagram type (when.kind): the editor's first chunk is ~16 kB smaller; budgets tightened to keep it
      // 238.7 kB (238.3 kB measured) 5.9: the kind modules' labels and toasts in the editor's message catalog (+0.4 kB)
      // 239.2 kB (238.8 kB measured) kernel enterStage/leaveStage + HistoryStage class (A13d)
      // 239.7 kB (239.3 kB measured) shared adapter helpers (http, subscribers, base64) and ownPreset (4.12) · 240.4 kB (240.0 measured) the kernel panel stacks (A16)
      // 243.4 kB (243.0 kB measured) the final size pass (BUG-017): the order slider's walk and the types' OrderSims load on demand (−0.6 to −2.2 kB), then re-set to measured + 0.4 kB; over the last budget: the BUG-003 phase splits, the BUG-008 popover host and the editor's shared helpers
      // 243.9 kB (243.5 measured): the 001 view/diff stream (BUG-013–016, BUG-023: the kernel lists and services, the shared attribute parsers and kernel options, History on the session's one shown model) after the size pass, re-set to measured + 0.4 kB
      // 246.9 kB (246.5 measured): 0.5.0's smart guides (task 005: the guide engine, session and overlay in the editor's first chunk, +2.8–3.1 kB; the flowchart's legacy layout removed, −0.2 kB in its chunk), re-set to measured + 0.4 kB
      // editor (first mindmap) 248.7 kB (248.3 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
      // editor (first mindmap) 253.2 kB (252.8 measured): design 006 (the theme / style split: the look pass — hand-drawn lines and fill styles, render/look.ts, about 3 kB in every first chunk — the Sketch and Mermaid styles, the style registry and validation), re-set to measured + 0.4 kB
      // editor (first mindmap) 254.2 kB (253.8 measured): mindmap readability (labels on a patterned or removed fill take a colour that reads on the page and a fainter hatching, render/look.ts in the main thread's and the worker's bundles; the mindmap's +N badge kept solid with a readable count), re-set to measured + 0.4 kB
      // editor (first mindmap) 254.7 kB (254.3 measured): wheel activation (the kernel's focus gate for the wheel, pinch and touch: the activation state and its listeners, the viewport's gate, the touch-action and ring CSS, the `wheel-activation` option of every product, the "Click to zoom" hint), re-set to measured + 0.4 kB
      // editor (first mindmap) 255.9 kB (255.5 measured): readable labels in every diagram type (render/look.ts's label pass before the look, with the CSS colour names its contrast reads; the sequence badges' and tags' text by contrast and look-solid; Default Dark's Mermaid colours in the bundled theme; the theme menu's Edit theme… / Edit style… behind the editor's editThemes), re-set to measured + 0.4 kB
      // editor (first mindmap) 256.9 kB (256.5 measured): the measurement's gzip moved from node:zlib to pako (the same chunks: node:zlib compresses with whichever zlib the Node binary carries, and the official builds' Chromium zlib, which CI runs, measured 0.4 to 1.1 kB more than the system zlib these budgets were measured with), re-set to measured + 0.4 kB
      // editor (first mindmap) 257.4 kB (257.0 measured): connector layers (core/render/stack.ts in every render: a container drawn with everything in it, a connector on the layer of its higher end), re-set to measured + 0.4 kB
      report('editor (first mindmap)', b.size(b.base) + b.size(new Set([...kind, ...gestures])), 257.4 * KB);
    }
    // a state diagram: its view, ops and edit kinds in one chunk loaded with the first state diagram (T09: 240.5 kB measured; the parser, compound layout, renderer, state shapes, ops, palette and Properties controls)
    // 249.4 kB with media in every kind and the sequence and ER fixes (T10, T11: 249 kB measured)
    // 253 kB with rich text labels, animated connectors, an image node's source and the responsive canvas merged in (252.6 kB measured)
    // 255.3 kB (254.9 kB measured) with image and icon states drawn as the flowchart's image nodes (render/media-node.ts, shared)
    // 255.9 kB (255.5 kB measured) with the image library (ImageStore: the image tool's Library, Upload and URL tabs; Source and Properties open each)
    // 260.6 kB (260.2 kB measured) with the codebase audit's fixes (001 Phase 1–3: the metadata key registry, the parsers' step budget and line-indexed lexers, the elements' upgrade and inline-source handling, the History working copy, the hot paths' indexes and caches)
    // 261.2 kB (260.8 kB measured) with core untangled (A2: the extended shapes and the media kit register from core/extras.ts, which the editor's flowchart kind imports itself)
    // 262 kB (261.6 kB measured) with Stage 1's A3 and A4 (the signals' robustness and Owner, the platform split, the kind registry's fail-closed lookups)
    // 262.7 kB (262.3 kB measured) with Stage 2's A7 (the kernel's owner methods, claim and contributeAll, the HistoryHost port)
    // 263.2 kB (262.8 kB measured) with Stage 2's A9 (the elements' schema and kernel options)
    // 264 kB (263.6 kB measured) A10g: the editor's group tree, kind loader, version source and host services as their own modules (+0.6–0.8 kB)
    // 264.7 kB (264.3 kB measured) 5.5: the toolbars and the ER table split into their parts (+0.1–0.3 kB of module boundaries)
    // 265.2 kB (264.8 kB measured) 5.5: the code panel split into its parts (+0.1 kB of module boundaries)
    // 265.9 kB (265.5 kB measured) 4.5: the ops kinds share the ops kit (a chunk of its own: +0.1–0.4 kB for one diagram type)
    // 252.1 kB (251.7 kB measured) A11d: the ER table and sequence gestures load with their diagram type (when.kind): the editor's first chunk is ~16 kB smaller; budgets tightened to keep it
    // 252.5 kB (252.1 kB measured) 5.9: the kind modules' labels and toasts in the editor's message catalog (+0.4 kB)
    // 253 kB (252.6 kB measured) kernel enterStage/leaveStage + HistoryStage class (A13d)
    // 253.5 kB (253.1 kB measured) shared adapter helpers (http, subscribers, base64) and ownPreset (4.12) · 254.4 kB (254.0 measured) the kernel panel stacks (A16)
    // 258.4 kB (258.0 kB measured) the final size pass (BUG-017): the order slider's walk and the types' OrderSims load on demand (−0.6 to −2.2 kB), then re-set to measured + 0.4 kB; over the last budget: the BUG-003 phase splits, the BUG-008 popover host and the editor's shared helpers
    // 258.9 kB (258.5 measured): the 001 view/diff stream (BUG-013–016, BUG-023: the kernel lists and services, the shared attribute parsers and kernel options, History on the session's one shown model) after the size pass, re-set to measured + 0.4 kB
    // 261.9 kB (261.5 measured): 0.5.0's smart guides (task 005: the guide engine, session and overlay in the editor's first chunk, +2.8–3.1 kB; the flowchart's legacy layout removed, −0.2 kB in its chunk), re-set to measured + 0.4 kB
    // editor (first state) 286.6 kB (286.2 measured): the auto layout as Mermaid's (dagre from dagre-d3-es and the lodash-es functions it uses, bundled: +22–25 kB wherever a graph renderer loads), re-set to measured + 0.4 kB
    // editor (first state) 288.2 kB (287.8 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
    // editor (first state) 292.9 kB (292.5 measured): design 006 (the theme / style split: the look pass — hand-drawn lines and fill styles, render/look.ts, about 3 kB in every first chunk — the Sketch and Mermaid styles, the style registry and validation), re-set to measured + 0.4 kB
    // editor (first state) 293.7 kB (293.3 measured): mindmap readability (labels on a patterned or removed fill take a colour that reads on the page and a fainter hatching, render/look.ts in the main thread's and the worker's bundles; the mindmap's +N badge kept solid with a readable count), re-set to measured + 0.4 kB
    // editor (first state) 294.3 kB (293.9 measured): wheel activation (the kernel's focus gate for the wheel, pinch and touch: the activation state and its listeners, the viewport's gate, the touch-action and ring CSS, the `wheel-activation` option of every product, the "Click to zoom" hint), re-set to measured + 0.4 kB
    // editor (first state) 295.5 kB (295.1 measured): readable labels in every diagram type (render/look.ts's label pass before the look, with the CSS colour names its contrast reads; the sequence badges' and tags' text by contrast and look-solid; Default Dark's Mermaid colours in the bundled theme; the theme menu's Edit theme… / Edit style… behind the editor's editThemes), re-set to measured + 0.4 kB
    // editor (first state) 296.6 kB (296.2 measured): the measurement's gzip moved from node:zlib to pako (the same chunks: node:zlib compresses with whichever zlib the Node binary carries, and the official builds' Chromium zlib, which CI runs, measured 0.4 to 1.1 kB more than the system zlib these budgets were measured with), re-set to measured + 0.4 kB
    // editor (first state) 297.1 kB (296.7 measured): connector layers (core/render/stack.ts in every render: a container drawn with everything in it, a connector on the layer of its higher end), re-set to measured + 0.4 kB
    report('editor (first state)', b.size(b.base) + b.size(lazy(b, 'src/editor/kinds/state/index.ts', b.base)), 297.1 * KB);
    // the insert dock's lazy chunks (T05): the pickers (icon picker, image tool, emoji picker and their glue), the shape palette block, the Connector and Container tools, the English emoji data (§4.5: at most 30 kB)
    const loaded = new Set([...b.base, ...lazy(b, 'src/editor/kinds/flowchart/index.ts', b.base)]);
    // 13.2 kB with the image tool's Icon tab, the overlay scrollbars of its grids and its place by the toolbar (12.8 kB measured)
    // pickers 12 and emoji data 29.4 kB (11.6 and 29.0 kB measured) the final size pass (BUG-017): tightened to measured + 0.4 kB; the shape palette's 4 kB (3.6 measured) is that already
    report('editor pickers (lazy chunk)', b.size(new Set(lazy(b, 'src/editor/modules/insert/media.ts', loaded))), 12 * KB);
    report('shape palette (lazy chunk)', b.size(new Set(lazy(b, 'src/ui/blocks/shape-palette.ts', loaded))), 4 * KB);
    report('emoji data, English (lazy chunk)', b.size(new Set(lazy(b, 'src/emoji/en.ts', loaded))), 29.4 * KB);
    // 234.6 kB with the icon registry (T04, 234.2 kB measured)
    // 232.1 kB with media in the scene (T03, 231.7 kB measured); 230.7 kB once the shapes beyond the 17 load with the flowchart's editor code (T02.9, 230.3 kB measured); 234.8 kB with the shape catalogue (T02, 234.3 kB measured); 224 kB once the editor loads diagram types on demand (220.7 kB measured); 233 kB before
    // 239.9 kB with the insert dock (T05, 239.5 kB measured: the editor's +5.4 kB)
    // 240.5 kB with the compound layout (T07, 240.1 kB measured: the editor's +0.9 kB)
    // 242.4 kB with mindmaps (T08, 242 kB measured: the editor's +1.5 kB)
    // 243.3 kB with state diagrams (T09, 242.9 kB measured: the editor's +1.8 kB)
    // 249.1 kB with media in every kind and the sequence and ER fixes (T10, T11: 248.7 kB measured)
    // 252.9 kB with rich text labels, animated connectors, an image node's source and the responsive canvas merged in (252.5 kB measured)
    // 253.7 kB (253.3 kB measured) with the image library (ImageStore: the image tool's Library, Upload and URL tabs; Source and Properties open each)
    // 258.1 kB (257.7 kB measured) with the codebase audit's fixes (001 Phase 1–3: the metadata key registry, the parsers' step budget and line-indexed lexers, the elements' upgrade and inline-source handling, the History working copy, the hot paths' indexes and caches)
    // 258.9 kB (258.5 kB measured) with Stage 1's A3 and A4 (the signals' robustness and Owner, the platform split, the kind registry's fail-closed lookups)
    // 259.3 kB (258.9 kB measured) with Stage 2's A6 (the module host's replaces, default providers and sheets given back)
    // 259.8 kB (259.4 kB measured) with Stage 2's A8 (the component shell)
    // 260.8 kB (260.4 kB measured) A10g: the editor's group tree, kind loader, version source and host services as their own modules (+0.6–0.8 kB)
    // 261.2 kB (260.8 kB measured) 5.3/5.4: DocumentSync and the canvas selection split into five files (+0.1 kB of module boundaries)
    // 261.6 kB (261.2 kB measured) 5.5: the toolbars and the ER table split into their parts (+0.1–0.3 kB of module boundaries)
    // 262 kB (261.6 kB measured) 5.5: the code panel split into its parts (+0.1 kB of module boundaries)
    // 262.7 kB (262.3 kB measured) 4.4: the renderers share the graph kit and the title block (one copy, its own chunks: +0.2–0.6 kB of chunk overhead for one diagram type, less code once several load)
    // 263.2 kB (262.8 kB measured) 4.7: the group tree and escapeRegExp as shared modules (+0.1 kB)
    // 247.8 kB (247.4 kB measured) A11d: the ER table and sequence gestures load with their diagram type (when.kind): the editor's first chunk is ~16 kB smaller; budgets tightened to keep it
    // 248.3 kB (247.9 kB measured) 4.9: the diff reports missing fonts too (+0.1 kB)
    // 248.9 kB (248.5 kB measured) DiffSession split into VersionStore + DiffExporter (A13c)
    // 249.3 kB (248.9 kB measured) kernel enterStage/leaveStage + HistoryStage class (A13d)
    // 249.8 kB (249.4 kB measured) shared adapter helpers (http, subscribers, base64) and ownPreset (4.12)
    // 250.3 kB (249.9 kB measured) the editor waits for a type's kinds before it parses (pending check)
    // 252.1 kB (251.7 kB measured) the final size pass (BUG-017): the order slider's walk and the types' OrderSims load on demand (−0.6 to −2.2 kB), then re-set to measured + 0.4 kB; over the last budget: the BUG-003 phase splits, the BUG-008 popover host and the editor's shared helpers
    // 253.2 kB (252.8 measured): the 001 view/diff stream (BUG-013–016, BUG-023: the kernel lists and services, the shared attribute parsers and kernel options, History on the session's one shown model) after the size pass, re-set to measured + 0.4 kB
    // 253.9 kB (253.5 measured): the Compare timeline's pair from the last two dots clicked and After / Before dragged to another row, measured + 0.4 kB
    // 256.9 kB (256.5 measured): 0.5.0's smart guides (task 005: the guide engine, session and overlay in the editor's first chunk, +2.8–3.1 kB; the flowchart's legacy layout removed, −0.2 kB in its chunk), re-set to measured + 0.4 kB
    // editor + History opened 258.4 kB (258.0 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
    // editor + History opened 258.8 kB (258.4 measured): the layout-off diff's pinned places (both versions' drawn boxes pinned, removed items where the old version drew them), re-set to measured + 0.4 kB
    // editor + History opened 263.3 kB (262.9 measured): design 006 (the theme / style split: the look pass — hand-drawn lines and fill styles, render/look.ts, about 3 kB in every first chunk — the Sketch and Mermaid styles, the style registry and validation), re-set to measured + 0.4 kB
    // editor + History opened 264.2 kB (263.8 measured): mindmap readability (labels on a patterned or removed fill take a colour that reads on the page and a fainter hatching, render/look.ts in the main thread's and the worker's bundles; the mindmap's +N badge kept solid with a readable count), re-set to measured + 0.4 kB
    // editor + History opened 264.8 kB (264.4 measured): wheel activation (the kernel's focus gate for the wheel, pinch and touch: the activation state and its listeners, the viewport's gate, the touch-action and ring CSS, the `wheel-activation` option of every product, the "Click to zoom" hint), re-set to measured + 0.4 kB
    // editor + History opened 266 kB (265.6 measured): readable labels in every diagram type (render/look.ts's label pass before the look, with the CSS colour names its contrast reads; the sequence badges' and tags' text by contrast and look-solid; Default Dark's Mermaid colours in the bundled theme; the theme menu's Edit theme… / Edit style… behind the editor's editThemes), re-set to measured + 0.4 kB
    // editor + History opened 267 kB (266.6 measured): the measurement's gzip moved from node:zlib to pako (the same chunks: node:zlib compresses with whichever zlib the Node binary carries, and the official builds' Chromium zlib, which CI runs, measured 0.4 to 1.1 kB more than the system zlib these budgets were measured with), re-set to measured + 0.4 kB
    // editor + History opened 267.5 kB (267.1 measured): connector layers (core/render/stack.ts in every render: a container drawn with everything in it, a connector on the layer of its higher end), re-set to measured + 0.4 kB
    report('editor + History opened', b.size(b.base) + b.size(lazy(b, 'src/diff/history.ts', b.base)), 267.5 * KB);
  }
}

// ---- 2. the library build (vite, every entry at once, shared chunks) -------------------------------------------------

console.log('library build (vite, dist/ chunks)');
const lib = `${out}/lib`;
await viteBuild({ configFile: 'vite.lib.config.ts', logLevel: 'error', build: { outDir: lib, emptyOutDir: true, manifest: true, sourcemap: false } });
const manifest = JSON.parse(readFileSync(`${lib}/.vite/manifest.json`, 'utf8'));
// the optional `mermaid` peer is never imported by name: a consumer's bundler would try to resolve it (old D5)
for (const { file } of Object.values(manifest)) {
  const code = readFileSync(`${lib}/${file}`, 'utf8');
  if (/\bimport\s*\(\s*["'`]mermaid["'`]\s*\)|\bfrom\s*["']mermaid["']/.test(code)) {
    console.log(`${file}: imports "mermaid" by name`);
    failed = true;
  }
}
const libSize = new Map();
const chunkSize = async (key) => {
  if (!libSize.has(key)) {
    const code = readFileSync(`${lib}/${manifest[key].file}`, 'utf8');
    const min = await transform(code, { minifyWhitespace: true, format: 'esm', logLevel: 'error' });
    libSize.set(key, gzipSize(min.code));
  }
  return libSize.get(key);
};
const libClosure = (key, seen = new Set()) => {
  if (!manifest[key]) throw new Error(`size: ${key} is not a chunk of the library build`);
  if (seen.has(key)) return seen;
  seen.add(key);
  for (const i of manifest[key].imports ?? []) libClosure(i, seen);
  return seen;
};
/** What a scenario loads: the static closures of the entry and of the lazy chunks it opens. */
const loads = async (keys) => {
  const all = new Set();
  for (const k of keys) libClosure(k, all);
  let n = 0;
  for (const k of all) n += await chunkSize(k);
  return { n, all };
};
// a core module the viewer and the diff load on demand (a type's view kind and diff kind, the shapes
// beyond the 17): its own chunk, or (core imports it statically too) the shared chunk they load it from
const lazyChunk = (path, name, prefix) =>
  manifest[path] ? path : Object.keys(manifest).find((k) => !k.startsWith('src/') && manifest[k].isDynamicEntry && (prefix ? manifest[k].file.startsWith(prefix) : manifest[k].name === name));
// a type's view kind and diff kind (A12: core/kinds/<type>/view.ts, diff-kind.ts; their chunks are named after the type, vite.lib.config.ts)
const kindChunk = (type, file = 'view') => lazyChunk(`src/core/kinds/${type}/${file}.ts`, file, `chunks/${type}-${file}-`);
const FLOW = kindChunk('flowchart');
const FLOW_DIFF = kindChunk('flowchart', 'diff-kind');
const SHAPES = lazyChunk('src/core/extras.ts', 'extended');
const BUILTIN_ICONS = lazyChunk('src/icons/builtin.ts', 'builtin');
const HISTORY = ['src/view/modules/history.ts', 'src/diff/history.ts'];
// budgets: the measurement once History stopped importing the editor's chunk and the diff its kinds and panels (component architecture §10.1), plus about 2 kB; the viewer, editor and diff rows re-measured after the kernel split, the blocks merge and the element lifecycle, and the viewer + History and diff rows again after History in place, plus about 0.5 kB; the viewer and diff rows again with the 0.3 host hooks (the `worker-inline` entry puts the worker client into a chunk of its own), plus about 0.3 kB, and the viewer + History and diff rows once more with the 0.3 fixes and the hooks together, plus about 0.3 kB
// the shape catalogue (T02) added about 10 kB to every row with flowchart code (each row's measurement in its comment);
// loading the shapes beyond the 17 on demand (T02.9) took about 4 kB of it out of the viewer's, the diff's and the editor's first chunks again;
// media in the scene (T03) added about 0.7 kB to the viewer's, the editor's and the diff's rows (each row's measurement in its comment);
// the icon registry (T04) about 2.5 kB to every component's rows and 5.6 kB to core's (each row's measurement in its comment)
const rows = [
  // 70.8 kB once the shapes beyond the 17 load on demand (T02.9, 70.4 kB measured); 74.8 kB with the shape catalogue (74.3 kB measured); 63.8 kB with the kind descriptor (T01); 63.2 kB before
  // 71.5 kB with media in the scene (T03, 71.1 kB measured); 74.7 kB with the icon registry (T04, 74.3 kB measured)
  // 80.1 kB with flowchart content (T06, 79.7 kB measured: the viewer's +0.7 kB and the flowchart's parser and renderer; the media kit is in the shapes' lazy chunk)
  // 85.7 kB with the compound layout (T07, 85.3 kB measured: the flowchart's renderer +5.1 kB)
  // 86.3 kB with mindmaps (T08, 85.9 kB measured: the viewer's +0.2 kB, the theme's mindmap section and the type's names)
  // 87.5 kB with state diagrams (T09, 87.1 kB measured: the viewer's +0.5 kB and the flowchart's chunk)
  // 89.2 kB with media in every kind and the sequence and ER fixes (T10, T11, 88.8 kB measured)
  // 90 kB with rich text labels, animated connectors, an image node's source and the responsive canvas merged in (89.6 kB measured)
  // 90.6 kB (90.2 kB measured) with image and icon states drawn as the flowchart's image nodes (render/media-node.ts, shared)
  // 94.9 kB (94.5 kB measured) with the codebase audit's fixes (001 Phase 1–3: the metadata key registry, the parsers' step budget and line-indexed lexers, the elements' upgrade and inline-source handling, the History working copy, the hot paths' indexes and caches)
  // 95.3 kB (94.9 kB measured) with Stage 1's A3 and A4 (the signals' robustness and Owner, the platform split, the kind registry's fail-closed lookups)
  // 95.8 kB (95.4 kB measured) with Stage 1's A5 and A17 (the StatusBox block, the built-in themes as typed modules)
  // 96.5 kB (96.1 kB measured) with Stage 2's A7 (the kernel's owner methods, claim and contributeAll, the HistoryHost port)
  // 97.7 kB (97.3 kB measured) with Stage 2's A8 (the component shell)
  // 98.2 kB (97.8 kB measured) 4.3: the parser kit as modules of its own (frontmatter rule, kit, jison; +0.1 kB of module boundaries)
  // 98.9 kB (98.5 kB measured) 4.4: the renderers share the graph kit and the title block (one copy, its own chunks: +0.2–0.6 kB of chunk overhead for one diagram type, less code once several load)
  // 99.4 kB (99.0 kB measured) kind registries open to plugin types: KindInfo, kind modules, extras, theme sections, KindUi (A11c)
  // 101.4 kB (101.0 kB measured) the final size pass (BUG-017): re-set to measured + 0.4 kB; over the last budget: the BUG-003 phase splits (the parsers and renderers over explicit records, the compound layout in steps, the graph kit's scene part the flowchart, state and ER renderers share) and the one layout cache (BUG-010)
  // 102 kB (101.6 measured): the 001 view/diff stream (BUG-013–016, BUG-023: the kernel lists and services, the shared attribute parsers and kernel options, History on the session's one shown model) after the size pass, re-set to measured + 0.4 kB; then ComponentShell without the dialogs (the studio and the theme editor make their own, BUG-017: −0.8 to −1.1 kB in every viewer and diff row), tightened to measured + 0.4 kB
  // viewer (first flowchart) 122.9 kB (122.5 measured): the auto layout as Mermaid's (dagre from dagre-d3-es and the lodash-es functions it uses, bundled: +22–25 kB wherever a graph renderer loads), re-set to measured + 0.4 kB
  // viewer (first flowchart) 123.8 kB (123.4 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
  // viewer (first flowchart) 127 kB (126.6 measured): design 006 (the theme / style split: the look pass — hand-drawn lines and fill styles, render/look.ts, about 3 kB in every first chunk — the Sketch and Mermaid styles, the style registry and validation), re-set to measured + 0.4 kB
  // viewer (first flowchart) 127.9 kB (127.5 measured): wheel activation (the kernel's focus gate for the wheel, pinch and touch: the activation state and its listeners, the viewport's gate, the touch-action and ring CSS, the `wheel-activation` option of every product, the "Click to zoom" hint), re-set to measured + 0.4 kB
  // viewer (first flowchart) 128.8 kB (128.4 measured): readable labels in every diagram type (render/look.ts's label pass before the look, with the CSS colour names its contrast reads; the sequence badges' and tags' text by contrast and look-solid; Default Dark's Mermaid colours in the bundled theme), re-set to measured + 0.4 kB
  // viewer (first flowchart) 129.3 kB (128.9 measured): the measurement's gzip moved from node:zlib to pako (the same chunks: node:zlib compresses with whichever zlib the Node binary carries, and the official builds' Chromium zlib, which CI runs, measured 0.4 to 1.1 kB more than the system zlib these budgets were measured with), re-set to measured + 0.4 kB
  // viewer (first flowchart) 129.8 kB (129.4 measured): connector layers (core/render/stack.ts in every render: a container drawn with everything in it, a connector on the layer of its higher end), re-set to measured + 0.4 kB
  ['viewer (first flowchart)', ['src/viewer.ts', FLOW], 129.8],
  // a flowchart that draws one of the shapes beyond the 17: their geometry loads before it renders (T02.9, 74.7 kB measured)
  // 75.8 kB with media in the scene (T03, 75.4 kB measured); 79 kB with the icon registry (T04, 78.6 kB measured)
  // 89.9 kB with flowchart content (T06, 89.5 kB measured: the chunk also holds the media kit)
  // 95.5 kB with the compound layout (T07, 95.1 kB measured)
  // 96.2 kB with mindmaps (T08, 95.8 kB measured)
  // 98 kB with state diagrams (T09, 97.6 kB measured)
  // 99.6 kB with media in every kind and the sequence and ER fixes (T10, T11, 99.2 kB measured)
  // 100.7 kB with rich text labels, animated connectors, an image node's source and the responsive canvas merged in (100.3 kB measured)
  // 101.2 kB (100.8 kB measured) with image and icon states drawn as the flowchart's image nodes (render/media-node.ts, shared)
  // 105.5 kB (105.1 kB measured) with the codebase audit's fixes (001 Phase 1–3: the metadata key registry, the parsers' step budget and line-indexed lexers, the elements' upgrade and inline-source handling, the History working copy, the hot paths' indexes and caches)
  // 106.1 kB (105.7 kB measured) with Stage 1's A3 and A4 (the signals' robustness and Owner, the platform split, the kind registry's fail-closed lookups)
  // 106.6 kB (106.2 kB measured) with Stage 1's A5 and A17 (the StatusBox block, the built-in themes as typed modules)
  // 107.3 kB (106.9 kB measured) with Stage 2's A7 (the kernel's owner methods, claim and contributeAll, the HistoryHost port)
  // 108.5 kB (108.1 kB measured) with Stage 2's A8 (the component shell)
  // 109 kB (108.6 kB measured) 4.3: the parser kit as modules of its own (frontmatter rule, kit, jison; +0.1 kB of module boundaries)
  // 109.6 kB (109.2 kB measured) 4.4: the renderers share the graph kit and the title block (one copy, its own chunks: +0.2–0.6 kB of chunk overhead for one diagram type, less code once several load)
  // 110 kB (109.6 kB measured) two --mmdx tokens (halo, dot ring) in TOKENS for the toolbar CSS (A14)
  // 112.2 kB (111.8 kB measured) the final size pass (BUG-017): re-set to measured + 0.4 kB; over the last budget: the BUG-003 phase splits (the parsers and renderers over explicit records, the compound layout in steps, the graph kit's scene part the flowchart, state and ER renderers share) and the one layout cache (BUG-010)
  // 112.8 kB (112.4 measured): the 001 view/diff stream (BUG-013–016, BUG-023: the kernel lists and services, the shared attribute parsers and kernel options, History on the session's one shown model) after the size pass, re-set to measured + 0.4 kB; then ComponentShell without the dialogs (the studio and the theme editor make their own, BUG-017: −0.8 to −1.1 kB in every viewer and diff row), tightened to measured + 0.4 kB
  // viewer (flowchart, more shapes) 133.7 kB (133.3 measured): the auto layout as Mermaid's (dagre from dagre-d3-es and the lodash-es functions it uses, bundled: +22–25 kB wherever a graph renderer loads), re-set to measured + 0.4 kB
  // viewer (flowchart, more shapes) 134.8 kB (134.4 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
  // viewer (flowchart, more shapes) 138 kB (137.6 measured): design 006 (the theme / style split: the look pass — hand-drawn lines and fill styles, render/look.ts, about 3 kB in every first chunk — the Sketch and Mermaid styles, the style registry and validation), re-set to measured + 0.4 kB
  // viewer (flowchart, more shapes) 138.9 kB (138.5 measured): wheel activation (the kernel's focus gate for the wheel, pinch and touch: the activation state and its listeners, the viewport's gate, the touch-action and ring CSS, the `wheel-activation` option of every product, the "Click to zoom" hint), re-set to measured + 0.4 kB
  // viewer (flowchart, more shapes) 139.8 kB (139.4 measured): readable labels in every diagram type (render/look.ts's label pass before the look, with the CSS colour names its contrast reads; the sequence badges' and tags' text by contrast and look-solid; Default Dark's Mermaid colours in the bundled theme), re-set to measured + 0.4 kB
  // viewer (flowchart, more shapes) 140.3 kB (139.9 measured): the measurement's gzip moved from node:zlib to pako (the same chunks: node:zlib compresses with whichever zlib the Node binary carries, and the official builds' Chromium zlib, which CI runs, measured 0.4 to 1.1 kB more than the system zlib these budgets were measured with), re-set to measured + 0.4 kB
  // viewer (flowchart, more shapes) 140.9 kB (140.5 measured): connector layers (core/render/stack.ts in every render: a container drawn with everything in it, a connector on the layer of its higher end), re-set to measured + 0.4 kB
  ['viewer (flowchart, more shapes)', ['src/viewer.ts', FLOW, SHAPES], 140.9],
  // the built-in icon set, a lazy chunk of its own (T04 §4.7: at most 25 kB)
  // 20.5 kB (20.1 kB measured) the final size pass (BUG-017): tightened to measured + 0.4 kB
  ['built-in icons (lazy chunk)', [BUILTIN_ICONS], 20.5],
  // the History button is in the tool dock, which loads with the `history` control (246.5 kB while History imported the editor's chunk); 143 kB with the shape catalogue (142.4 kB measured); 138.9 kB once the shapes beyond the 17 load on demand (T02.9, 138.5 kB measured)
  // 140 kB with media in the scene (T03, 139.6 kB measured); 143.1 kB with the icon registry (T04, 142.7 kB measured)
  // 148.6 kB with flowchart content (T06, 148.2 kB measured)
  // 154.2 kB with the compound layout (T07, 153.8 kB measured)
  // 154.9 kB with mindmaps (T08, 154.5 kB measured)
  // 156.2 kB with state diagrams (T09, 155.8 kB measured)
  // 157.1 kB with rich text labels, animated connectors, an image node's source and the responsive canvas merged in (156.7 kB measured)
  // 157.7 kB (157.3 kB measured) with image and icon states drawn as the flowchart's image nodes (render/media-node.ts, shared)
  // 161.7 kB (161.3 kB measured) with the codebase audit's fixes (001 Phase 1–3: the metadata key registry, the parsers' step budget and line-indexed lexers, the elements' upgrade and inline-source handling, the History working copy, the hot paths' indexes and caches)
  // 162.6 kB (162.2 kB measured) with Stage 1's A3 and A4 (the signals' robustness and Owner, the platform split, the kind registry's fail-closed lookups)
  // 163.6 kB (163.2 kB measured) with Stage 1's A5 and A17 (the StatusBox block, the built-in themes as typed modules)
  // 164.3 kB (163.9 kB measured) with Stage 2's A7 (the kernel's owner methods, claim and contributeAll, the HistoryHost port)
  // 165.5 kB (165.1 kB measured) with Stage 2's A8 (the component shell)
  // 166 kB (165.6 kB measured) 4.3: the parser kit as modules of its own (frontmatter rule, kit, jison; +0.1 kB of module boundaries)
  // 166.6 kB (166.2 kB measured) 4.4: the renderers share the graph kit and the title block (one copy, its own chunks: +0.2–0.6 kB of chunk overhead for one diagram type, less code once several load)
  // 167.1 kB (166.7 kB measured) DiffSession split into VersionStore + DiffExporter (A13c)
  // 167.7 kB (167.3 kB measured) kernel enterStage/leaveStage + HistoryStage class (A13d)
  // 169.5 kB (169.1 kB measured) the final size pass (BUG-017): re-set to measured + 0.4 kB; over the last budget: the BUG-003 phase splits (the parsers and renderers over explicit records, the compound layout in steps, the graph kit's scene part the flowchart, state and ER renderers share) and the one layout cache (BUG-010)
  // 170.3 kB (169.9 measured): the 001 view/diff stream (BUG-013–016, BUG-023: the kernel lists and services, the shared attribute parsers and kernel options, History on the session's one shown model) after the size pass, re-set to measured + 0.4 kB; then ComponentShell without the dialogs (the studio and the theme editor make their own, BUG-017: −0.8 to −1.1 kB in every viewer and diff row), tightened to measured + 0.4 kB
  // 170 kB (169.6 measured): the Compare timeline's pair from the last two dots clicked and After / Before dragged to another row, measured + 0.4 kB
  // viewer + History opened 192 kB (191.6 measured): the auto layout as Mermaid's (dagre from dagre-d3-es and the lodash-es functions it uses, bundled: +22–25 kB wherever a graph renderer loads), re-set to measured + 0.4 kB
  // viewer + History opened 192.9 kB (192.5 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
  // viewer + History opened 193.3 kB (192.9 measured): the layout-off diff's pinned places (both versions' drawn boxes pinned, removed items where the old version drew them), re-set to measured + 0.4 kB
  // viewer + History opened 196.5 kB (196.1 measured): design 006 (the theme / style split: the look pass — hand-drawn lines and fill styles, render/look.ts, about 3 kB in every first chunk — the Sketch and Mermaid styles, the style registry and validation), re-set to measured + 0.4 kB
  // viewer + History opened 197.3 kB (196.9 measured): wheel activation (the kernel's focus gate for the wheel, pinch and touch: the activation state and its listeners, the viewport's gate, the touch-action and ring CSS, the `wheel-activation` option of every product, the "Click to zoom" hint), re-set to measured + 0.4 kB
  // viewer + History opened 198.2 kB (197.8 measured): readable labels in every diagram type (render/look.ts's label pass before the look, with the CSS colour names its contrast reads; the sequence badges' and tags' text by contrast and look-solid; Default Dark's Mermaid colours in the bundled theme), re-set to measured + 0.4 kB
  // viewer + History opened 198.8 kB (198.4 measured): the measurement's gzip moved from node:zlib to pako (the same chunks: node:zlib compresses with whichever zlib the Node binary carries, and the official builds' Chromium zlib, which CI runs, measured 0.4 to 1.1 kB more than the system zlib these budgets were measured with), re-set to measured + 0.4 kB
  // viewer + History opened 199.4 kB (199.0 measured): connector layers (core/render/stack.ts in every render: a container drawn with everything in it, a connector on the layer of its higher end), re-set to measured + 0.4 kB
  ['viewer + History opened', ['src/viewer.ts', FLOW, 'src/view/modules/tool-dock.ts', ...HISTORY, FLOW_DIFF], 199.4],
  // the editor loads diagram types on demand (T01.9): 181 kB (178.8 kB measured; 194.6 kB before), the first document's type a chunk of its own; 191.6 kB with the shape catalogue (191.2 kB measured); 187.4 kB once the shapes beyond the 17 load with the flowchart's editor code (T02.9, 187 kB measured)
  // 188.4 kB with media in the scene (T03, 188 kB measured); 191.1 kB with the icon registry (T04, 190.7 kB measured)
  // 194.5 kB with the insert dock (T05, 194.1 kB measured: the dock's buttons, shortcuts and labels, the inline editor's emoji button, the media hooks of the toolbar and Properties; the pickers and the emoji data are lazy)
  // 194.9 kB with the compound layout (T07, 194.5 kB measured: "Reset positions in this group" in the group toolbar's menu, the board menu and Properties)
  // 196.6 kB with mindmaps (T08, 196.2 kB measured: the mindmap module's keys, Page properties, previews per diagram type; its gestures and kinds are lazy)
  // 197.7 kB with state diagrams (T09, 197.3 kB measured: the type's names and strings, the rows and kind controls of Properties; its kinds are lazy)
  // 201.6 kB with media in every kind and the sequence and ER fixes (T10, T11, 201.2 kB measured)
  // 205.5 kB with rich text labels, animated connectors, an image node's source and the responsive canvas merged in (205.1 kB measured)
  // 210.8 kB (210.4 kB measured) with the codebase audit's fixes (001 Phase 1–3: the metadata key registry, the parsers' step budget and line-indexed lexers, the elements' upgrade and inline-source handling, the History working copy, the hot paths' indexes and caches)
  // 211.4 kB (211.0 kB measured) with Stage 1's A3 and A4 (the signals' robustness and Owner, the platform split, the kind registry's fail-closed lookups)
  // 211.9 kB (211.5 kB measured) with Stage 1's A5 and A17 (the StatusBox block, the built-in themes as typed modules)
  // 212.6 kB (212.2 kB measured) with Stage 2's A7 (the kernel's owner methods, claim and contributeAll, the HistoryHost port)
  // 213.8 kB (213.4 kB measured) A10g: the editor's group tree, kind loader, version source and host services as their own modules (+0.6–0.8 kB)
  // 214.3 kB (213.9 kB measured) 5.3/5.4: DocumentSync and the canvas selection split into five files (+0.1 kB of module boundaries)
  // 214.8 kB (214.4 kB measured) 5.5: the sequence module split into its parts (+0.1–0.2 kB of module boundaries)
  // 215.8 kB (215.4 kB measured) 4.4: the renderers share the graph kit and the title block (one copy, its own chunks: +0.2–0.6 kB of chunk overhead for one diagram type, less code once several load)
  // 185.6 kB (185.2 kB measured) A11d: the ER table and sequence gestures load with their diagram type (when.kind): the editor's first chunk is ~16 kB smaller; budgets tightened to keep it
  // 186.1 kB (185.7 kB measured) 5.9: the kind modules' labels and toasts in the editor's message catalog (+0.4 kB)
  // 186.6 kB (186.2 kB measured) kernel enterStage/leaveStage + HistoryStage class (A13d)
  // 186.8 kB (186.4 kB measured) the final size pass (BUG-017): the order slider's walk and the types' OrderSims load on demand (−0.6 kB), then re-set to measured + 0.4 kB (it had 0.2 kB)
  // 187.4 kB (187.0 measured): the 001 view/diff stream (BUG-013–016, BUG-023: the kernel lists and services, the shared attribute parsers and kernel options, History on the session's one shown model) after the size pass, re-set to measured + 0.4 kB
  // 190.4 kB (190.0 measured): 0.5.0's smart guides (task 005: the guide engine, session and overlay in the editor's first chunk, +2.8–3.1 kB; the flowchart's legacy layout removed, −0.2 kB in its chunk), re-set to measured + 0.4 kB
  // editor 192 kB (191.6 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
  // editor 195.8 kB (195.4 measured): design 006 (the theme / style split: the look pass — hand-drawn lines and fill styles, render/look.ts, about 3 kB in every first chunk — the Sketch and Mermaid styles, the style registry and validation), re-set to measured + 0.4 kB
  // editor 196.3 kB (195.9 measured): mindmap readability (labels on a patterned or removed fill take a colour that reads on the page and a fainter hatching, render/look.ts in the main thread's and the worker's bundles; the mindmap's +N badge kept solid with a readable count), re-set to measured + 0.4 kB
  // editor 197 kB (196.6 measured): wheel activation (the kernel's focus gate for the wheel, pinch and touch: the activation state and its listeners, the viewport's gate, the touch-action and ring CSS, the `wheel-activation` option of every product, the "Click to zoom" hint), re-set to measured + 0.4 kB
  // editor 198.2 kB (197.8 measured): readable labels in every diagram type (render/look.ts's label pass before the look, with the CSS colour names its contrast reads; the sequence badges' and tags' text by contrast and look-solid; Default Dark's Mermaid colours in the bundled theme; the theme menu's Edit theme… / Edit style… behind the editor's editThemes), re-set to measured + 0.4 kB
  // editor 198.8 kB (198.4 measured): the measurement's gzip moved from node:zlib to pako (the same chunks: node:zlib compresses with whichever zlib the Node binary carries, and the official builds' Chromium zlib, which CI runs, measured 0.4 to 1.1 kB more than the system zlib these budgets were measured with), re-set to measured + 0.4 kB
  // editor 199.3 kB (198.9 measured): connector layers (core/render/stack.ts in every render: a container drawn with everything in it, a connector on the layer of its higher end), re-set to measured + 0.4 kB
  ['editor', ['src/editor.ts'], 199.3],
  // 184.2 kB measured; 197.8 kB with the shape catalogue (197.3 kB measured); 198.2 kB once the shapes beyond the 17 load with the flowchart's editor code (T02.9, 197.8 kB measured: the same code as before, in more chunks, each compressed on its own)
  // 199.2 kB with media in the scene (T03, 198.8 kB measured); 201.9 kB with the icon registry (T04, 201.5 kB measured)
  // 206.9 kB with the insert dock (T05, 206.5 kB measured: the editor's part, and the flowchart's icon and image node ops and palette sections)
  // 219.1 kB with flowchart content (T06, 218.7 kB measured: the flowchart's renderer, its parser's growth, the media kit)
  // 225.6 kB with the compound layout (T07, 225.2 kB measured: the flowchart's renderer +5.1 kB, the editor's +0.9 kB)
  // 227.5 kB with mindmaps (T08, 227.1 kB measured: the editor's +1.5 kB)
  // 230.9 kB with rich text labels, animated connectors, an image node's source and the responsive canvas merged in (230.5 kB measured)
  // 231.9 kB (231.5 kB measured) with image and icon states drawn as the flowchart's image nodes (render/media-node.ts, shared)
  // 237.3 kB (236.9 kB measured) with the codebase audit's fixes (001 Phase 1–3: the metadata key registry, the parsers' step budget and line-indexed lexers, the elements' upgrade and inline-source handling, the History working copy, the hot paths' indexes and caches)
  // 247.9 kB (247.5 kB measured) with core untangled (A2): the flowchart's editor kind imports core/extras.ts for the extended shapes and the media kit; before, the catalogue registered them from a shared chunk this closure did not reach (rollup's chunking; the consumer bundle's row moved +0.5 kB)
  // 248.8 kB (248.4 kB measured) with Stage 1's A3 and A4 (the signals' robustness and Owner, the platform split, the kind registry's fail-closed lookups)
  // 249.3 kB (248.9 kB measured) with Stage 1's A5 and A17 (the StatusBox block, the built-in themes as typed modules)
  // 250 kB (249.6 kB measured) with Stage 2's A7 (the kernel's owner methods, claim and contributeAll, the HistoryHost port)
  // 251.2 kB (250.8 kB measured) A10g: the editor's group tree, kind loader, version source and host services as their own modules (+0.6–0.8 kB)
  // 251.6 kB (251.2 kB measured) 5.3/5.4: DocumentSync and the canvas selection split into five files (+0.1 kB of module boundaries)
  // 252.1 kB (251.7 kB measured) 5.5: the sequence module split into its parts (+0.1–0.2 kB of module boundaries)
  // 252.5 kB (252.1 kB measured) 4.3: the parser kit as modules of its own (frontmatter rule, kit, jison; +0.1 kB of module boundaries)
  // 253.2 kB (252.8 kB measured) 4.4: the renderers share the graph kit and the title block (one copy, its own chunks: +0.2–0.6 kB of chunk overhead for one diagram type, less code once several load)
  // 253.7 kB (253.3 kB measured) 4.5: the ops kinds share the ops kit (a chunk of its own: +0.1–0.4 kB for one diagram type)
  // 232.4 kB (232.0 kB measured) A11d: the ER table and sequence gestures load with their diagram type (when.kind): the editor's first chunk is ~16 kB smaller; budgets tightened to keep it
  // 232.8 kB (232.4 kB measured) 5.9: the kind modules' labels and toasts in the editor's message catalog (+0.4 kB)
  // 233.3 kB (232.9 kB measured) kernel enterStage/leaveStage + HistoryStage class (A13d)
  // 234.5 kB (234.1 kB measured) kind registries open to plugin types: KindInfo, kind modules, extras, theme sections, KindUi (A11c)
  // 238 kB (237.6 kB measured) the final size pass (BUG-017): the order slider's walk and the types' OrderSims load on demand (−0.6 to −2.2 kB), then re-set to measured + 0.4 kB; over the last budget: the BUG-003 phase splits, the BUG-008 popover host and the editor's shared helpers
  // 238.5 kB (238.1 measured): the 001 view/diff stream (BUG-013–016, BUG-023: the kernel lists and services, the shared attribute parsers and kernel options, History on the session's one shown model) after the size pass, re-set to measured + 0.4 kB
  // 241.3 kB (240.9 measured): 0.5.0's smart guides (task 005: the guide engine, session and overlay in the editor's first chunk, +2.8–3.1 kB; the flowchart's legacy layout removed, −0.2 kB in its chunk), re-set to measured + 0.4 kB
  // editor (first flowchart) 263.6 kB (263.2 measured): the auto layout as Mermaid's (dagre from dagre-d3-es and the lodash-es functions it uses, bundled: +22–25 kB wherever a graph renderer loads), re-set to measured + 0.4 kB
  // editor (first flowchart) 265.4 kB (265.0 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
  // editor (first flowchart) 269 kB (268.6 measured): design 006 (the theme / style split: the look pass — hand-drawn lines and fill styles, render/look.ts, about 3 kB in every first chunk — the Sketch and Mermaid styles, the style registry and validation), re-set to measured + 0.4 kB
  // editor (first flowchart) 269.4 kB (269.0 measured): mindmap readability (labels on a patterned or removed fill take a colour that reads on the page and a fainter hatching, render/look.ts in the main thread's and the worker's bundles; the mindmap's +N badge kept solid with a readable count), re-set to measured + 0.4 kB
  // editor (first flowchart) 270.1 kB (269.7 measured): wheel activation (the kernel's focus gate for the wheel, pinch and touch: the activation state and its listeners, the viewport's gate, the touch-action and ring CSS, the `wheel-activation` option of every product, the "Click to zoom" hint), re-set to measured + 0.4 kB
  // editor (first flowchart) 271.3 kB (270.9 measured): readable labels in every diagram type (render/look.ts's label pass before the look, with the CSS colour names its contrast reads; the sequence badges' and tags' text by contrast and look-solid; Default Dark's Mermaid colours in the bundled theme; the theme menu's Edit theme… / Edit style… behind the editor's editThemes), re-set to measured + 0.4 kB
  // editor (first flowchart) 272.1 kB (271.7 measured): the measurement's gzip moved from node:zlib to pako (the same chunks: node:zlib compresses with whichever zlib the Node binary carries, and the official builds' Chromium zlib, which CI runs, measured 0.4 to 1.1 kB more than the system zlib these budgets were measured with), re-set to measured + 0.4 kB
  // editor (first flowchart) 272.7 kB (272.3 measured): connector layers (core/render/stack.ts in every render: a container drawn with everything in it, a connector on the layer of its higher end), re-set to measured + 0.4 kB
  ['editor (first flowchart)', ['src/editor.ts', 'src/editor/kinds/flowchart/index.ts'], 272.7],
  // the first mindmap (T08, 70.8 kB measured): the viewer and the mindmap's kind chunk (parser, tidy tree layout, renderer)
  // 72 kB with state diagrams (T09, 71.6 kB measured: the viewer's +0.5 kB)
  // 75.1 kB with media in every kind and the sequence and ER fixes (T10, T11, 74.7 kB measured)
  // 75.9 kB with rich text labels, animated connectors, an image node's source and the responsive canvas merged in (75.5 kB measured)
  // 78.3 kB (77.9 kB measured) with images in mindmaps and sequence diagrams as the flowchart's image node (render/media-node.ts in their chunks)
  // 81.7 kB (81.3 kB measured) with the codebase audit's fixes (001 Phase 1–3: the metadata key registry, the parsers' step budget and line-indexed lexers, the elements' upgrade and inline-source handling, the History working copy, the hot paths' indexes and caches)
  // 82.3 kB (81.9 kB measured) with Stage 1's A5 and A17 (the StatusBox block, the built-in themes as typed modules)
  // 83 kB (82.6 kB measured) with Stage 2's A7 (the kernel's owner methods, claim and contributeAll, the HistoryHost port)
  // 84.2 kB (83.8 kB measured) with Stage 2's A8 (the component shell)
  // 85.1 kB (84.7 kB measured) 4.4: the renderers share the graph kit and the title block (one copy, its own chunks: +0.2–0.6 kB of chunk overhead for one diagram type, less code once several load)
  // 85.5 kB (85.1 kB measured) two --mmdx tokens (halo, dot ring) in TOKENS for the toolbar CSS (A14)
  // 85.9 kB (85.5 kB measured) the final size pass (BUG-017): re-set to measured + 0.4 kB, the headroom of every row (it had none)
  // 86.4 kB (86.0 measured): the 001 view/diff stream (BUG-013–016, BUG-023: the kernel lists and services, the shared attribute parsers and kernel options, History on the session's one shown model) after the size pass, re-set to measured + 0.4 kB; then ComponentShell without the dialogs (the studio and the theme editor make their own, BUG-017: −0.8 to −1.1 kB in every viewer and diff row), tightened to measured + 0.4 kB
  // viewer (first mindmap) 86.2 kB (85.8 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
  // viewer (first mindmap) 89.6 kB (89.2 measured): design 006 (the theme / style split: the look pass — hand-drawn lines and fill styles, render/look.ts, about 3 kB in every first chunk — the Sketch and Mermaid styles, the style registry and validation), re-set to measured + 0.4 kB
  // viewer (first mindmap) 90.6 kB (90.2 measured): wheel activation (the kernel's focus gate for the wheel, pinch and touch: the activation state and its listeners, the viewport's gate, the touch-action and ring CSS, the `wheel-activation` option of every product, the "Click to zoom" hint), re-set to measured + 0.4 kB
  // viewer (first mindmap) 91.6 kB (91.2 measured): readable labels in every diagram type (render/look.ts's label pass before the look, with the CSS colour names its contrast reads; the sequence badges' and tags' text by contrast and look-solid; Default Dark's Mermaid colours in the bundled theme), re-set to measured + 0.4 kB
  // viewer (first mindmap) 91.9 kB (91.5 measured): the measurement's gzip moved from node:zlib to pako (the same chunks: node:zlib compresses with whichever zlib the Node binary carries, and the official builds' Chromium zlib, which CI runs, measured 0.4 to 1.1 kB more than the system zlib these budgets were measured with), re-set to measured + 0.4 kB
  // viewer (first mindmap) 92.4 kB (92.0 measured): connector layers (core/render/stack.ts in every render: a container drawn with everything in it, a connector on the layer of its higher end), re-set to measured + 0.4 kB
  ['viewer (first mindmap)', ['src/viewer.ts', kindChunk('mindmap')], 92.4],
  // the first mindmap in the editor (T08, 225.7 kB measured): its kinds and the mindmap module's gestures
  // 227.9 kB with state diagrams (T09, 227.5 kB measured)
  // 232.7 kB with media in every kind and the sequence and ER fixes (T10, T11, 232.3 kB measured)
  // 236.4 kB with rich text labels, animated connectors, an image node's source and the responsive canvas merged in (236 kB measured)
  // 236.9 kB (236.5 kB measured) with image and icon states drawn as the flowchart's image nodes (render/media-node.ts, shared)
  // 238.8 kB (238.4 kB measured) with images in mindmaps and sequence diagrams as the flowchart's image node (render/media-node.ts in their chunks)
  // 243.8 kB (243.4 kB measured) with the codebase audit's fixes (001 Phase 1–3: the metadata key registry, the parsers' step budget and line-indexed lexers, the elements' upgrade and inline-source handling, the History working copy, the hot paths' indexes and caches)
  // 244.7 kB (244.3 kB measured) with Stage 1's A3 and A4 (the signals' robustness and Owner, the platform split, the kind registry's fail-closed lookups)
  // 245.2 kB (244.8 kB measured) with Stage 1's A5 and A17 (the StatusBox block, the built-in themes as typed modules)
  // 245.9 kB (245.5 kB measured) with Stage 2's A7 (the kernel's owner methods, claim and contributeAll, the HistoryHost port)
  // 247.1 kB (246.7 kB measured) A10g: the editor's group tree, kind loader, version source and host services as their own modules (+0.6–0.8 kB)
  // 247.5 kB (247.1 kB measured) 5.3/5.4: DocumentSync and the canvas selection split into five files (+0.1 kB of module boundaries)
  // 248.1 kB (247.7 kB measured) 5.5: the sequence module split into its parts (+0.1–0.2 kB of module boundaries)
  // 248.9 kB (248.5 kB measured) 4.4: the renderers share the graph kit and the title block (one copy, its own chunks: +0.2–0.6 kB of chunk overhead for one diagram type, less code once several load)
  // 249.8 kB (249.4 kB measured) 4.5: the ops kinds share the ops kit (a chunk of its own: +0.1–0.4 kB for one diagram type)
  // 220.8 kB (220.4 kB measured) A11d: the ER table and sequence gestures load with their diagram type (when.kind): the editor's first chunk is ~16 kB smaller; budgets tightened to keep it
  // 221.2 kB (220.8 kB measured) 5.9: the kind modules' labels and toasts in the editor's message catalog (+0.4 kB)
  // 221.7 kB (221.3 kB measured) kernel enterStage/leaveStage + HistoryStage class (A13d)
  // 223.8 kB (223.4 kB measured) the final size pass (BUG-017): the order slider's walk and the types' OrderSims load on demand (−0.6 to −2.2 kB), then re-set to measured + 0.4 kB; over the last budget: the BUG-003 phase splits, the BUG-008 popover host and the editor's shared helpers
  // 224.3 kB (223.9 measured): the 001 view/diff stream (BUG-013–016, BUG-023: the kernel lists and services, the shared attribute parsers and kernel options, History on the session's one shown model) after the size pass, re-set to measured + 0.4 kB
  // 227.4 kB (227.0 measured): 0.5.0's smart guides (task 005: the guide engine, session and overlay in the editor's first chunk, +2.8–3.1 kB; the flowchart's legacy layout removed, −0.2 kB in its chunk), re-set to measured + 0.4 kB
  // editor (first mindmap) 229.2 kB (228.8 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
  // editor (first mindmap) 233 kB (232.6 measured): design 006 (the theme / style split: the look pass — hand-drawn lines and fill styles, render/look.ts, about 3 kB in every first chunk — the Sketch and Mermaid styles, the style registry and validation), re-set to measured + 0.4 kB
  // editor (first mindmap) 233.5 kB (233.1 measured): mindmap readability (labels on a patterned or removed fill take a colour that reads on the page and a fainter hatching, render/look.ts in the main thread's and the worker's bundles; the mindmap's +N badge kept solid with a readable count), re-set to measured + 0.4 kB
  // editor (first mindmap) 234.2 kB (233.8 measured): wheel activation (the kernel's focus gate for the wheel, pinch and touch: the activation state and its listeners, the viewport's gate, the touch-action and ring CSS, the `wheel-activation` option of every product, the "Click to zoom" hint), re-set to measured + 0.4 kB
  // editor (first mindmap) 235.4 kB (235.0 measured): readable labels in every diagram type (render/look.ts's label pass before the look, with the CSS colour names its contrast reads; the sequence badges' and tags' text by contrast and look-solid; Default Dark's Mermaid colours in the bundled theme; the theme menu's Edit theme… / Edit style… behind the editor's editThemes), re-set to measured + 0.4 kB
  // editor (first mindmap) 236.1 kB (235.7 measured): the measurement's gzip moved from node:zlib to pako (the same chunks: node:zlib compresses with whichever zlib the Node binary carries, and the official builds' Chromium zlib, which CI runs, measured 0.4 to 1.1 kB more than the system zlib these budgets were measured with), re-set to measured + 0.4 kB
  // editor (first mindmap) 236.6 kB (236.2 measured): connector layers (core/render/stack.ts in every render: a container drawn with everything in it, a connector on the layer of its higher end), re-set to measured + 0.4 kB
  ['editor (first mindmap)', ['src/editor.ts', 'src/editor/kinds/mindmap/index.ts', 'src/editor/modules/mindmap/gestures.ts'], 236.6],
  // the first state diagram (T09, 85.6 kB measured): the viewer and the state's kind chunk (parser, compound layout, renderer, shapes)
  // 89.1 kB with media in every kind and the sequence and ER fixes (T10, T11, 88.7 kB measured)
  // 89.9 kB with rich text labels, animated connectors, an image node's source and the responsive canvas merged in (89.5 kB measured)
  // 92.2 kB (91.8 kB measured) with image and icon states drawn as the flowchart's image nodes (render/media-node.ts, shared)
  // 96.9 kB (96.5 kB measured) with the codebase audit's fixes (001 Phase 1–3: the metadata key registry, the parsers' step budget and line-indexed lexers, the elements' upgrade and inline-source handling, the History working copy, the hot paths' indexes and caches)
  // 97.4 kB (97.0 kB measured) with Stage 1's A5 and A17 (the StatusBox block, the built-in themes as typed modules)
  // 98.1 kB (97.7 kB measured) with Stage 2's A7 (the kernel's owner methods, claim and contributeAll, the HistoryHost port)
  // 99.3 kB (98.9 kB measured) with Stage 2's A8 (the component shell)
  // 99.8 kB (99.4 kB measured) 4.3: the parser kit as modules of its own (frontmatter rule, kit, jison; +0.1 kB of module boundaries)
  // 100.5 kB (100.1 kB measured) 4.4: the renderers share the graph kit and the title block (one copy, its own chunks: +0.2–0.6 kB of chunk overhead for one diagram type, less code once several load)
  // 101 kB (100.6 kB measured) A11d: the ER table and sequence gestures load with their diagram type (when.kind): the editor's first chunk is ~16 kB smaller; budgets tightened to keep it
  // 101.5 kB (101.1 kB measured) kind registries open to plugin types: KindInfo, kind modules, extras, theme sections, KindUi (A11c)
  // 102.9 kB (102.5 kB measured) the final size pass (BUG-017): re-set to measured + 0.4 kB; over the last budget: the BUG-003 phase splits (the parsers and renderers over explicit records, the compound layout in steps, the graph kit's scene part the flowchart, state and ER renderers share) and the one layout cache (BUG-010)
  // 103.4 kB (103.0 measured): the 001 view/diff stream (BUG-013–016, BUG-023: the kernel lists and services, the shared attribute parsers and kernel options, History on the session's one shown model) after the size pass, re-set to measured + 0.4 kB; then ComponentShell without the dialogs (the studio and the theme editor make their own, BUG-017: −0.8 to −1.1 kB in every viewer and diff row), tightened to measured + 0.4 kB
  // viewer (first state) 124.5 kB (124.1 measured): the auto layout as Mermaid's (dagre from dagre-d3-es and the lodash-es functions it uses, bundled: +22–25 kB wherever a graph renderer loads), re-set to measured + 0.4 kB
  // viewer (first state) 125.3 kB (124.9 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
  // viewer (first state) 128.7 kB (128.3 measured): design 006 (the theme / style split: the look pass — hand-drawn lines and fill styles, render/look.ts, about 3 kB in every first chunk — the Sketch and Mermaid styles, the style registry and validation), re-set to measured + 0.4 kB
  // viewer (first state) 129.5 kB (129.1 measured): wheel activation (the kernel's focus gate for the wheel, pinch and touch: the activation state and its listeners, the viewport's gate, the touch-action and ring CSS, the `wheel-activation` option of every product, the "Click to zoom" hint), re-set to measured + 0.4 kB
  // viewer (first state) 130.5 kB (130.1 measured): readable labels in every diagram type (render/look.ts's label pass before the look, with the CSS colour names its contrast reads; the sequence badges' and tags' text by contrast and look-solid; Default Dark's Mermaid colours in the bundled theme), re-set to measured + 0.4 kB
  // viewer (first state) 131 kB (130.6 measured): the measurement's gzip moved from node:zlib to pako (the same chunks: node:zlib compresses with whichever zlib the Node binary carries, and the official builds' Chromium zlib, which CI runs, measured 0.4 to 1.1 kB more than the system zlib these budgets were measured with), re-set to measured + 0.4 kB
  // viewer (first state) 131.6 kB (131.2 measured): connector layers (core/render/stack.ts in every render: a container drawn with everything in it, a connector on the layer of its higher end), re-set to measured + 0.4 kB
  ['viewer (first state)', ['src/viewer.ts', kindChunk('state')], 131.6],
  // the first state diagram in the editor (T09, 238.2 kB measured): its view, ops and edit kinds
  // 245.2 kB with media in every kind and the sequence and ER fixes (T10, T11, 244.8 kB measured)
  // 248.9 kB with rich text labels, animated connectors, an image node's source and the responsive canvas merged in (248.5 kB measured)
  // 251.1 kB (250.7 kB measured) with image and icon states drawn as the flowchart's image nodes (render/media-node.ts, shared)
  // 257 kB (256.6 kB measured) with the codebase audit's fixes (001 Phase 1–3: the metadata key registry, the parsers' step budget and line-indexed lexers, the elements' upgrade and inline-source handling, the History working copy, the hot paths' indexes and caches)
  // 257.8 kB (257.4 kB measured) with Stage 1's A3 and A4 (the signals' robustness and Owner, the platform split, the kind registry's fail-closed lookups)
  // 258.4 kB (258.0 kB measured) with Stage 1's A5 and A17 (the StatusBox block, the built-in themes as typed modules)
  // 259.1 kB (258.7 kB measured) with Stage 2's A7 (the kernel's owner methods, claim and contributeAll, the HistoryHost port)
  // 260.3 kB (259.9 kB measured) A10g: the editor's group tree, kind loader, version source and host services as their own modules (+0.6–0.8 kB)
  // 260.7 kB (260.3 kB measured) 5.3/5.4: DocumentSync and the canvas selection split into five files (+0.1 kB of module boundaries)
  // 261.2 kB (260.8 kB measured) 5.5: the sequence module split into its parts (+0.1–0.2 kB of module boundaries)
  // 261.8 kB (261.4 kB measured) 4.4: the renderers share the graph kit and the title block (one copy, its own chunks: +0.2–0.6 kB of chunk overhead for one diagram type, less code once several load)
  // 262.3 kB (261.9 kB measured) 4.5: the ops kinds share the ops kit (a chunk of its own: +0.1–0.4 kB for one diagram type)
  // 235.4 kB (235.0 kB measured) A11d: the ER table and sequence gestures load with their diagram type (when.kind): the editor's first chunk is ~16 kB smaller; budgets tightened to keep it
  // 235.9 kB (235.5 kB measured) 5.9: the kind modules' labels and toasts in the editor's message catalog (+0.4 kB)
  // 236.4 kB (236.0 kB measured) kernel enterStage/leaveStage + HistoryStage class (A13d)
  // 239.4 kB (239.0 kB measured) the final size pass (BUG-017): the order slider's walk and the types' OrderSims load on demand (−0.6 to −2.2 kB), then re-set to measured + 0.4 kB; over the last budget: the BUG-003 phase splits, the BUG-008 popover host and the editor's shared helpers
  // 239.9 kB (239.5 measured): the 001 view/diff stream (BUG-013–016, BUG-023: the kernel lists and services, the shared attribute parsers and kernel options, History on the session's one shown model) after the size pass, re-set to measured + 0.4 kB
  // 242.9 kB (242.5 measured): 0.5.0's smart guides (task 005: the guide engine, session and overlay in the editor's first chunk, +2.8–3.1 kB; the flowchart's legacy layout removed, −0.2 kB in its chunk), re-set to measured + 0.4 kB
  // editor (first state) 265.1 kB (264.7 measured): the auto layout as Mermaid's (dagre from dagre-d3-es and the lodash-es functions it uses, bundled: +22–25 kB wherever a graph renderer loads), re-set to measured + 0.4 kB
  // editor (first state) 266.9 kB (266.5 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
  // editor (first state) 270.7 kB (270.3 measured): design 006 (the theme / style split: the look pass — hand-drawn lines and fill styles, render/look.ts, about 3 kB in every first chunk — the Sketch and Mermaid styles, the style registry and validation), re-set to measured + 0.4 kB
  // editor (first state) 271.7 kB (271.3 measured): wheel activation (the kernel's focus gate for the wheel, pinch and touch: the activation state and its listeners, the viewport's gate, the touch-action and ring CSS, the `wheel-activation` option of every product, the "Click to zoom" hint), re-set to measured + 0.4 kB
  // editor (first state) 272.9 kB (272.5 measured): readable labels in every diagram type (render/look.ts's label pass before the look, with the CSS colour names its contrast reads; the sequence badges' and tags' text by contrast and look-solid; Default Dark's Mermaid colours in the bundled theme; the theme menu's Edit theme… / Edit style… behind the editor's editThemes), re-set to measured + 0.4 kB
  // editor (first state) 273.8 kB (273.4 measured): the measurement's gzip moved from node:zlib to pako (the same chunks: node:zlib compresses with whichever zlib the Node binary carries, and the official builds' Chromium zlib, which CI runs, measured 0.4 to 1.1 kB more than the system zlib these budgets were measured with), re-set to measured + 0.4 kB
  // editor (first state) 274.4 kB (274.0 measured): connector layers (core/render/stack.ts in every render: a container drawn with everything in it, a connector on the layer of its higher end), re-set to measured + 0.4 kB
  ['editor (first state)', ['src/editor.ts', 'src/editor/kinds/state/index.ts'], 274.4],
  // the English emoji data (T05 §4.5: at most 30 kB), a lazy chunk of its own
  // 29.4 kB (29.0 kB measured) the final size pass (BUG-017): tightened to measured + 0.4 kB
  ['emoji data, English (lazy chunk)', ['src/emoji/en.ts'], 29.4],
  // 240.2 kB with the shape catalogue (239.7 kB measured); 236.2 kB once the shapes beyond the 17 load on demand (T02.9, 235.8 kB measured)
  // 237.5 kB with media in the scene (T03, 237.1 kB measured); 240.2 kB with the icon registry (T04, 239.8 kB measured)
  // 243.6 kB with the insert dock (T05, 243.2 kB measured)
  // 244 kB with the compound layout (T07, 243.6 kB measured)
  // 245.8 kB with mindmaps (T08, 245.4 kB measured)
  // 247 kB with state diagrams (T09, 246.6 kB measured)
  // 250.8 kB with media in every kind and the sequence and ER fixes (T10, T11, 250.4 kB measured)
  // 254.6 kB with rich text labels, animated connectors, an image node's source and the responsive canvas merged in (254.2 kB measured)
  // 259.3 kB (258.9 kB measured) with the codebase audit's fixes (001 Phase 1–3: the metadata key registry, the parsers' step budget and line-indexed lexers, the elements' upgrade and inline-source handling, the History working copy, the hot paths' indexes and caches)
  // 259.8 kB (259.4 kB measured) with Stage 1's A3 and A4 (the signals' robustness and Owner, the platform split, the kind registry's fail-closed lookups)
  // 260.8 kB (260.4 kB measured) with Stage 1's A5 and A17 (the StatusBox block, the built-in themes as typed modules)
  // 261.2 kB (260.8 kB measured) with Stage 2's A6 (the module host's replaces, default providers and sheets given back)
  // 261.8 kB (261.4 kB measured) with Stage 2's A9 (the elements' schema and kernel options)
  // 262.7 kB (262.3 kB measured) A10g: the editor's group tree, kind loader, version source and host services as their own modules (+0.6–0.8 kB)
  // 263.1 kB (262.7 kB measured) 5.3/5.4: DocumentSync and the canvas selection split into five files (+0.1 kB of module boundaries)
  // 263.7 kB (263.3 kB measured) 5.5: the sequence module split into its parts (+0.1–0.2 kB of module boundaries)
  // 264.7 kB (264.3 kB measured) 4.4: the renderers share the graph kit and the title block (one copy, its own chunks: +0.2–0.6 kB of chunk overhead for one diagram type, less code once several load)
  // 234.8 kB (234.4 kB measured) A11d: the ER table and sequence gestures load with their diagram type (when.kind): the editor's first chunk is ~16 kB smaller; budgets tightened to keep it
  // 235.2 kB (234.8 kB measured) 5.9: the kind modules' labels and toasts in the editor's message catalog (+0.4 kB)
  // 235.9 kB (235.5 kB measured) DiffSession split into VersionStore + DiffExporter (A13c)
  // 236.5 kB (236.1 kB measured) kernel enterStage/leaveStage + HistoryStage class (A13d)
  // 235.4 kB (235.0 kB measured) the final size pass (BUG-017): tightened to measured + 0.4 kB (the order slider's walk and the types' OrderSims load on demand)
  // 236.2 kB (235.8 measured): the 001 view/diff stream (BUG-013–016, BUG-023: the kernel lists and services, the shared attribute parsers and kernel options, History on the session's one shown model) after the size pass, re-set to measured + 0.4 kB
  // 237.1 kB (236.7 measured): the Compare timeline's pair from the last two dots clicked and After / Before dragged to another row, measured + 0.4 kB
  // 240.0 kB (239.6 measured): 0.5.0's smart guides (task 005: the guide engine, session and overlay in the editor's first chunk, +2.8–3.1 kB; the flowchart's legacy layout removed, −0.2 kB in its chunk), re-set to measured + 0.4 kB
  // editor + History opened 241.5 kB (241.1 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
  // editor + History opened 242 kB (241.6 measured): the layout-off diff's pinned places (both versions' drawn boxes pinned, removed items where the old version drew them), re-set to measured + 0.4 kB
  // editor + History opened 245.8 kB (245.4 measured): design 006 (the theme / style split: the look pass — hand-drawn lines and fill styles, render/look.ts, about 3 kB in every first chunk — the Sketch and Mermaid styles, the style registry and validation), re-set to measured + 0.4 kB
  // editor + History opened 246.2 kB (245.8 measured): mindmap readability (labels on a patterned or removed fill take a colour that reads on the page and a fainter hatching, render/look.ts in the main thread's and the worker's bundles; the mindmap's +N badge kept solid with a readable count), re-set to measured + 0.4 kB
  // editor + History opened 246.9 kB (246.5 measured): wheel activation (the kernel's focus gate for the wheel, pinch and touch: the activation state and its listeners, the viewport's gate, the touch-action and ring CSS, the `wheel-activation` option of every product, the "Click to zoom" hint), re-set to measured + 0.4 kB
  // editor + History opened 248.1 kB (247.7 measured): readable labels in every diagram type (render/look.ts's label pass before the look, with the CSS colour names its contrast reads; the sequence badges' and tags' text by contrast and look-solid; Default Dark's Mermaid colours in the bundled theme; the theme menu's Edit theme… / Edit style… behind the editor's editThemes), re-set to measured + 0.4 kB
  // editor + History opened 248.9 kB (248.5 measured): the measurement's gzip moved from node:zlib to pako (the same chunks: node:zlib compresses with whichever zlib the Node binary carries, and the official builds' Chromium zlib, which CI runs, measured 0.4 to 1.1 kB more than the system zlib these budgets were measured with), re-set to measured + 0.4 kB
  // editor + History opened 249.4 kB (249.0 measured): connector layers (core/render/stack.ts in every render: a container drawn with everything in it, a connector on the layer of its higher end), re-set to measured + 0.4 kB
  ['editor + History opened', ['src/editor.ts', ...HISTORY], 249.4],
  // 125.2 kB while the entry re-exported the all-kinds diff
  // 92.5 kB once the per-type diffs left the entry for the diff kinds (90.9 kB measured); 94.6 kB before; 91.5 kB with the shapes on demand (T02.9, 91.1 kB measured)
  // 92.5 kB with media in the scene (T03, 92.1 kB measured); 95.1 kB with the icon registry (T04, 94.7 kB measured)
  // 95.8 kB with flowchart content (T06, 95.4 kB measured)
  // 96.4 kB with mindmaps (T08, 96 kB measured)
  // 97 kB with state diagrams (T09, 96.6 kB measured)
  // 97.4 kB with the URL field's base input style (97 kB measured)
  // 99.9 kB (99.5 kB measured) with the codebase audit's fixes (001 Phase 1–3: the metadata key registry, the parsers' step budget and line-indexed lexers, the elements' upgrade and inline-source handling, the History working copy, the hot paths' indexes and caches)
  // 100.4 kB (100.0 kB measured) with Stage 1's A3 and A4 (the signals' robustness and Owner, the platform split, the kind registry's fail-closed lookups)
  // 101 kB (100.6 kB measured) kind registries open to plugin types: KindInfo, kind modules, extras, theme sections, KindUi (A11c)
  // 101.1 kB (100.7 kB measured) the final size pass (BUG-017): re-set to measured + 0.4 kB, the headroom of every row (it had 0.3 kB)
  // 102.2 kB (101.8 measured): the 001 view/diff stream (BUG-013–016, BUG-023: the kernel lists and services, the shared attribute parsers and kernel options, History on the session's one shown model) after the size pass, re-set to measured + 0.4 kB; then ComponentShell without the dialogs (the studio and the theme editor make their own, BUG-017: −0.8 to −1.1 kB in every viewer and diff row), tightened to measured + 0.4 kB
  // diff 101.8 kB (101.4 measured): the layout-off diff's pinned places (both versions' drawn boxes pinned, removed items where the old version drew them), re-set to measured + 0.4 kB
  // diff 105.3 kB (104.9 measured): design 006 (the theme / style split: the look pass — hand-drawn lines and fill styles, render/look.ts, about 3 kB in every first chunk — the Sketch and Mermaid styles, the style registry and validation), re-set to measured + 0.4 kB
  // diff 106.2 kB (105.8 measured): wheel activation (the kernel's focus gate for the wheel, pinch and touch: the activation state and its listeners, the viewport's gate, the touch-action and ring CSS, the `wheel-activation` option of every product, the "Click to zoom" hint), re-set to measured + 0.4 kB
  // diff 107.2 kB (106.8 measured): readable labels in every diagram type (render/look.ts's label pass before the look, with the CSS colour names its contrast reads; the sequence badges' and tags' text by contrast and look-solid; Default Dark's Mermaid colours in the bundled theme), re-set to measured + 0.4 kB
  // diff 107.5 kB (107.1 measured): the measurement's gzip moved from node:zlib to pako (the same chunks: node:zlib compresses with whichever zlib the Node binary carries, and the official builds' Chromium zlib, which CI runs, measured 0.4 to 1.1 kB more than the system zlib these budgets were measured with), re-set to measured + 0.4 kB
  // diff 108 kB (107.6 measured): connector layers (core/render/stack.ts in every render: a container drawn with everything in it, a connector on the layer of its higher end), re-set to measured + 0.4 kB
  ['diff', ['src/diff.ts'], 108],
  // a flowchart pair with the default panels (the change list) and the flowchart's diff kind; 128 kB with the shape catalogue (127.6 kB measured); 124 kB once the shapes beyond the 17 load on demand (T02.9, 123.6 kB measured)
  // 125 kB with media in the scene (T03, 124.6 kB measured); 127.7 kB with the icon registry (T04, 127.3 kB measured)
  // 133.1 kB with flowchart content (T06, 132.7 kB measured: the flowchart's parser and renderer)
  // 138.7 kB with the compound layout (T07, 138.3 kB measured: the flowchart's renderer +5.1 kB)
  // 139.4 kB with mindmaps (T08, 139 kB measured)
  // 140.6 kB with state diagrams (T09, 140.2 kB measured)
  // 141.1 kB with rich text labels, animated connectors, an image node's source and the responsive canvas merged in (140.7 kB measured)
  // 141.7 kB (141.3 kB measured) with image and icon states drawn as the flowchart's image nodes (render/media-node.ts, shared)
  // 145.6 kB (145.2 kB measured) with the codebase audit's fixes (001 Phase 1–3: the metadata key registry, the parsers' step budget and line-indexed lexers, the elements' upgrade and inline-source handling, the History working copy, the hot paths' indexes and caches)
  // 146.1 kB (145.7 kB measured) with Stage 1's A3 and A4 (the signals' robustness and Owner, the platform split, the kind registry's fail-closed lookups)
  // 147.1 kB (146.7 kB measured) with Stage 1's A5 and A17 (the StatusBox block, the built-in themes as typed modules)
  // 147.7 kB (147.3 kB measured) with Stage 2's A7 (the kernel's owner methods, claim and contributeAll, the HistoryHost port)
  // 149 kB (148.6 kB measured) with Stage 2's A8 (the component shell)
  // 150 kB (149.6 kB measured) 4.4: the renderers share the graph kit and the title block (one copy, its own chunks: +0.2–0.6 kB of chunk overhead for one diagram type, less code once several load)
  // 150.7 kB (150.3 kB measured) DiffSession split into VersionStore + DiffExporter (A13c)
  // 151.2 kB (150.8 kB measured) kind registries open to plugin types: KindInfo, kind modules, extras, theme sections, KindUi (A11c)
  // 153.1 kB (152.7 kB measured) the final size pass (BUG-017): re-set to measured + 0.4 kB; over the last budget: the BUG-003 phase splits (the parsers and renderers over explicit records, the compound layout in steps, the graph kit's scene part the flowchart, state and ER renderers share) and the one layout cache (BUG-010)
  // 154.2 kB (153.8 measured): the 001 view/diff stream (BUG-013–016, BUG-023: the kernel lists and services, the shared attribute parsers and kernel options, History on the session's one shown model) after the size pass, re-set to measured + 0.4 kB; then ComponentShell without the dialogs (the studio and the theme editor make their own, BUG-017: −0.8 to −1.1 kB in every viewer and diff row), tightened to measured + 0.4 kB
  // 153.9 kB (153.5 measured): the Compare timeline's pair from the last two dots clicked and After / Before dragged to another row, measured + 0.4 kB
  // diff (first flowchart) 175.9 kB (175.5 measured): the auto layout as Mermaid's (dagre from dagre-d3-es and the lodash-es functions it uses, bundled: +22–25 kB wherever a graph renderer loads), re-set to measured + 0.4 kB
  // diff (first flowchart) 176.7 kB (176.3 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
  // diff (first flowchart) 177.2 kB (176.8 measured): the layout-off diff's pinned places (both versions' drawn boxes pinned, removed items where the old version drew them), re-set to measured + 0.4 kB
  // diff (first flowchart) 180.4 kB (180.0 measured): design 006 (the theme / style split: the look pass — hand-drawn lines and fill styles, render/look.ts, about 3 kB in every first chunk — the Sketch and Mermaid styles, the style registry and validation), re-set to measured + 0.4 kB
  // diff (first flowchart) 181.1 kB (180.7 measured): wheel activation (the kernel's focus gate for the wheel, pinch and touch: the activation state and its listeners, the viewport's gate, the touch-action and ring CSS, the `wheel-activation` option of every product, the "Click to zoom" hint), re-set to measured + 0.4 kB
  // diff (first flowchart) 182 kB (181.6 measured): readable labels in every diagram type (render/look.ts's label pass before the look, with the CSS colour names its contrast reads; the sequence badges' and tags' text by contrast and look-solid; Default Dark's Mermaid colours in the bundled theme), re-set to measured + 0.4 kB
  // diff (first flowchart) 182.7 kB (182.3 measured): the measurement's gzip moved from node:zlib to pako (the same chunks: node:zlib compresses with whichever zlib the Node binary carries, and the official builds' Chromium zlib, which CI runs, measured 0.4 to 1.1 kB more than the system zlib these budgets were measured with), re-set to measured + 0.4 kB
  // diff (first flowchart) 183.2 kB (182.8 measured): connector layers (core/render/stack.ts in every render: a container drawn with everything in it, a connector on the layer of its higher end), re-set to measured + 0.4 kB
  ['diff (first flowchart)', ['src/diff.ts', FLOW, FLOW_DIFF, 'src/diff/modules/panels.ts'], 183.2],
  // 65.8 kB with the kind descriptor: the same code in more, smaller chunks (one per kind and layer), each compressed on its own (54.6 kB as one esbuild stream); 63 kB before; 76.8 kB with the shape catalogue (76.4 kB measured); 77 kB with the shapes beyond the 17 in chunks of their own (T02.9, 76.6 kB measured: the name table and the geometry apart)
  // 78.5 kB with media in the scene (T03, 78.1 kB measured: the image policy check, `safeImageUrl` / `checkImageUrl`, is exported)
  // 84.1 kB with the icon registry (T04, 83.7 kB measured: the registry, `createIconRegistry` with its decoder for synchronous lookups on the server, `iconNamesOf`)
  // 93.9 kB with flowchart content (T06, 93.5 kB measured: the flowchart's parser and renderer and the media kit, which core's kinds register statically)
  // 99.5 kB with the compound layout (T07, 99.1 kB measured: the compound layout, the router, the renderer's part, "Reset positions in this group")
  // 110.4 kB with mindmaps (T08, 110 kB measured: every kind is in core, the mindmap's parser, layout, renderer, ops and diff)
  // 130.1 kB with state diagrams (T09, 129.7 kB measured: every kind is in core, the state's parser, renderer, shapes, ops and diff)
  // 144.5 kB with icons and images in sequence and ER (T10.2, T10.3, 144.1 kB measured); the editor rows above +1.1 kB the same way
  // 142.8 kB with media in every kind and the sequence and ER fixes (T10, T11, 142.4 kB measured)
  // 144.9 kB with rich text labels, animated connectors, an image node's source and the responsive canvas merged in (144.5 kB measured)
  // 145.7 kB (145.3 kB measured) with image and icon states drawn as the flowchart's image nodes (render/media-node.ts, shared)
  // 146.4 kB (146 kB measured) with images in mindmaps and sequence diagrams as the flowchart's image node (render/media-node.ts in their chunks)
  // 150.6 kB (150.2 kB measured) with the codebase audit's fixes (001 Phase 1–3: the metadata key registry, the parsers' step budget and line-indexed lexers, the elements' upgrade and inline-source handling, the History working copy, the hot paths' indexes and caches)
  // 151 kB (150.6 kB measured) with Stage 1's A3 and A4 (the signals' robustness and Owner, the platform split, the kind registry's fail-closed lookups)
  // 150.5 kB (150.1 kB measured) the final size pass (BUG-017): tightened to measured + 0.4 kB
  // core 172.9 kB (172.5 measured): the auto layout as Mermaid's (dagre from dagre-d3-es and the lodash-es functions it uses, bundled: +22–25 kB wherever a graph renderer loads), re-set to measured + 0.4 kB
  // core 174.1 kB (173.7 measured): links in label text (the link parser in the rich-text kit, the renderers' link check, the editor's link ops, the toolbar's link of the selected words), re-set to measured + 0.4 kB
  // core 174.6 kB (174.2 measured): the layout-off diff's pinned places (both versions' drawn boxes pinned, removed items where the old version drew them), re-set to measured + 0.4 kB
  // core 177 kB (176.6 measured): design 006 (the theme / style split: the look pass — hand-drawn lines and fill styles, render/look.ts, about 3 kB in every first chunk — the Sketch and Mermaid styles, the style registry and validation), re-set to measured + 0.4 kB
  // core 178.1 kB (177.7 measured): readable labels in every diagram type (render/look.ts's label pass before the look, with the CSS colour names its contrast reads; the sequence badges' and tags' text by contrast and look-solid; Default Dark's Mermaid colours in the bundled theme), re-set to measured + 0.4 kB
  // core 178.8 kB (178.4 measured): the measurement's gzip moved from node:zlib to pako (the same chunks: node:zlib compresses with whichever zlib the Node binary carries, and the official builds' Chromium zlib, which CI runs, measured 0.4 to 1.1 kB more than the system zlib these budgets were measured with), re-set to measured + 0.4 kB
  // core 179.4 kB (179.0 measured): connector layers (core/render/stack.ts in every render: a container drawn with everything in it, a connector on the layer of its higher end), re-set to measured + 0.4 kB
  // core 179.8 kB (179.4 measured): sequence message labels fitted to their arrow (text/fit.ts: word wrap, long words broken, three lines with "…" and the whole text as a tooltip; the renderer's label widths for arrows and self messages), re-set to measured + 0.4 kB
  // core 180.3 kB (179.9 measured): sequence box title areas and participant spacing (the box's pad / padTop and wrapped title, heads kept apart; the style editor's Boxes fields), re-set to measured + 0.4 kB
  // core 180.8 kB (180.4 measured): 0.6.0 fixes: connector layers, text scale, sequence labels and boxes, re-set to measured + 0.4 kB
  ['core', ['src/core.ts'], 180.8],
];
for (const [name, keys, budget] of rows) report(name, (await loads(keys)).n, budget * KB);
// the pickers' chunks (T05), beyond what the editor with a flowchart has loaded
{
  const have = (await loads(['src/editor.ts', 'src/editor/kinds/flowchart/index.ts'])).all;
  let n = 0;
  for (const k of libClosure('src/editor/modules/insert/media.ts')) if (!have.has(k)) n += await chunkSize(k);
  // 14.5 kB (14.1 kB measured) with the image library (ImageStore: the image tool's Library, Upload and URL tabs; Source and Properties open each)
  // 15 kB with the image tool's Icon tab (the compact icon picker) and the toolbar's look (14.6 kB measured)
  // 11.9 kB (11.5 kB measured) the final size pass (BUG-017): tightened to measured + 0.4 kB
  report('editor pickers (lazy chunk)', n, 11.9 * KB);
}
// the built-in icon set is never part of an entry's static closure (it loads on first use, T04 §4.7)
{
  const entries = Object.keys(manifest).filter((k) => manifest[k].isEntry);
  const pulled = entries.filter((k) => libClosure(k).has(BUILTIN_ICONS));
  if (pulled.length) {
    failed = true;
    console.log(`the built-in icon set is in the static closure of ${pulled.join(', ')}  FAILED`);
  } else console.log('the built-in icon set is in no first chunk           ok');
}
// the History chunk must not pull the editor in (component architecture §10): none of the chunks only the editor loads statically is in its static closure (shared: whatever the viewer and the diff can load, History aside)
{
  const shared = new Set();
  const reach = (k) => {
    if (shared.has(k) || HISTORY.includes(k)) return;
    shared.add(k);
    for (const i of [...(manifest[k].imports ?? []), ...(manifest[k].dynamicImports ?? [])]) reach(i);
  };
  reach('src/viewer.ts');
  reach('src/diff.ts');
  const editorOnly = new Set([...libClosure('src/editor.ts')].filter((k) => !shared.has(k)));
  const pulled = [...libClosure('src/diff/history.ts')].filter((k) => editorOnly.has(k));
  if (pulled.length) {
    failed = true;
    console.log(`History's static closure imports the editor's chunks ${pulled.map((k) => manifest[k].file).join(', ')}  FAILED`);
  } else console.log('History imports no editor-only chunk                ok');
}

rmSync(out, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
