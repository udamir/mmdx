// What the editor's Problems list shows for a source: the editor is mounted with its code panel, the presets of
// earlier versions are let in (their fixes show once that chunk is loaded), and the rows of the list are read, each
// with the label of its fix. Used by the test that keeps the shipped examples and demo samples free of problems.
import { vi } from 'vitest';
import { memoryStorage } from '../../src/adapters/storage.js';
import { DiagramEditor } from '../../src/editor/editor.js';
import type { EditorModule } from '../../src/editor/module.js';
import { codePanelModule } from '../../src/editor/modules/panels/code-panel.js';
import { panelStacksModule } from '../../src/view/modules/panels.js';

export interface Problem {
  /** The row's text: line number, tag and message. */
  text: string;
  /** The fix's button text, when the row has one. */
  fix?: string;
}

/** The Problems list of the editor mounted in `host`. */
export const problemsOf = (host: HTMLElement): Problem[] =>
  Array.from(host.shadowRoot!.querySelectorAll<HTMLElement>('.problems .pb-row')).map((row) => {
    const fix = row.querySelector('.pb-fix')?.textContent ?? undefined;
    return { text: row.querySelector('.pb-item')?.textContent ?? '', ...(fix ? { fix } : {}) };
  });

/** Mounts an editor on `source` (in a fresh host), waits for the lazy chunks the Problems list needs. */
export async function mountEditor(source: string): Promise<{ ed: DiagramEditor; host: HTMLElement; done(): void }> {
  const host = document.createElement('div');
  document.body.append(host);
  const ed = new DiagramEditor(host, { value: source, modules: [panelStacksModule as unknown as EditorModule, codePanelModule], storage: memoryStorage() });
  await settle();
  return {
    ed,
    host,
    done: () => {
      ed.destroy();
      host.remove();
    },
  };
}

/** Lets lazy chunks (the presets of earlier versions) load and the editor draw again. */
export async function settle(): Promise<void> {
  for (let i = 0; i < 3; i++) {
    await vi.dynamicImportSettled();
    await Promise.resolve();
  }
}
