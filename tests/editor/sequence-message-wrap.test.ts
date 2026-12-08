// @vitest-environment jsdom
// A message label cut short ("…") is still the message: a click on it picks the message, and inline editing edits the
// whole text.
import { afterEach, describe, expect, it } from 'vitest';
import { memoryStorage } from '../../src/adapters/storage.js';
import type { EditorCore } from '../../src/editor/core.js';
import { DiagramEditor } from '../../src/editor/editor.js';
import { CANVAS_MODULES } from '../../src/editor/modules/canvas/index.js';

const LONG = 'An answer far longer than the arrow it labels, so long that three lines cannot hold it all';
const SEQ = `sequenceDiagram
  participant A as Service
  participant B as Repository
  B-->>A: ${LONG}
%%@ participant A {"x":120,"w":80}
%%@ participant B {"x":300,"w":80}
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

describe('a cut message label in the editor', () => {
  it('is drawn cut, with the whole text as its tooltip; a click on it picks the message', () => {
    const core = mount(SEQ);
    const g = core.dom.body.querySelector('.el.message[data-id="m1"]')!;
    const text = g.querySelector('text')!;
    expect(text.textContent).toMatch(/…$/);
    expect(g.querySelector('title')?.textContent).toBe(LONG);
    const hit = core.hitTest({ target: text, clientX: 0, clientY: 0 });
    expect(hit.item).toEqual({ kind: 'message', id: 'm1' });
  });

  it('inline editing shows and writes the whole text', () => {
    const core = mount(SEQ);
    expect(core.run('inlineEdit', { kind: 'message', id: 'm1' })).toBe(true);
    const ta = core.dom.wrap.querySelector('textarea.inline-edit') as HTMLTextAreaElement;
    expect(ta.value).toBe(LONG);
    ta.value = `${LONG}!`;
    ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(core.code).toContain(`B-->>A: ${LONG}!`);
  });
});
