// @vitest-environment jsdom
// The preset picker (design 006): every preset of the diagram for the item type, whatever the item's shape, each tile
// drawn in the item's own shape; Save as preset keeps no shape; a preset of mmdx 0.4 that sets a shape is a problem
// whose fix moves the shape onto its items.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { memoryStorage } from '../../src/adapters/storage.js';
import { saveAsPreset } from '../../src/core/ops/style-ops.js';
import { DiagramEditor } from '../../src/editor/editor.js';
import { presetPicker } from '../../src/editor/lib/presets.js';
import { codePanelModule } from '../../src/editor/modules/panels/code-panel.js';
import { panelStacksModule } from '../../src/view/modules/panels.js';
const panesModule = panelStacksModule as unknown as import('../../src/editor/module.js').EditorModule;

let host: HTMLElement;
let ed: DiagramEditor | null = null;
const mount = (value: string): DiagramEditor => (ed = new DiagramEditor(host, { value, modules: [panesModule, codePanelModule], storage: memoryStorage() }));
const $$ = (sel: string): HTMLElement[] => Array.from(host.shadowRoot!.querySelectorAll<HTMLElement>(sel));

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

const SRC = 'flowchart LR\n  db[("Orders")] --> api["API"]\n%%@ style.node core {"fill":"@lime"}\n%%@ style.node muted {"fill":"@smoke"}\n';

describe('preset picker', () => {
  test('lists every preset of the item type and draws each tile in the item\'s shape', () => {
    const e = mount(SRC);
    const grid = document.createElement('div');
    document.body.append(grid);
    presetPicker(e.core, grid, { kind: 'node', id: 'db' });
    const tiles = Array.from(grid.querySelectorAll<HTMLElement>('.pp-item'));
    expect(tiles.map((b) => b.querySelector('.pp-name')!.textContent)).toEqual(['default', 'core', 'muted']);
    // a cylinder: its outline is a path with arcs, not a rect
    for (const b of tiles) expect(b.querySelector('[data-kind="node"] path')?.getAttribute('d')).toMatch(/ A/);
    grid.replaceChildren();
    presetPicker(e.core, grid, { kind: 'node', id: 'api' });
    expect(grid.querySelectorAll('.pp-item')).toHaveLength(3);
    expect(grid.querySelector('.pp-item [data-kind="node"] rect')).not.toBeNull();
    grid.remove();
  });

  test('Save as preset keeps the look, not the shape', () => {
    const e = mount(`${SRC}%%@ node db {"fill":"@sky","shape":"hcyl"}\n`);
    const res = saveAsPreset(e.core.styleEnv(), { kind: 'node', id: 'db' }, 'store');
    expect(res.meta.styles['node']?.['store']).toEqual({ fill: '@sky' });
    expect(res.meta.nodes?.['db']).toEqual({ shape: 'hcyl', preset: 'store' });
  });

  test('a preset that sets a shape: the fix gives its items the shape (in the code) and takes it off the preset', () => {
    const e = mount('flowchart LR\n  a["A"]:::bus --> b["B"]\n%%@ style.node bus {"shape":"hcyl","fill":"@violet"}\n');
    const item = $$('.problems .pb-item').find((x) => x.textContent?.includes('Preset “bus” sets a shape'));
    expect(item).toBeDefined();
    $$('.problems .pb-fix').find((x) => x.textContent?.includes('Give its items the shape'))!.click();
    expect(e.core.code).toContain('a@{ shape: h-cyl }');
    expect(e.core.meta.styles['node']?.['bus']).toEqual({ fill: '@violet' });
  });
});
