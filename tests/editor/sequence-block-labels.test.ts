// @vitest-environment jsdom
// A sequence block is drawn in two parts (its frame under the lifelines and processes, its tag, condition and
// sections' labels over them): hit testing, selection and inline editing treat both as the block.
import { afterEach, describe, expect, it } from 'vitest';
import { memoryStorage } from '../../src/adapters/storage.js';
import type { EditorCore } from '../../src/editor/core.js';
import { DiagramEditor } from '../../src/editor/editor.js';
import { CANVAS_MODULES } from '../../src/editor/modules/canvas/index.js';

const SEQ = `sequenceDiagram
  participant A as Client
  participant B as Server
  activate A
  A->>B: request
  opt response code > 200
    B-->>A: error
  end
  alt cache hit
    B-->>A: cached
  else cache miss
    B->>B: load
  end
  deactivate A
`;

const editors: DiagramEditor[] = [];
afterEach(() => {
  for (const e of editors.splice(0)) e.destroy();
  document.body.replaceChildren();
});

function mount(value: string): EditorCore {
  const host = document.createElement('div');
  document.body.append(host);
  const ed = new DiagramEditor(host, { value, modules: CANVAS_MODULES, storage: memoryStorage() });
  editors.push(ed);
  return ed.core;
}

const textEl = (core: EditorCore, s: string): Element => {
  const t = [...core.dom.body.querySelectorAll('text')].find((x) => x.textContent === s);
  if (!t) throw new Error(`no text ${s}`);
  return t;
};

describe('sequence block labels in the editor', () => {
  it('the tag, the condition and a section label hit the block (no part); so does the frame', () => {
    const core = mount(SEQ);
    for (const [s, id] of [['opt', 'b1'], ['[response code > 200]', 'b1'], ['alt', 'b2'], ['[cache miss]', 'b2']] as const) {
      const hit = core.hitTest({ target: textEl(core, s), clientX: 0, clientY: 0 });
      expect(hit.item, s).toEqual({ kind: 'block', id });
      expect(hit.part, s).toBeNull();
    }
    const frame = core.dom.body.querySelector('.el.block[data-id="b1"] > rect')!;
    expect(core.hitTest({ target: frame, clientX: 0, clientY: 0 }).item).toEqual({ kind: 'block', id: 'b1' });
    // the label part is drawn after the processes
    const all = [...core.dom.body.querySelectorAll('.el[data-kind]')];
    const at = (sel: string): number => all.indexOf(core.dom.body.querySelector(sel)!);
    expect(at('.el.block-label[data-id="b1"]')).toBeGreaterThan(at('.el.activation'));
    expect(at('.el.block[data-id="b1"]')).toBeLessThan(at('.el.activation'));
  });

  it('both parts are the block\'s elements: a multi-selection marks both', () => {
    const core = mount(SEQ);
    expect(core.itemElements({ kind: 'block', id: 'b1' }).length).toBe(2);
    core.select([{ kind: 'block', id: 'b1' }, { kind: 'block', id: 'b2' }]);
    core.draw();
    for (const e of core.itemElements({ kind: 'block', id: 'b1' })) expect(e.classList.contains('selected')).toBe(true);
  });

  it('inline editing a block edits its condition', () => {
    const core = mount(SEQ);
    expect(core.run('inlineEdit', { kind: 'block', id: 'b1' })).toBe(true);
    const ta = core.dom.wrap.querySelector('textarea.inline-edit') as HTMLTextAreaElement;
    expect(ta.value).toBe('response code > 200');
    ta.value = 'status >= 400';
    ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(core.code).toMatch(/opt status >= 400/);
  });
});
