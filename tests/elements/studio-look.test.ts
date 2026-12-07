// @vitest-environment jsdom
// The studio's theme and style dialog: one toolbar button opens one dialog with the theme editor and the style editor
// under two tabs (a tablist in its header); switching tabs keeps each draft and its undo history; ⌘S saves the active
// tab; closing with unsaved changes in either asks once, listing them; the entry points open the right tab.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStorage } from '../../src/adapters/storage.js';
import { DiagramStudio } from '../../src/elements/studio.js';
import type { LookDialog, LookTab } from '../../src/theme-editor/look-dialog.js';

beforeAll(() => {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe(): void {} disconnect(): void {} };
});

const tick = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
const wait = async (f: () => unknown, ms = 4000): Promise<void> => {
  const t0 = Date.now();
  while (!f()) {
    if (Date.now() - t0 > ms) throw new Error('timed out');
    await tick(20);
  }
};

const studios: DiagramStudio[] = [];
afterEach(() => {
  for (const s of studios.splice(0)) s.destroy();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

interface Studio {
  studio: DiagramStudio;
  root: ShadowRoot;
  look: () => LookDialog | null;
  openLook: (tab: LookTab) => Promise<void>;
}

async function mount(): Promise<Studio> {
  const host = document.createElement('div');
  document.body.append(host);
  const studio = new DiagramStudio(host, { persist: [], storage: memoryStorage() });
  studios.push(studio);
  await wait(() => studio.editor?.getSource().startsWith('flowchart'));
  const s = studio as unknown as { look: LookDialog | null; openLook(tab: LookTab): Promise<void> };
  return { studio, root: host.shadowRoot!, look: () => s.look, openLook: (tab) => s.openLook(tab) };
}

/** The dialog's shadow root, once it is open and both editors are loaded. */
async function opened(s: Studio): Promise<ShadowRoot> {
  await wait(() => s.look());
  await s.look()!.ready;
  return s.root.querySelector('.look')!.shadowRoot!;
}

const tabs = (lr: ShadowRoot): HTMLButtonElement[] => [...lr.querySelectorAll<HTMLButtonElement>('.lk-tabs [role=tab]')];
const tab = (lr: ShadowRoot, v: LookTab): HTMLButtonElement => lr.querySelector<HTMLButtonElement>(`.lk-tabs [data-tab="${v}"]`)!;
/** An editor's shadow root (both stay mounted). */
const editor = (lr: ShadowRoot, v: LookTab): ShadowRoot => lr.querySelector(`[role=tabpanel][id^="lk-panel-${v}"] .lk-ed`)!.shadowRoot!;
const button = (root: ParentNode, text: string): HTMLButtonElement => [...root.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === text)!;
const key = (target: EventTarget, k: string, code: string, shift = false): void =>
  void target.dispatchEvent(new KeyboardEvent('keydown', { key: k, code, ctrlKey: k !== 'Escape', metaKey: k !== 'Escape', shiftKey: shift, bubbles: true, composed: true, cancelable: true }));

/** An edit in the theme editor: the blue accent. */
function editTheme(lr: ShadowRoot, value = '#cc0077'): void {
  const input = editor(lr, 'theme').querySelector<HTMLInputElement>('.ed-acc[data-swatch="blue"] input[type=color]')!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
}
/** An edit in the style editor: the hand-drawn slider. */
function editStyle(lr: ShadowRoot): void {
  const input = editor(lr, 'style').querySelector<HTMLInputElement>('input[type=range]')!;
  input.value = input.max || '100';
  input.dispatchEvent(new Event('input'));
}

describe('studio: the theme and style dialog', () => {
  beforeEach(() => vi.stubGlobal('fetch', async () => new Response('', { status: 404 })));

  it('one toolbar button opens one dialog on the Theme tab: two tabs in its header, a tablist linked to its panels', async () => {
    const s = await mount();
    const top = [...s.root.querySelectorAll('header.top button')].map((b) => b.textContent);
    expect(top).toContain('Theme & style');
    expect(top).not.toContain('Edit theme');
    expect(top).not.toContain('Edit style');
    button(s.root, 'Theme & style').click();
    const lr = await opened(s);
    expect(s.root.querySelectorAll('.look')).toHaveLength(1);
    const dlg = lr.querySelector('[role=dialog]')!;
    expect(dlg.getAttribute('aria-modal')).toBe('true');
    expect(dlg.getAttribute('aria-label')).toBe('Theme and style');
    // the tabs in place of a title, then the active editor's tools and the close button
    const head = lr.querySelector('.lk-head')!;
    expect(head.querySelector('[role=tablist]')!.getAttribute('aria-label')).toBe('Theme and style');
    expect(tabs(lr).map((b) => [b.textContent, b.getAttribute('aria-selected'), b.tabIndex])).toEqual([['Theme', 'true', 0], ['Style', 'false', -1]]);
    for (const b of tabs(lr)) {
      const panel = lr.getElementById(b.getAttribute('aria-controls')!)!;
      expect(panel.getAttribute('role')).toBe('tabpanel');
      expect(panel.getAttribute('aria-labelledby')).toBe(b.id);
      expect(panel.hidden).toBe(b.getAttribute('aria-selected') !== 'true');
    }
    // the editors are embedded: no header (title, ×) of their own; their tools are in the dialog's header
    expect(editor(lr, 'theme').querySelector('.ed-head')).toBeNull();
    expect(editor(lr, 'style').querySelector('.ed-head')).toBeNull();
    const tools = [...head.querySelectorAll<HTMLElement>('.lk-tools')];
    expect(tools.map((t) => t.hidden)).toEqual([false, true]);
    // the theme editor opens a new draft (stock Mermaid's colours when the site ships them, here Default Light), the
    // style editor one with stock Mermaid's look; Use theme / Use style sit in the same place among their tools
    expect(s.look()!.theme.startedFrom).toBe('default-light');
    expect(tools[0]!.querySelector('.ed-status')!.textContent).toBe('New, from Default Light');
    expect(s.look()!.style.startedFrom).toBe('mermaid');
    expect(tools[1]!.querySelector('.ed-status')!.textContent).toBe('New, from Mermaid');
    expect(tools.map((t) => [...t.children].map((c) => c.className))).toEqual([
      ['ed-ro', 'ed-status', 'ed-use', 'ed-menu'], ['ed-ro', 'ed-status', 'ed-use', 'ed-menu'],
    ]);
    expect(tools.map((t) => t.querySelector('.ed-use')!.textContent)).toEqual(['Use theme', 'Use style']);
    // both editors have their pages under the dialog's header
    expect(editor(lr, 'theme').querySelector('.ed-top [role=tablist]')!.textContent).toBe('ColoursAll colours');
    expect(editor(lr, 'style').querySelector('.ed-top [role=tablist]')).not.toBeNull();
    expect(head.querySelector('.ed-close')).not.toBeNull();
    // each editor keeps its footer (Save)
    expect(button(editor(lr, 'theme'), 'Save')).toBeDefined();
    expect(button(editor(lr, 'style'), 'Save')).toBeDefined();
  });

  it('the entry points open the right tab; asked again while open, the dialog switches tabs (still one dialog)', async () => {
    const s = await mount();
    void s.openLook('style');
    let lr = await opened(s);
    expect(s.look()!.current).toBe('style');
    expect(tab(lr, 'style').getAttribute('aria-selected')).toBe('true');
    // the editor's mmdx-edit-themes (its theme menu's Edit theme… / Edit style…): that tab of the same dialog
    const ed = s.root.querySelector('mmdx-editor')!;
    expect((ed as unknown as { features?: { editThemes?: boolean } }).features?.editThemes).toBe(true);
    ed.dispatchEvent(new CustomEvent('mmdx-edit-themes', { detail: { tab: 'theme' }, bubbles: true, composed: true }));
    await tick();
    expect(s.look()!.current).toBe('theme');
    expect(s.root.querySelectorAll('.look')).toHaveLength(1);
    ed.dispatchEvent(new CustomEvent('mmdx-edit-themes', { detail: { tab: 'style' }, bubbles: true, composed: true }));
    await tick();
    expect(s.look()!.current).toBe('style');
    ed.dispatchEvent(new CustomEvent('mmdx-edit-themes', { detail: { tab: 'theme' }, bubbles: true, composed: true }));
    await tick();
    expect(s.look()!.current).toBe('theme');
    await s.openLook('style');
    expect(s.look()!.current).toBe('style');
    // closed and opened again: on the tab asked for
    expect(await s.look()!.close()).toBe(true);
    expect(s.root.querySelector('.look')).toBeNull();
    void s.openLook('theme');
    lr = await opened(s);
    expect(s.look()!.current).toBe('theme');
  });

  it('the arrow keys move between the tabs; switching keeps each draft and its undo history', async () => {
    const s = await mount();
    void s.openLook('theme');
    const lr = await opened(s);
    const look = s.look()!;
    editTheme(lr);
    expect(look.theme.dirty).toBe(true);
    expect(tab(lr, 'theme').classList.contains('dirty')).toBe(true);
    tab(lr, 'theme').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, composed: true, cancelable: true }));
    expect(look.current).toBe('style');
    expect(tab(lr, 'style').getAttribute('aria-selected')).toBe('true');
    expect([...lr.querySelectorAll<HTMLElement>('.lk-tools')].map((t) => t.hidden)).toEqual([true, false]);
    editStyle(lr);
    expect(look.style.dirty).toBe(true);
    tab(lr, 'style').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, composed: true, cancelable: true }));
    expect(look.current).toBe('theme');
    // both drafts kept
    expect(editor(lr, 'theme').querySelector<HTMLInputElement>('.ed-acc[data-swatch="blue"] input[type=color]')!.value).toBe('#cc0077');
    expect(look.theme.dirty && look.style.dirty).toBe(true);
    expect(lr.querySelector('.lk-tools:not([hidden]) .ed-status')!.textContent).toBe('Unsaved changes');
    // undo per editor: ⌘Z on the Theme tab undoes the theme's edit only
    key(tab(lr, 'theme'), 'z', 'KeyZ');
    expect(look.theme.dirty).toBe(false);
    expect(look.style.dirty).toBe(true);
    key(tab(lr, 'theme'), 'z', 'KeyZ', true);
    expect(look.theme.dirty).toBe(true);
  });

  it('⌘S saves the active tab only; a saved theme shows in the Style tab\'s preview strip', async () => {
    const s = await mount();
    void s.openLook('theme');
    const lr = await opened(s);
    const look = s.look()!;
    editTheme(lr);
    look.select('style');
    editStyle(lr);
    look.select('theme');
    const saved = vi.fn();
    s.root.querySelector('.look')!.addEventListener('mmdx-theme-saved', saved);
    s.root.querySelector('.look')!.addEventListener('mmdx-style-saved', saved);
    key(tab(lr, 'theme'), 's', 'KeyS');
    await wait(() => !look.theme.dirty);
    expect(saved).toHaveBeenCalledTimes(1);
    expect(look.style.dirty).toBe(true);
    await wait(() => [...editor(lr, 'style').querySelectorAll('.ed-thumb .ed-cap')].some((c) => c.textContent === 'My theme'));
    // ⌘S inside the style editor saves the style
    look.select('style');
    key(editor(lr, 'style').querySelector('input[type=range]')!, 's', 'KeyS');
    await wait(() => !look.style.dirty);
    expect(saved).toHaveBeenCalledTimes(2);
    await wait(() => [...editor(lr, 'theme').querySelectorAll('.ed-thumb .ed-cap')].some((c) => c.textContent === 'My style'));
  });

  it('closing with unsaved changes in either editor asks once, listing them', async () => {
    const s = await mount();
    void s.openLook('theme');
    const lr = await opened(s);
    const look = s.look()!;
    // nothing changed: Esc closes at once
    key(tab(lr, 'theme'), 'Escape', 'Escape');
    await tick();
    expect(s.root.querySelector('.look')).toBeNull();

    void s.openLook('theme');
    const lr2 = await opened(s);
    const look2 = s.look()!;
    expect(look2).not.toBe(look);
    look2.select('style');
    editStyle(lr2);
    look2.select('theme');
    // only the style has changes: Esc on the Theme tab lists the style
    key(tab(lr2, 'theme'), 'Escape', 'Escape');
    await tick();
    let dlg = lr2.querySelector('.mmdx-dialog')!;
    expect(dlg.querySelector('h2')!.textContent).toBe('Unsaved changes');
    expect([...dlg.querySelectorAll('li')].map((l) => l.textContent)).toEqual(['Style "My style"']);
    button(dlg, 'Cancel').click();
    await tick();
    expect(s.root.querySelector('.look')).not.toBeNull();
    // both: the × asks once, listing both; Save saves both and closes
    editTheme(lr2);
    lr2.querySelector<HTMLButtonElement>('.lk-head .ed-close')!.click();
    await tick();
    dlg = lr2.querySelector('.mmdx-dialog')!;
    expect([...dlg.querySelectorAll('li')].map((l) => l.textContent)).toEqual(['Theme "My theme"', 'Style "My style"']);
    expect(lr2.querySelectorAll('.mmdx-dialog')).toHaveLength(1);
    button(dlg, 'Save').click();
    await wait(() => !s.root.querySelector('.look'));
    expect(s.look()).toBeNull();
  });

  it('Don\'t save closes and drops both drafts', async () => {
    const s = await mount();
    void s.openLook('style');
    const lr = await opened(s);
    editStyle(lr);
    s.look()!.select('theme');
    editTheme(lr);
    const closing = s.look()!.close();
    await tick();
    button(lr.querySelector('.mmdx-dialog')!, "Don't save").click();
    expect(await closing).toBe(true);
    expect(s.root.querySelector('.look')).toBeNull();
    void s.openLook('theme');
    await opened(s);
    expect(s.look()!.dirty).toBe(false);
  });
});
