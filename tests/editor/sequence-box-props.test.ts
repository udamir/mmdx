// @vitest-environment jsdom
// A sequence box's own padding and space under its title in Properties: shown with the style's values as placeholders,
// written to the box's metadata, honoured by the layout.
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { memoryStorage } from '../../src/adapters/storage.js';
import { DiagramEditor } from '../../src/editor/editor.js';

vi.spyOn(console, 'error').mockImplementation(() => undefined);
beforeAll(() => {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe(): void {} disconnect(): void {} };
});

let host: HTMLElement;
let ed: DiagramEditor | null = null;
beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
});
afterEach(() => {
  ed?.destroy();
  ed = null;
  host.remove();
  document.body.replaceChildren();
});

const SEQ = 'sequenceDiagram\n  box Provider\n    participant A as Alpha\n    participant B as Beta\n  end\n  A->>B: hi\n';
const settle = async (): Promise<void> => {
  for (let i = 0; i < 4; i++) {
    await vi.dynamicImportSettled();
    await new Promise((r) => setTimeout(r, 0));
  }
};
/** The number input of the Properties row labelled `label`. */
const input = (label: string): HTMLInputElement => {
  const l = [...host.shadowRoot!.querySelectorAll<HTMLLabelElement>('.mmdx-panel.props .f label')].find((x) => x.textContent === label);
  if (!l) throw new Error(`no field ${label}`);
  return host.shadowRoot!.querySelector<HTMLInputElement>(`#${l.htmlFor}`)!;
};

describe('a sequence box in Properties', () => {
  test('Padding and Space under the title: the style\'s values as placeholders; a value is the box\'s own, and the layout follows', async () => {
    ed = new DiagramEditor(host, { value: SEQ, storage: memoryStorage() });
    await settle();
    const core = ed.core;
    core.run('setPanel', 'properties', true);
    core.select([{ kind: 'box', id: 'box1' }]);
    core.fire('selection');
    await settle();
    const pad = input('Padding'), gap = input('Space under the title');
    expect([pad.placeholder, gap.placeholder]).toEqual(['12', '18']);
    const box = (): { x: number; w: number; y: number; h: number } => {
      const g = core.geom;
      if (g.type !== 'sequence') throw new Error('sequence expected');
      return g.boxes.get('box1')!;
    };
    const before = box();
    pad.value = '30';
    pad.dispatchEvent(new Event('input'));
    pad.dispatchEvent(new Event('change'));
    await settle();
    gap.value = '40';
    gap.dispatchEvent(new Event('input'));
    gap.dispatchEvent(new Event('change'));
    await settle();
    expect(core.meta.boxes?.['box1']).toEqual({ pad: 30, padTop: 40 });
    const after = box();
    // 18 px wider on each side; 18 more above (pad) and 22 more under the title
    expect(after.w - before.w).toBeCloseTo(36, 5);
    expect(before.y - before.h / 2 - (after.y - after.h / 2)).toBeCloseTo(18 + 22, 5);
  });
});
