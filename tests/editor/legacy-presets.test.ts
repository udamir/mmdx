// @vitest-environment jsdom
// Presets are the diagram's own (design 006): an item naming a preset the diagram does not define draws with the
// standard look and is a problem; its fix writes the preset of earlier versions into the diagram, as it was, else
// removes the name. A Mermaid class naming an old preset gets the same fix; ER attribute looks of earlier versions are
// written as the attribute's own keys.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { memoryStorage } from '../../src/adapters/storage.js';
import { DiagramEditor } from '../../src/editor/editor.js';
import { codePanelModule } from '../../src/editor/modules/panels/code-panel.js';
import { panelStacksModule } from '../../src/view/modules/panels.js';
const panesModule = panelStacksModule as unknown as import('../../src/editor/module.js').EditorModule;

let host: HTMLElement;
let ed: DiagramEditor | null = null;
const mount = (value: string): DiagramEditor => (ed = new DiagramEditor(host, { value, modules: [panesModule, codePanelModule], storage: memoryStorage() }));
const $$ = (sel: string): HTMLElement[] => Array.from(host.shadowRoot!.querySelectorAll<HTMLElement>(sel));
/** The presets of earlier versions are a lazy chunk: the fixes show once it is in. */
const loaded = async (): Promise<void> => {
  await vi.dynamicImportSettled();
  await Promise.resolve();
};
const fix = (text: string): HTMLElement | undefined => $$('.problems .pb-fix').find((b) => b.textContent?.includes(text));

beforeEach(() => {
  vi.useFakeTimers();
  host = document.createElement('div');
  document.body.append(host);
});
afterEach(() => {
  ed?.destroy();
  ed = null;
  host.remove();
  vi.useRealTimers();
});

describe('presets a diagram names but does not define', () => {
  test('one problem per name; the fix adds the preset of earlier versions', async () => {
    const e = mount('flowchart LR\n  A --> B\n  C\n%%@ node A {"preset":"core"}\n%%@ node B {"preset":"core"}\n%%@ node C {"preset":"mine"}');
    await loaded();
    const items = $$('.problems .pb-item').map((b) => b.textContent ?? '');
    expect(items.some((t) => t.includes('Preset “core” is not defined in this diagram: 2 items'))).toBe(true);
    expect(items.some((t) => t.includes('Preset “mine” is not defined in this diagram: 1 item'))).toBe(true);
    fix('Add the preset “core” as it was')!.click();
    expect(e.core.meta.styles['node']?.['core']).toEqual({ fill: '@lime', stack: true });
    expect(e.core.meta.nodes?.['A']).toEqual({ preset: 'core' });
    // a name no earlier version had: the fix removes it
    fix('Remove the preset name')!.click();
    expect(e.core.meta.nodes?.['C']).toBeUndefined();
    expect($$('.problems .pb-item').some((b) => b.textContent?.includes('is not defined'))).toBe(false);
  });

  test('a Mermaid class naming an old preset: the undefined-class problem offers the same fix', async () => {
    const e = mount('flowchart LR\n  A:::api --> B:::nosuch');
    await loaded();
    fix('Add the preset “api” as it was')!.click();
    expect(e.core.meta.styles['node']?.['api']).toEqual({ fill: '@sky', stack: true });
    expect(fix('“nosuch”')).toBeUndefined();
  });

  test('restoring an old preset that drew a shape: the shape goes onto its items, not into the preset', async () => {
    const e = mount('flowchart LR\n  a["Orders"]:::db --> b');
    await loaded();
    fix('Add the preset “db” as it was')!.click();
    expect(e.core.meta.styles['node']?.['db']).not.toHaveProperty('shape');
    expect(e.core.meta.styles['node']?.['db']).toMatchObject({ fontSize: 12, minW: 56 });
    expect(e.core.code).toMatch(/a\[\("Orders"\)\]|a@\{ shape: (cyl|cylinder)/);
  });

  test('an old page preset: ignored; the fix writes its settings where the page sets none', async () => {
    const e = mount('flowchart LR\n  A --> B\n%%@ canvas {"preset":"technical","routing":"curved"}');
    await loaded();
    expect($$('.problems .pb-item').some((b) => b.textContent?.includes('Page preset “technical” is ignored'))).toBe(true);
    fix('Write its settings into the page')!.click();
    expect(e.core.meta.canvas).toMatchObject({ background: '@page', grid: '@grid', routing: 'curved' });
    expect(e.core.meta.canvas.preset).toBeUndefined();
  });

  test('ER attribute looks of earlier versions become the attribute\'s own keys', () => {
    const e = mount('erDiagram\n  T {\n    string id PK\n    string name\n  }\n%%@ entity T {"attrs":{"id":{"preset":"key"},"name":{"preset":"muted","color":"@red"}}}');
    fix('Write them as bold, italic and colour')!.click();
    expect(e.core.meta.entities?.['T']?.attrs).toEqual({ id: { bold: true, underline: true }, name: { color: '@red' } });
  });
});
