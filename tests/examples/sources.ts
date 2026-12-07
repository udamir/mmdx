// Every diagram the project ships as an example or shows as a demo: the examples (and each version of their
// histories), the diff samples (the docs, Storybook and the tests compare them), the live ```mermaid blocks and the
// whole-diagram code samples of the docs, the demo pages' inline diagrams, the theme and style editors' preview
// samples and Storybook's shared samples.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defaultSample, TYPES } from '../../src/theme-editor/constants.js';

export interface Sample {
  /** Where it is: a file, a file and version id, a docs page and line. */
  id: string;
  source: string;
}

const read = (p: string): string => readFileSync(p, 'utf8');
const files = (dir: string, ext: string): string[] => readdirSync(dir).filter((f) => f.endsWith(ext)).sort().map((f) => join(dir, f));
/** A history file's versions: `{ versions }` (the examples) or a list, oldest first, whose first entry is the .before file (the diff samples). */
const versionsOf = (p: string): Sample[] => {
  const h = JSON.parse(read(p)) as { versions: { id: string; source: string }[] } | { source?: string }[];
  return Array.isArray(h)
    ? h.flatMap((v, i) => (v.source ? [{ id: `${p}#${i}`, source: v.source }] : []))
    : h.versions.map((v) => ({ id: `${p}@${v.id}`, source: v.source }));
};

/** The shipped examples (examples/*.mmdx). */
export const exampleFiles = (): Sample[] => files('examples', '.mmdx').map((p) => ({ id: p, source: read(p) }));

/** Every version of the examples' histories (examples/history/*.json). */
export const exampleHistories = (): Sample[] => files('examples/history', '.json').flatMap(versionsOf);

/** The diff samples (apps/studio-site/diff-samples): the before / after pairs and the histories. */
export const diffSamples = (): Sample[] => {
  const dir = 'apps/studio-site/diff-samples';
  return [...files(dir, '.mmd').map((p) => ({ id: p, source: read(p) })), ...files(dir, '.history.json').flatMap(versionsOf)];
};

const DIAGRAM = /^(---|flowchart|graph|sequenceDiagram|erDiagram|stateDiagram|mindmap)\b/;

/**
 * The diagrams of the docs: the live ```mermaid blocks (each a viewer) and, with `code`, the ```mmdx / ```mmd code
 * samples that are a whole diagram; a block inside a longer fence is an example of markdown, not a diagram.
 */
export const docsBlocks = (code = false): Sample[] => {
  const langs = code ? ['mermaid', 'mmdx', 'mmd'] : ['mermaid'];
  const out: Sample[] = [];
  const walk = (dir: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = join(dir, e.name);
      if (e.isDirectory()) {
        if (!e.name.startsWith('.') && e.name !== 'public') walk(p);
      } else if (e.name.endsWith('.md')) {
        const L = read(p).split('\n');
        let outer: string | null = null;
        for (let i = 0; i < L.length; i++) {
          const m = /^\s*(`{3,}|~{3,})\s*(\S*)/.exec(L[i]!);
          if (!m) continue;
          if (outer) {
            if (m[1] === outer && !m[2]) outer = null;
            continue;
          }
          if (m[2] && langs.includes(m[2])) {
            const end = L.findIndex((l, j) => j > i && l.trim() === m[1]);
            const source = L.slice(i + 1, end).join('\n');
            // a code sample: only a whole diagram (a fragment of metadata lines is no document of its own)
            if (m[2] === 'mermaid' || DIAGRAM.test(source.trimStart())) out.push({ id: `${p}:${i + 1}`, source });
            i = end;
          } else outer = m[1]!;
        }
      }
    }
  };
  walk('docs');
  return out;
};

/** The inline diagrams of the demo site's viewer page, but the unsupported type and the XSS attempt it shows on purpose. */
export const sitePages = (): Sample[] => {
  const p = 'apps/studio-site/viewer.html';
  const out: Sample[] = [];
  for (const m of read(p).matchAll(/<script type="text\/mermaid">([\s\S]*?)<\/script>/g)) {
    const src = m[1]!.replace(/^\n/, '').replace(/\n\s*$/, '');
    const indent = /^\s*/.exec(src)![0].length;
    const source = src.split('\n').map((l) => l.slice(indent)).join('\n');
    if (/^pie\b/.test(source) || source.includes('onerror')) continue;
    out.push({ id: `${p}:${source.split('\n')[0]}`, source });
  }
  return out;
};

/** The theme and style editors' preview samples, one per diagram type. */
export const editorSamples = (): Sample[] => TYPES.map((t) => ({ id: `theme-editor sample ${t}`, source: defaultSample(t) }));

/** Storybook's shared samples (stories/support.ts: SMALL_FLOW, SMALL_SEQUENCE, SMALL_ER); the stories that show problems on purpose are not samples. */
export const storySamples = (): Sample[] => {
  const p = 'stories/support.ts';
  return [...read(p).matchAll(/export const (SMALL_\w+) = `([^`]*)`/g)].map((m) => ({ id: `${p}:${m[1]}`, source: m[2]! }));
};

export const allSamples = (): Sample[] => [
  ...exampleFiles(), ...exampleHistories(), ...diffSamples(), ...docsBlocks(true), ...sitePages(), ...editorSamples(), ...storySamples(),
];
