// @vitest-environment jsdom
// The ThemeEditor class: loading, options, the store's failures, presentation and teardown.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { memoryStyleStore, memoryThemeStore } from '../../src/adapters/themes.js';
import { type ThemeStore } from '../../src/ports.js';
import { memoryStorage } from '../../src/adapters/storage.js';
import { BUILTIN_THEMES } from '../../src/core/theme/builtin.js';
import type { ThemeFile } from '../../src/core/theme/types.js';
import { ThemeEditor } from '../../src/theme-editor/editor.js';
import type { ThemeEditorOptions } from '../../src/theme-editor/types.js';

const tick = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
const EXTRA: ThemeFile = { id: 'extra', name: 'Extra', extends: 'default-light' };

function mount(opts: ThemeEditorOptions = {}): { te: ThemeEditor; root: ShadowRoot; host: HTMLElement } {
  const host = document.createElement('div');
  document.body.append(host);
  const te = new ThemeEditor(host, { store: memoryThemeStore(BUILTIN_THEMES), storage: memoryStorage(), ...opts });
  return { te, root: host.shadowRoot!, host };
}
const button = (root: ParentNode, text: string): HTMLButtonElement => [...root.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === text)!;
const rename = (root: ShadowRoot, v: string): void => {
  const name = root.querySelector<HTMLInputElement>('.ed-name')!;
  name.value = v;
  name.dispatchEvent(new Event('input'));
};

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('ThemeEditor', () => {
  it('a theme asked for before the list loaded is opened once it is in', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const store = memoryThemeStore([EXTRA]);
    const slow: ThemeStore = { ...store, list: async () => (await gate, store.list()) };
    const { te } = mount({ store: slow });
    const id = te.set({ theme: 'extra' });
    release();
    await te.ready;
    expect(te.themeId).toBe('extra');
    expect(await id).toBe('extra');
  });

  it('a store with listWithUsage is read once (P19); without it, the list then each theme', async () => {
    const store = memoryThemeStore([EXTRA]);
    const get = vi.fn(store.get);
    const bulk: ThemeStore = { ...store, get, listWithUsage: async () => Promise.all((await store.list()).map(async (info) => ({ info, file: await store.get(info.id) }))) };
    const { te } = mount({ store: bulk, theme: 'extra' });
    await te.ready;
    expect(get).not.toHaveBeenCalled();
    expect(te.themeId).toBe('extra');
    te.destroy();
    const { te: te2 } = mount({ store: { ...store, get } });
    await te2.ready;
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('source themes are read only (they start a copy); the store’s are edited in place', async () => {
    const source = { list: async () => [{ id: 'ocean', name: 'Ocean', appearance: 'light' as const, extends: 'default-light' }], get: async () => ({ id: 'ocean', name: 'Ocean', extends: 'default-light', palette: { azure: '#0077aa' } }) };
    const { te, root } = mount({ store: memoryThemeStore([EXTRA]), source, theme: 'ocean' });
    await te.ready;
    expect(te.startedFrom).toBe('ocean');
    expect(te.themeId).toBe('ocean-copy');
    expect(root.querySelector<HTMLInputElement>('.ed-acc[data-swatch="blue"] input')!.value).toBe('#0077aa');
    expect(await te.select('extra')).toBe(true);
    expect(te.themeId).toBe('extra');
  });

  it('set({ theme }) resolves with the theme open: the old one when the user stays', async () => {
    const { te, root } = mount({ store: memoryThemeStore([EXTRA]), theme: 'extra' });
    await te.ready;
    rename(root, 'Changed');
    const id = te.set({ theme: 'default-dark' });
    await tick();
    button(root.querySelector('.mmdx-dialog')!, 'Cancel').click();
    expect(await id).toBe('extra');
    expect(te.themeId).toBe('extra');
    expect(await te.set({ canDelete: true })).toBe('extra');
  });

  it('a store that fails to delete: the error is shown, nothing is left half done', async () => {
    const store = memoryThemeStore([EXTRA]);
    store.delete = () => Promise.reject(new Error('read-only disk'));
    const { te, root } = mount({ store, theme: 'extra', canDelete: true });
    await te.ready;
    root.querySelector<HTMLButtonElement>('.ed-menu')!.click();
    button(root.querySelector('.ed-menu-list')!, 'Delete').click();
    await tick();
    button(root.querySelector('.mmdx-dialog')!, 'Delete').click();
    await tick(10);
    expect(root.querySelector('.mmdx-toast.error')!.textContent).toBe('Could not delete: read-only disk');
    expect(te.themeId).toBe('extra');
    expect((await store.list()).map((i) => i.id)).toContain('extra');
  });

  it('the preview shows the theme in the built-in styles and the host’s', async () => {
    const styleSource = memoryStyleStore([{ id: 'team', name: 'Team', extends: 'clean', look: { handDrawn: 30 } }]);
    const { te, root } = mount({ styleSource, previewStyle: 'team' });
    await te.ready;
    await tick();
    expect([...root.querySelectorAll('.ed-thumb .ed-cap')].map((c) => c.textContent)).toEqual(['Clean', 'Sketch', 'Mermaid', 'Team']);
    (te as unknown as { preview: { flush(): void } }).preview.flush();
    expect(root.querySelector('.ed-big')!.getAttribute('data-variant')).toBe('team');
  });

  it('presentation: switching keeps it shown; a closed dialog stays closed', async () => {
    const { te, root } = mount({ presentation: 'dialog' });
    await te.ready;
    const frame = root.querySelector<HTMLElement>('.ed-overlay')!;
    expect(frame.hidden).toBe(false);
    expect(await te.close()).toBe(true);
    expect(frame.hidden).toBe(true);
    void te.set({ presentation: 'inline' });
    expect(frame.className).toBe('ed-inline');
    expect(frame.hidden).toBe(false);
    void te.set({ presentation: 'dialog' });
    expect(frame.className).toBe('ed-overlay');
    expect(root.querySelector('.ed-dialog')!.getAttribute('role')).toBe('dialog');
  });

  it('destroy: open dialogs are cancelled, no timer outlives it', async () => {
    const { te, root } = mount({ store: memoryThemeStore([EXTRA]), theme: 'extra' });
    await te.ready;
    rename(root, 'Changed');
    const sw = te.select('default-dark');
    await tick();
    expect(root.querySelector('.mmdx-dialog')).not.toBeNull();
    vi.useFakeTimers();
    rename(root, 'Typing');
    te.destroy();
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
    expect(await sw).toBe(false);
    expect(root.querySelector('.mmdx-dialog')).toBeNull();
    expect(root.querySelector('.ed-overlay, .ed-inline')).toBeNull();
  });
});

describe('ThemeEditor: a store holding a built-in theme', () => {
  it('shows the store’s copy read only, and Revert to file drops it', async () => {
    const edited = { ...BUILTIN_THEMES[0]!, palette: { ...BUILTIN_THEMES[0]!.palette, azure: '#112233' } };
    const store = memoryThemeStore([edited]);
    const { te, root } = mount({ store });
    await te.ready;
    expect(te.themeId).toBe('my-theme');
    expect(root.querySelector<HTMLInputElement>('.ed-acc[data-swatch="blue"] input')!.value).toBe('#112233');
    root.querySelector<HTMLButtonElement>('.ed-menu')!.click();
    button(root.querySelector('.ed-menu-list')!, 'Revert to file').click();
    await tick();
    button(root.querySelector('.mmdx-dialog')!, 'Revert to file').click();
    await tick(10);
    expect(await store.list()).toEqual([]);
    expect(root.querySelector<HTMLInputElement>('.ed-acc[data-swatch="blue"] input')!.value).not.toBe('#112233');
  });
});
