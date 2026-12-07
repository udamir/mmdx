// @vitest-environment jsdom
// The editor's chrome scheme and diagram theme (component architecture §7.5): the theme is the component's state,
// never the document's; the light / dark chrome and the theme are independent; an unpicked theme follows the chrome.
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import { memoryStorage } from '../../src/adapters/storage.js';
import { getShared } from '../../src/platform/config.js';
import { ensureBuiltinThemes } from '../../src/platform/themes.js';
import { DiagramEditor } from '../../src/editor/editor.js';
import type { EditorModule } from '../../src/editor/module.js';
import { editorParamsModule } from '../../src/editor/modules/chrome/view-params.js';
import { viewParamsModule } from '../../src/view/modules/view-params.js';

let host: HTMLElement;
let ed: DiagramEditor;
beforeAll(async () => {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe(): void {} disconnect(): void {} };
  await ensureBuiltinThemes();
});
afterEach(() => {
  ed?.destroy();
  host?.remove();
});
const MODULES = [viewParamsModule as unknown as EditorModule, editorParamsModule];
const mount = (value: string, o: ConstructorParameters<typeof DiagramEditor>[1] = {}): DiagramEditor => {
  host = document.createElement('div');
  document.body.append(host);
  ed = new DiagramEditor(host, { value, modules: MODULES, storage: memoryStorage(), ui: 'light', ...o });
  return ed;
};
const click = (sel: string): void => {
  const b = host.shadowRoot!.querySelector<HTMLButtonElement>(sel);
  if (!b) throw new Error(`no ${sel}`);
  b.click();
};

describe('light / dark switch', () => {
  test('with nothing picked, the diagram follows the chrome: Default Light / Default Dark; the file never changes', () => {
    const e = mount('flowchart LR\n  a --> b\n');
    expect(e.core.result.themeId).toBe('default-light');
    const before = e.getSource();
    click('.vp-mode [data-ui="dark"]');
    expect(e.core.scheme.peek()).toBe('dark');
    expect(e.core.result.themeId).toBe('default-dark');
    expect(e.getSource()).toBe(before);
    expect(e.dirty).toBe(false);
    click('.vp-mode [data-ui="light"]');
    expect(e.core.result.themeId).toBe('default-light');
  });

  test('a theme named in the file is ignored (canvas.theme left the format) and dropped on save', () => {
    getShared().themes.register({ id: 'gh-light', name: 'GH light', extends: 'default-light', appearance: 'light', counterpart: 'gh-dark' });
    const e = mount('flowchart LR\n  a --> b\n%%@ canvas {"theme":"gh-light"}\n');
    expect(e.core.result.themeId).toBe('default-light');
    expect(e.getSource()).not.toContain('gh-light');
  });

  test('a picked theme follows the chrome through its linked theme, never writes the document, and does not flip the chrome', () => {
    getShared().themes.register({ id: 'pair-light', name: 'Pair Light', extends: 'default-light', appearance: 'light', counterpart: 'pair-dark' });
    getShared().themes.register({ id: 'pair-dark', name: 'Pair Dark', extends: 'default-light', appearance: 'dark', counterpart: 'pair-light' });
    getShared().themes.register({ id: 'lone-light', name: 'Lone Light', extends: 'default-light', appearance: 'light' });
    const e = mount('flowchart LR\n  a --> b\n');
    e.core.run('setTheme', 'pair-light');
    expect(e.core.scheme.peek()).toBe('light');
    expect(e.core.result.themeId).toBe('pair-light');
    expect(e.core.meta.canvas['theme']).toBeUndefined();
    expect(e.dirty).toBe(false);
    click('.vp-mode [data-ui="dark"]');
    expect(e.core.result.themeId).toBe('pair-dark');
    click('.vp-mode [data-ui="light"]');
    expect(e.core.result.themeId).toBe('pair-light');
    // a theme without a linked theme: the default theme of the other appearance, its own again when the scheme comes back
    e.core.run('setTheme', 'lone-light');
    click('.vp-mode [data-ui="dark"]');
    expect(e.core.result.themeId).toBe('default-dark');
    expect(e.core.scheme.peek()).toBe('dark');
    click('.vp-mode [data-ui="light"]');
    expect(e.core.result.themeId).toBe('lone-light');
    expect(e.dirty).toBe(false);
  });

  test('the theme menu: the themes of the chrome\'s appearance with the one drawn ticked (no Follow entry); a pick is remembered per product', () => {
    const storage = memoryStorage();
    const e = mount('flowchart LR\n  a --> b\n', { storage });
    click('.view-params .mmdx-theme-btn');
    const items = (): HTMLElement[] => [...host.shadowRoot!.querySelectorAll<HTMLElement>('[role=menu] .tm-themes [role=menuitemradio]')];
    expect(items().some((b) => b.textContent?.includes('Follow'))).toBe(false);
    expect(items().find((b) => b.getAttribute('aria-checked') === 'true')?.textContent).toBe('✓Default Light'); // nothing picked: the default
    expect(items().some((b) => b.textContent?.includes('Default Dark'))).toBe(false);
    items().find((b) => b.textContent?.includes('Default Light'))!.click();
    expect(storage.get('editor.theme')).toBe('default-light');
    expect(storage.get('viewer.theme')).toBeUndefined();
    click('.vp-mode [data-ui="dark"]');
    expect(e.core.result.themeId).toBe('default-dark');
    click('.view-params .mmdx-theme-btn');
    expect(items().map((b) => b.textContent)).toEqual(expect.arrayContaining(['✓Default Dark']));
    expect(items().some((b) => b.textContent?.includes('Default Light'))).toBe(false);
    expect(storage.get('editor.theme')).toBe('default-light'); // the pick itself is kept
  });

  test('the Styles column beside the themes writes the diagram\'s style (one undo step), in Edit mode only', () => {
    const e = mount('flowchart LR\n  a --> b\n');
    e.setMode('edit');
    click('.view-params .mmdx-theme-btn');
    const root = host.shadowRoot!;
    expect(root.querySelector('[role=menu]')!.getAttribute('aria-label')).toBe('Diagram theme and style');
    const styles = (): HTMLElement[] => [...root.querySelectorAll<HTMLElement>('[role=menu] .tm-styles [role=menuitemradio]')];
    expect(styles().map((b) => b.textContent)).toEqual(expect.arrayContaining(['✓Clean', 'Sketch', 'Mermaid']));
    styles().find((b) => b.textContent === 'Sketch')!.click();
    expect(e.core.meta.canvas['style']).toBe('sketch');
    expect(e.core.result.styleId).toBe('sketch');
    expect(e.getSource()).toContain('"style":"sketch"');
    click('.view-params .mmdx-theme-btn');
    expect(styles().find((b) => b.getAttribute('aria-checked') === 'true')?.textContent).toBe('✓Sketch');
    styles().find((b) => b.textContent === 'Clean')!.click();
    expect(e.core.meta.canvas['style']).toBeUndefined(); // the base style is not written
    e.undo();
    expect(e.core.meta.canvas['style']).toBe('sketch');
    // View mode: the themes only
    e.setMode('view');
    click('.view-params .mmdx-theme-btn');
    expect(root.querySelector('[role=menu] .tm-styles')).toBeNull();
    expect(root.querySelector('[role=menu]')!.getAttribute('aria-label')).toBe('Diagram theme');
  });

  test('Edit theme… / Edit style… (feature editThemes, off by default) fire mmdx-edit-themes with the tab', () => {
    const plain = mount('flowchart LR\n  a --> b\n');
    plain.setMode('edit');
    click('.view-params .mmdx-theme-btn');
    const entry = (label: string): HTMLElement | undefined => [...host.shadowRoot!.querySelectorAll<HTMLElement>('[role=menu] [role=menuitem]')].find((b) => b.textContent === label);
    expect(entry('Edit theme…')).toBeUndefined();
    expect(entry('Edit style…')).toBeUndefined();
    plain.destroy();
    host.remove();
    const e = mount('flowchart LR\n  a --> b\n', { features: { editThemes: true } });
    e.setMode('edit');
    const tabs: string[] = [];
    host.addEventListener('mmdx-edit-themes', (ev) => tabs.push((ev as CustomEvent<{ tab: string }>).detail.tab));
    click('.view-params .mmdx-theme-btn');
    entry('Edit theme…')!.click();
    click('.view-params .mmdx-theme-btn');
    entry('Edit style…')!.click();
    expect(tabs).toEqual(['theme', 'style']);
    // View mode: the themes column only, with Edit theme…
    e.setMode('view');
    click('.view-params .mmdx-theme-btn');
    expect(entry('Edit theme…')).toBeDefined();
    expect(entry('Edit style…')).toBeUndefined();
  });

  test('the remembered chrome choice applies on start, and the unpicked diagram follows it', () => {
    host = document.createElement('div');
    document.body.append(host);
    ed = new DiagramEditor(host, { value: 'flowchart LR\n  a --> b\n', modules: MODULES, storage: memoryStorage({ 'editor.ui': 'dark' }) });
    expect(host.getAttribute('data-ui')).toBe('dark');
    expect(ed.core.scheme.peek()).toBe('dark');
    expect(ed.core.result.themeId).toBe('default-dark');
  });

  test('the host sets the theme (theme / theme-dark) and the compact preset', () => {
    const e = mount('flowchart LR\n  a --> b\n', { theme: 'default-dark', compact: true });
    expect(e.core.result.themeId).toBe('default-dark');
    expect(e.core.root.classList.contains('compact')).toBe(true);
    expect(host.shadowRoot!.querySelector('.view-params .vp-export-btn.compact')).not.toBeNull();
    e.core.themes.attr.set('default-light');
    expect(e.core.result.themeId).toBe('default-light');
  });
});

describe('schemeToggle feature', () => {
  test('on by default: the view bar has the light / dark toggle', () => {
    mount('flowchart LR\n  a --> b\n');
    expect(host.shadowRoot!.querySelector('.view-params .vp-mode')).not.toBeNull();
  });

  test('off: no toggle, the theme menu stays, and the host still sets the scheme through ui', () => {
    const e = mount('flowchart LR\n  a --> b\n', { features: { schemeToggle: false }, ui: 'dark' });
    expect(host.shadowRoot!.querySelector('.view-params .vp-mode')).toBeNull();
    expect(host.shadowRoot!.querySelector('.view-params .mmdx-theme-btn')).not.toBeNull();
    expect(e.core.scheme.peek()).toBe('dark');
    expect(e.core.result.themeId).toBe('default-dark');
  });
});
