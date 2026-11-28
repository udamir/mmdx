// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { memoryStyleStore, memoryThemeStore } from '../../src/adapters/themes.js';
import { type ThemeStore } from '../../src/ports.js';
import { memoryStorage } from '../../src/adapters/storage.js';
import { BUILTIN_THEMES } from '../../src/core/theme/builtin.js';
import type { ThemeFile } from '../../src/core/theme/types.js';
import { ThemeEditor } from '../../src/theme-editor/editor.js';
import type { ThemeEditorOptions } from '../../src/theme-editor/types.js';
import { drawItemPreview } from '../../src/ui/diagram/item-preview.js';

vi.mock('../../src/ui/diagram/item-preview.js', async (orig) => {
  const m = await orig<typeof import('../../src/ui/diagram/item-preview.js')>();
  return { ...m, drawItemPreview: vi.fn(m.drawItemPreview) };
});

const tick = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
const drawn = vi.mocked(drawItemPreview);

function mount(opts: ThemeEditorOptions = {}): { te: ThemeEditor; root: ShadowRoot; host: HTMLElement } {
  const host = document.createElement('div');
  document.body.append(host);
  const te = new ThemeEditor(host, { store: memoryThemeStore(BUILTIN_THEMES), storage: memoryStorage(), ...opts });
  return { te, root: host.shadowRoot!, host };
}

const openCard = (root: ShadowRoot, key: string): HTMLElement => {
  const head = root.querySelector<HTMLButtonElement>(`[data-card="${key}"]`)!;
  if (head.getAttribute('aria-expanded') !== 'true') head.click();
  return head.parentElement!;
};
const button = (root: ParentNode, text: string): HTMLButtonElement => [...root.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === text)!;

afterEach(() => {
  vi.useRealTimers();
  drawn.mockClear();
  document.body.replaceChildren();
});

describe('ThemeEditor', () => {
  it('a theme asked for before the list loaded is opened once it is in', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const store = memoryThemeStore(BUILTIN_THEMES);
    const slow: ThemeStore = { ...store, list: async () => (await gate, store.list()) };
    const { te } = mount({ store: slow });
    const id = te.set({ theme: 'default-dark' });
    release();
    await te.ready;
    expect(te.themeId).toBe('default-dark');
    expect(await id).toBe('default-dark');
  });

  it('a store with listWithUsage is read once: no get or usage per theme (P19); without it, the list then each theme', async () => {
    const store = memoryThemeStore(BUILTIN_THEMES);
    const get = vi.fn(store.get), usage = vi.fn(async () => 3);
    const bulk: ThemeStore = { ...store, get, usage, listWithUsage: async () => Promise.all((await store.list()).map(async (info) => ({ info, file: await store.get(info.id), usage: 2 }))) };
    const { te, root } = mount({ store: bulk });
    await te.ready;
    expect(get).not.toHaveBeenCalled();
    expect(usage).not.toHaveBeenCalled();
    expect(root.querySelector('.te-ttag')!.textContent).toContain('used by 2 diagrams');
    te.destroy();
    const each: ThemeStore = { ...store, get, usage };
    const { te: te2, root: root2 } = mount({ store: each });
    await te2.ready;
    expect(get).toHaveBeenCalledTimes((await store.list()).length);
    expect(usage).toHaveBeenCalledTimes((await store.list()).length);
    expect(root2.querySelector('.te-ttag')!.textContent).toContain('used by 3 diagrams');
  });

  it('set({ theme }) resolves with the theme open: the old one when the user stays', async () => {
    const { te, root } = mount();
    await te.ready;
    const name = root.querySelector<HTMLInputElement>('.te-name')!;
    name.value = 'Changed';
    name.dispatchEvent(new Event('change'));
    const id = te.set({ theme: 'default-dark' });
    await tick();
    button(root.querySelector('.mmdx-dialog')!, 'Cancel').click();
    expect(await id).toBe('default-light');
    expect(te.themeId).toBe('default-light');
    expect(await te.set({ canDelete: true })).toBe('default-light');
  });


  it('a store that fails to delete: the error is shown, nothing is left half done', async () => {
    const extra: ThemeFile = { id: 'extra', name: 'Extra', extends: 'default-light' };
    const store = memoryThemeStore([...BUILTIN_THEMES, extra]);
    store.delete = () => Promise.reject(new Error('read-only disk'));
    const { te, root } = mount({ store, theme: 'extra', canDelete: true });
    await te.ready;
    root.querySelector<HTMLButtonElement>('.te-more')!.click();
    button(root.querySelector('.te-menu')!, 'Delete').click();
    await tick();
    button(root.querySelector('.mmdx-dialog')!, 'Delete').click();
    await tick(10);
    expect(root.querySelector('.mmdx-toast.error')!.textContent).toBe('Could not delete: read-only disk');
    expect(te.themeId).toBe('extra');
    expect((await store.list()).map((i) => i.id)).toContain('extra');
  });

  it('presentation: a dialog has no fixed height, embedded fills the host; switching keeps it shown', async () => {
    const { te, root } = mount({ presentation: 'dialog' });
    await te.ready;
    const frame = root.querySelector<HTMLElement>('.te-overlay')!;
    expect(frame.hidden).toBe(false);
    expect(await te.close()).toBe(true);
    expect(frame.hidden).toBe(true);
    void te.set({ presentation: 'inline' });
    expect(frame.className).toBe('te-inline');
    expect(frame.style.height).toBe('100%');
    expect(frame.hidden).toBe(false);
    void te.set({ presentation: 'dialog' });
    expect(frame.className).toBe('te-overlay');
    expect(frame.style.height).toBe('');
    expect(root.querySelector('.te-dialog')!.getAttribute('role')).toBe('dialog');
  });

  it('destroy: open dialogs are cancelled, no timer outlives it', async () => {
    const storage = memoryStorage();
    const { te, root } = mount({ storage });
    await te.ready;
    const name = root.querySelector<HTMLInputElement>('.te-name')!;
    name.value = 'Changed';
    name.dispatchEvent(new Event('change'));
    const sw = te.select('default-dark');
    await tick();
    expect(root.querySelector('.mmdx-dialog')).not.toBeNull();
    vi.useFakeTimers();
    // the sample code is being typed in (its save is debounced)
    root.querySelector<HTMLButtonElement>('.te-codebtn')!.click();
    const ta = root.querySelector<HTMLTextAreaElement>('.te-code')!;
    ta.value = 'flowchart LR\n  x --> y';
    ta.dispatchEvent(new Event('input'));
    te.destroy();
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
    expect(await sw).toBe(false);
    expect(root.querySelector('.mmdx-dialog')).toBeNull();
    expect(root.querySelector('.te-overlay')).toBeNull();
    expect(storage.get('teSamples')).toBeUndefined();
  });



});

describe('ThemeEditor: Colours and Style (design 006)', () => {
  const part = (root: ShadowRoot, name: 'Colours' | 'Style'): void => button(root.querySelector('.te-parts')!, name).click();

  it('Colours: the palette with its role colours as rows, the appearance; no item styles', async () => {
    const { te, root } = mount();
    await te.ready;
    const roles = [...root.querySelectorAll('.te-role .te-role-n')].map((e) => e.textContent);
    expect(roles).toEqual(['@page', '@canvas', '@grid', '@border', '@lifeline']);
    // the named colours leave the roles out
    expect(root.querySelector('.te-dot[data-dirty="palette.border"]')).toBeNull();
    expect(root.querySelector('.te-dot[data-dirty="palette.lime"]')).not.toBeNull();
    expect(root.querySelector('[data-card="flowchart.node"]')).toBeNull();
    expect(root.querySelector('.te-tile')).toBeNull();
  });

  it('Style: the styles in the list, the look and canvas cards, one tile per item type of the chosen type', async () => {
    const { te, root } = mount();
    await te.ready;
    part(root, 'Style');
    expect([...root.querySelectorAll('.te-list .te-tname')].map((e) => e.textContent)).toEqual(['Clean', 'Sketch', 'Mermaid']);
    expect(root.querySelector('[data-card="look"]')).not.toBeNull();
    expect(root.querySelector('[data-card="canvas"]')).not.toBeNull();
    const kinds = (): string[] => [...root.querySelectorAll<HTMLElement>('.te-items .te-tile')].map((b) => b.dataset['kind']!);
    expect(kinds()).toEqual(['node', 'group', 'edge']);
    root.querySelector<HTMLButtonElement>('.te-types button[data-value="sequence"]')!.click();
    expect(kinds()).toEqual(['participant', 'message', 'note', 'block', 'box', 'lifeline', 'activation']);
    // no store: the built-in styles are looked at, not changed
    expect(root.querySelector('.te-list .te-hint')!.textContent).toMatch(/saves no styles/);
    expect(button(root, 'Duplicate')).toBeUndefined();
    expect(drawn.mock.calls.length).toBeGreaterThan(0);
  });

  it('Style with a store: edit a style\'s look and an item, the type with changes is marked, Save writes it and registers it', async () => {
    const styleStore = memoryStyleStore([{ id: 'team', name: 'Team', extends: 'clean' }]);
    const { te, root } = mount({ styleStore });
    await te.ready;
    part(root, 'Style');
    [...root.querySelectorAll<HTMLElement>('.te-list .te-tname')].find((e) => e.textContent === 'Team')!.closest('button')!.click();
    await tick();
    openCard(root, 'look');
    const hd = root.querySelector<HTMLInputElement>('.te-f[data-dirty="look.handDrawn"] input')!;
    hd.value = '40';
    hd.dispatchEvent(new Event('input'));
    // a tile opens its fields; a field edit marks the type in the switcher
    root.querySelector<HTMLButtonElement>('.te-items .te-tile[data-kind="node"]')!.click();
    const radius = root.querySelector<HTMLInputElement>('.te-props .te-f[data-dirty="flowchart.node.radius"] input')!;
    radius.value = '3';
    radius.dispatchEvent(new Event('change'));
    await tick();
    expect(root.querySelector('.te-types button[data-value="flowchart"]')!.classList.contains('dirty')).toBe(true);
    expect(root.querySelector('.te-types button[data-value="sequence"]')!.classList.contains('dirty')).toBe(false);
    expect(te.draftTheme).toEqual((te as unknown as { lib: { files: { peek(): Map<string, { file: unknown }> } } }).lib.files.peek().get('default-light')!.file); // the theme is untouched
    root.querySelector<HTMLButtonElement>('.te-save')!.click();
    await tick();
    const saved = await styleStore.get('team');
    expect(saved).toMatchObject({ id: 'team', extends: 'clean', look: { handDrawn: 40 }, flowchart: { node: { radius: 3 } } });
    expect(te.ctx.themes.get('default-light', 'team').flowchart.node.radius).toBe(3);
  });

  it('Style: an invalid value is not saved and is shown on its field', async () => {
    const styleStore = memoryStyleStore([{ id: 'team', name: 'Team', extends: 'clean' }]);
    const { te, root } = mount({ styleStore, style: 'team' });
    await te.ready;
    part(root, 'Style');
    openCard(root, 'canvas');
    const pad = root.querySelector<HTMLInputElement>('.te-f[data-dirty="canvas.pad"] input')!;
    pad.value = '-5';
    pad.dispatchEvent(new Event('change'));
    root.querySelector<HTMLButtonElement>('.te-save')!.click();
    await tick();
    expect((await styleStore.get('team')).canvas).toBeUndefined();
    expect(root.querySelector('.te-f[data-dirty="canvas.pad"]')!.classList.contains('invalid')).toBe(true);
  });
});

