// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createThemeButton, styleMenuEntries, themeMenuEntries, type StyleMenu, type ThemeInfo } from '../../../src/ui/blocks/theme-menu.js';
import { h } from '../../../src/ui/kit/h.js';
import { createI18n } from '../../../src/i18n.js';
import { PopoverManager } from '../../../src/ui/kit/popover.js';
import { signal } from '../../../src/reactive/signal.js';

const t = createI18n().t;
const THEMES: ThemeInfo[] = [
  { id: 'default-light', name: 'Default Light', appearance: 'light' },
  { id: 'paper', name: 'Paper', appearance: 'light' },
  { id: 'default-dark', name: 'Default Dark', appearance: 'dark' },
];
const STYLES = [{ id: 'clean', name: 'Clean' }, { id: 'sketch', name: 'Sketch' }, { id: 'mermaid', name: 'Mermaid' }];

const shadowHost = (width = 0): { host: HTMLElement; root: ShadowRoot; pops: PopoverManager } => {
  const host = h('div');
  if (width) Object.defineProperty(host, 'clientWidth', { value: width });
  document.body.append(host);
  const root = host.attachShadow({ mode: 'open' });
  return { host, root, pops: new PopoverManager(root) };
};
const labels = (entries: ReturnType<typeof themeMenuEntries>): { label: string; checked?: boolean }[] =>
  entries.filter((e) => typeof e === 'object' && 'label' in e) as { label: string; checked?: boolean }[];
const key = (el: Element, k: string): void => void el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, composed: true, cancelable: true }));

afterEach(() => document.body.replaceChildren());

describe('themeMenuEntries', () => {
  it('Follow first (ticked while nothing is picked), then the themes of the mode only, then Edit theme', () => {
    const entries = themeMenuEntries({ themes: THEMES, picked: null, mode: 'light', onPick: vi.fn(), onFollow: vi.fn(), onEdit: vi.fn(), t });
    const items = labels(entries);
    expect(items.map((x) => x.label)).toEqual(['Follow light / dark', 'Default Light', 'Paper', 'Edit theme…']);
    expect(items[0]).toMatchObject({ checked: true });
    expect(items.slice(1, 3).every((x) => x.checked === false)).toBe(true);
    expect(items.at(-1)?.checked).toBeUndefined();
    expect(entries.some((e) => typeof e === 'object' && 'section' in e)).toBe(false);
    expect(labels(themeMenuEntries({ themes: THEMES, picked: null, mode: 'dark', onPick: vi.fn(), onFollow: vi.fn(), t })).map((x) => x.label))
      .toEqual(['Follow light / dark', 'Default Dark']);
  });

  it('picked and mode can be signals, read when the entries are built', () => {
    const picked = signal<string | null>(null);
    const mode = signal<'light' | 'dark'>('light');
    const build = (): { label: string; checked?: boolean }[] => labels(themeMenuEntries({ themes: THEMES, picked, mode, onPick: vi.fn(), onFollow: vi.fn(), t }));
    expect(build().filter((x) => x.checked).map((x) => x.label)).toEqual(['Follow light / dark']);
    mode.set('dark');
    picked.set('default-dark');
    expect(build().filter((x) => x.checked).map((x) => x.label)).toEqual(['Default Dark']);
    expect(build().some((x) => x.label === 'Paper')).toBe(false);
  });

  it('a pick of the other appearance (no linked theme to follow) stays listed and ticked; no Edit entry without onEdit', () => {
    const items = labels(themeMenuEntries({ themes: THEMES, picked: 'paper', mode: 'dark', onPick: vi.fn(), onFollow: vi.fn(), t }));
    expect(items.map((x) => x.label)).toEqual(['Follow light / dark', 'Paper', 'Default Dark']);
    expect(items.filter((x) => x.checked).map((x) => x.label)).toEqual(['Paper']);
  });
});

describe('styleMenuEntries', () => {
  it('every style with the current one ticked, then Edit style when given', () => {
    const onPick = vi.fn();
    const s: StyleMenu = { styles: STYLES, current: 'sketch', onPick, onEdit: vi.fn() };
    const items = labels(styleMenuEntries(s, t));
    expect(items.map((x) => x.label)).toEqual(['Clean', 'Sketch', 'Mermaid', 'Edit style…']);
    expect(items.filter((x) => x.checked).map((x) => x.label)).toEqual(['Sketch']);
    (styleMenuEntries(s, t)[2] as { run(): void }).run();
    expect(onPick).toHaveBeenCalledWith('mermaid');
    expect(labels(styleMenuEntries({ styles: STYLES, current: 'clean', onPick }, t)).some((x) => x.label === 'Edit style…')).toBe(false);
  });
});

describe('createThemeButton', () => {
  it('labels with the shown theme, follows the signal, opens the menu with the current pick', () => {
    const { host, root, pops } = shadowHost();
    const shown = signal('default-light');
    const picked = signal<string | null>(null);
    const onPick = vi.fn((id: string) => {
      picked.set(id);
      shown.set(id);
    });
    const btn = createThemeButton({ themes: THEMES, picked, shown, mode: 'light', onPick, onFollow: () => picked.set(null), popovers: pops, within: () => host, t });
    root.append(btn.el);
    expect(btn.el.classList.contains('vp-btn')).toBe(true);
    expect(btn.el.querySelector('.vp-caret')).not.toBeNull();
    expect(btn.el.getAttribute('aria-label')).toBe('Diagram theme: Default Light');
    expect(btn.el.title).toBe('Diagram theme: Default Light');
    expect(btn.el.getAttribute('aria-haspopup')).toBe('menu');
    btn.el.click();
    expect(btn.el.getAttribute('aria-expanded')).toBe('true');
    const menu = root.querySelector('[role=menu]')!;
    expect(menu.getAttribute('aria-label')).toBe('Diagram theme');
    // the themes only: one column, headed by the appearance
    expect(menu.querySelectorAll('[role=group]')).toHaveLength(1);
    const group = menu.querySelector('[role=group]')!;
    expect(root.getElementById(group.getAttribute('aria-labelledby')!)?.textContent).toBe('Light themes');
    expect(root.querySelector('[role=menuitemradio]')?.getAttribute('aria-checked')).toBe('true'); // Follow
    [...root.querySelectorAll<HTMLElement>('[role=menuitemradio]')][2]!.click();
    expect(onPick).toHaveBeenCalledWith('paper');
    expect(pops.isOpen).toBe(false);
    expect(btn.el.getAttribute('aria-label')).toBe('Diagram theme: Paper');
    btn.el.click();
    const checked = [...root.querySelectorAll('[role=menuitemradio][aria-checked=true]')].map((x) => x.textContent);
    expect(checked).toEqual(['✓Paper']);
    btn.el.click(); // a second click closes it
    expect(pops.isOpen).toBe(false);
  });

  it('a Styles column beside the themes when the host gives one: picks, keys between the columns, Esc', async () => {
    const { host, root, pops } = shadowHost();
    const onStyle = vi.fn();
    const onEditStyle = vi.fn();
    const style = vi.fn((): StyleMenu => ({ styles: STYLES, current: 'sketch', onPick: onStyle, onEdit: onEditStyle }));
    const btn = createThemeButton({ themes: THEMES, picked: 'default-dark', shown: 'default-dark', mode: 'dark', onPick: vi.fn(), onFollow: vi.fn(), onEdit: vi.fn(), style, popovers: pops, within: () => host, t });
    root.append(btn.el);
    expect(style).not.toHaveBeenCalled(); // read when the menu opens
    btn.el.click();
    const menu = root.querySelector<HTMLElement>('[role=menu]')!;
    expect(menu.getAttribute('aria-label')).toBe('Diagram theme and style');
    expect(menu.classList.contains('stacked')).toBe(false);
    const [themes, styles] = [...menu.querySelectorAll<HTMLElement>('[role=group]')];
    const head = (g: HTMLElement): string | undefined => root.getElementById(g.getAttribute('aria-labelledby')!)?.textContent ?? undefined;
    expect(head(themes!)).toBe('Dark themes');
    expect(head(styles!)).toBe('Styles');
    const items = (g: HTMLElement): HTMLElement[] => [...g.querySelectorAll<HTMLElement>('[role^=menuitem]')];
    expect(items(themes!).map((x) => x.textContent)).toEqual(['Follow light / dark', '✓Default Dark', 'Edit theme…']);
    expect(items(styles!).map((x) => x.textContent)).toEqual(['Clean', '✓Sketch', 'Mermaid', 'Edit style…']);
    // ↓ moves in the column (wrapping), → to the same row of the styles, ← back
    await Promise.resolve();
    expect(root.activeElement).toBe(items(themes!)[0]);
    key(items(themes!)[0]!, 'ArrowDown');
    expect(root.activeElement).toBe(items(themes!)[1]);
    key(items(themes!)[1]!, 'ArrowRight');
    expect(root.activeElement).toBe(items(styles!)[1]);
    key(items(styles!)[1]!, 'End');
    expect(root.activeElement).toBe(items(styles!)[3]);
    key(items(styles!)[3]!, 'ArrowDown');
    expect(root.activeElement).toBe(items(styles!)[0]);
    key(items(styles!)[0]!, 'ArrowLeft');
    expect(root.activeElement).toBe(items(themes!)[0]);
    key(items(themes!)[0]!, 'ArrowUp');
    expect(root.activeElement).toBe(items(themes!)[2]);
    key(items(themes!)[2]!, 'Escape');
    expect(pops.isOpen).toBe(false);
    expect(root.activeElement).toBe(btn.el);
    // a style pick and Edit style
    btn.el.click();
    items(root.querySelector<HTMLElement>('.tm-styles')!)[2]!.click();
    expect(onStyle).toHaveBeenCalledWith('mermaid');
    expect(pops.isOpen).toBe(false);
    btn.el.click();
    items(root.querySelector<HTMLElement>('.tm-styles')!)[3]!.click();
    expect(onEditStyle).toHaveBeenCalled();
    // a host that cannot set the style now gives null: the themes only
    style.mockReturnValueOnce(null as unknown as StyleMenu);
    btn.el.click();
    expect(root.querySelectorAll('[role=group]')).toHaveLength(1);
    pops.close();
  });

  it('on a narrow component the columns stack, and ↓ / ↑ run through both', () => {
    const { host, root, pops } = shadowHost(360);
    const btn = createThemeButton({ themes: THEMES, picked: null, shown: 'default-light', mode: 'light', onPick: vi.fn(), onFollow: vi.fn(), style: { styles: STYLES, current: 'clean', onPick: vi.fn() }, popovers: pops, within: () => host, t });
    root.append(btn.el);
    btn.el.click();
    const menu = root.querySelector<HTMLElement>('[role=menu]')!;
    expect(menu.classList.contains('stacked')).toBe(true);
    const all = [...menu.querySelectorAll<HTMLElement>('[role^=menuitem]')];
    expect(all.map((x) => x.textContent)).toEqual(['✓Follow light / dark', 'Default Light', 'Paper', '✓Clean', 'Sketch', 'Mermaid']);
    all[2]!.focus();
    key(all[2]!, 'ArrowDown');
    expect(root.activeElement).toBe(all[3]);
    key(all[3]!, 'ArrowRight'); // no columns side by side: ← / → do nothing
    expect(root.activeElement).toBe(all[3]);
    pops.close();
  });

  it('destroy() stops following the signal and detaches the menu', () => {
    const { root, pops } = shadowHost();
    const shown = signal('paper');
    const btn = createThemeButton({ themes: THEMES, picked: null, shown, mode: 'light', onPick: vi.fn(), onFollow: vi.fn(), popovers: pops, t });
    root.append(btn.el);
    const el = btn.el;
    btn.destroy();
    shown.set('default-dark');
    expect(el.getAttribute('aria-label')).toBe('Diagram theme: Paper');
    expect(el.isConnected).toBe(false);
    el.click();
    expect(pops.isOpen).toBe(false);
  });
});
