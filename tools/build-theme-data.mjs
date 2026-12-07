// The built-in themes and styles core bundles, as typed modules (A17): themes/<id>.theme.json and
// styles/<id>.style.json stay the data; this writes src/core/theme/data/<id>.ts (style-<id>.ts for a style) with the
// file as a `ThemeFile` / `StyleFile` literal, so the compiler checks it against the types and core does not reach out
// of src/ for JSON. A test (tests/core/theme/builtin-data.test.ts) fails when a
// module is out of date.
//
//   node tools/build-theme-data.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** The themes core bundles: the base theme and its dark counterpart (the others are loaded by hosts). */
export const BUNDLED = [
  { id: 'default-light', name: 'DEFAULT_LIGHT' },
  { id: 'default-dark', name: 'DEFAULT_DARK' },
];

/** The styles core bundles (design 006): Clean (the standard look), Sketch (hand-drawn) and Mermaid (the original view). */
export const BUNDLED_STYLES = [{ id: 'clean', name: 'STYLE_CLEAN' }, { id: 'sketch', name: 'STYLE_SKETCH' }, { id: 'mermaid', name: 'STYLE_MERMAID' }];

/** The module text for one style. */
export function styleModule(id, name, root = ROOT) {
  const json = JSON.parse(readFileSync(join(root, 'styles', `${id}.style.json`), 'utf8'));
  return `// Generated from styles/${id}.style.json by tools/build-theme-data.mjs — do not edit; edit the JSON and run the tool.
import type { StyleFile } from '../types.js';

export const ${name}: StyleFile = ${JSON.stringify(json, null, 2)};
`;
}

/** The module text for one theme. */
export function themeModule(id, name, root = ROOT) {
  const json = JSON.parse(readFileSync(join(root, 'themes', `${id}.theme.json`), 'utf8'));
  return `// Generated from themes/${id}.theme.json by tools/build-theme-data.mjs — do not edit; edit the JSON and run the tool.
import type { ThemeFile } from '../types.js';

export const ${name}: ThemeFile = ${JSON.stringify(json, null, 2)};
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  for (const { id, name } of BUNDLED) writeFileSync(join(ROOT, 'src/core/theme/data', `${id}.ts`), themeModule(id, name));
  for (const { id, name } of BUNDLED_STYLES) writeFileSync(join(ROOT, 'src/core/theme/data', `style-${id}.ts`), styleModule(id, name));
  console.log(`wrote ${BUNDLED.length} theme modules and ${BUNDLED_STYLES.length} style modules`);
}
