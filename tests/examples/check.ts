// The check that a shipped example or demo sample opens without problems: the editor's Problems list is empty (no
// parse or style problems, no preset, page preset or shape left from an earlier version, no ER attribute look, no
// unknown icon), and the render has no warning or error (metadata ones included). A sample written for an earlier
// version gets the Problems list's own fixes before it ships (see the 0.6.0 notes in the changelog). The
// no-issues-*.test.ts files run it on each group of samples.
import { afterEach, describe, expect, test } from 'vitest';
import { mountEditor, problemsOf } from './problems.js';
import type { Sample } from './sources.js';

/** Problems a sample shows on purpose, by sample id (prefix): the docs' icon page writes an icon of a pack the host registers. */
const EXPECTED: Readonly<Record<string, readonly string[]>> = {
  'docs/guide/icons.md:': ['Icons from "logos" are not available'],
};
const expected = (id: string): readonly string[] => Object.entries(EXPECTED).find(([k]) => id.startsWith(k))?.[1] ?? [];

let done: (() => void) | null = null;

/** One describe per group of samples, one test per sample (the test files split the groups so they run side by side). */
export function checkSamples(groups: readonly (readonly [name: string, list: () => Sample[]])[]): void {
  afterEach(() => {
    done?.();
    done = null;
  });
  for (const [name, list] of groups) {
    describe(name, () => {
      const samples = list();
      test('there are some', () => expect(samples.length).toBeGreaterThan(0));
      test.each(samples.map((s) => [s.id, s] as const))('%s', async (_id, s) => {
        const m = await mountEditor(s.source);
        done = m.done;
        const want = expected(s.id);
        const rows = problemsOf(m.host).map((p) => p.text.replace(/^!\d*/, ''));
        expect(rows.filter((r) => !want.some((w) => r.includes(w)))).toEqual([]);
        const diags = m.ed.core.result.diagnostics.filter((d) => d.severity !== 'info' && !want.includes(d.message)).map((d) => `${d.source ?? 'code'}: ${d.message}`);
        expect(diags).toEqual([]);
      });
    });
  }
}
