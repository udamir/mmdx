// Menu and MenuButton (§5.2): an ARIA menu with sections, ticks (menuitemradio), separators, disabled items and a
// shortcut column, opened through the host's PopoverManager (one popover at a time, Esc / outside click closes, arrow
// keys move, focus returns to the opener) and positioned against its opener, or at a point (a context menu), inside
// the host element.
import { h } from '../kit/h.js';
import type { PopoverManager } from '../kit/popover.js';
import { formatKeys } from '../kit/keys.js';
import { ariaKeys, defineBlock, Scope, type BlockHandle } from './block.js';

export interface MenuItem {
  label: string;
  title?: string;
  /** A radio item: ticked when true (`menuitemradio`, `aria-checked`). */
  checked?: boolean;
  disabled?: boolean;
  /** Extra class on the item. */
  class?: string;
  /** Its shortcut (registry form, e.g. `mod+v`), shown at the end of the item. */
  keys?: string;
  run: () => void;
}
export type MenuEntry = MenuItem | { section: string } | 'sep';

export interface MenuProps {
  label: string;
  entries: readonly MenuEntry[];
  class?: string;
  /** Called after an item ran (the opener closes the popover here). */
  onPick?: (item: MenuItem) => void;
  /** `part` of the menu (default none). */
  part?: string;
}

export const MENU_CSS = /* css */ `
.mmdx-menu.mmdx-bmenu { min-width: 210px; padding: 6px; background: var(--mmdx-float); border: 1px solid var(--mmdx-float-line); border-radius: 12px; box-shadow: var(--mmdx-shadow-card); }
.mmdx-bmenu .mmdx-sect { padding: 6px 8px 3px; }
.mmdx-bmenu [role^=menuitem] { color: var(--mmdx-text); border-radius: 7px; padding: 6px 8px; }
.mmdx-bmenu [role^=menuitem]:hover:not(:disabled), .mmdx-bmenu [role^=menuitem]:focus-visible { background: var(--mmdx-float-2); }
.mmdx-bmenu [aria-checked=true] { color: var(--mmdx-accent); font-weight: 600; }
.mmdx-bmenu .mmdx-check { width: 14px; display: inline-block; flex: none; }
.mmdx-bmenu .mmdx-menu-label { flex: 1; }
.mmdx-bmenu kbd { border: 0; background: none; padding: 0 0 0 12px; color: var(--mmdx-muted); font: inherit; font-size: 11px; }
.mmdx-bmenu hr { border: 0; border-top: 1px solid var(--mmdx-float-line); margin: 5px 2px; width: auto; align-self: stretch; }
`;

/**
 * One item of a menu: a `menuitem`, or a `menuitemradio` with its tick when `checked` is given (`radio`: the menu has
 * ticks, so every item keeps the tick column). `before` runs ahead of the item's `run` (the opener closes here).
 */
export function menuItemEl(e: MenuItem, radio: boolean, before: () => void, signal: AbortSignal): HTMLButtonElement {
  const item = h('button', { type: 'button', role: e.checked !== undefined ? 'menuitemradio' : 'menuitem', title: e.title ?? '', tabindex: '-1', disabled: !!e.disabled, class: e.class ?? '' },
    radio ? h('span', { class: 'mmdx-check', 'aria-hidden': 'true' }, e.checked ? '✓' : '') : null, h('span', { class: 'mmdx-menu-label' }, e.label),
    e.keys ? h('kbd', { 'aria-hidden': 'true' }, formatKeys(e.keys)) : null);
  if (e.checked !== undefined) item.setAttribute('aria-checked', String(e.checked));
  if (e.keys) item.setAttribute('aria-keyshortcuts', ariaKeys(e.keys));
  item.addEventListener('click', () => {
    before();
    e.run();
  }, { signal });
  return item;
}

export function createMenu(props: MenuProps): BlockHandle<MenuProps> {
  return defineBlock(props, (p, scope) => {
    const el = h('div', { role: 'menu' });
    const render = (): void => {
      const fx = scope.renew();
      el.className = ['mmdx-menu', 'mmdx-bmenu', p.class].filter(Boolean).join(' ');
      el.setAttribute('aria-label', p.label);
      if (p.part) el.setAttribute('part', p.part);
      else el.removeAttribute('part');
      const radio = p.entries.some((e) => typeof e === 'object' && 'checked' in e && e.checked !== undefined);
      el.replaceChildren(...p.entries.map((e) => {
        if (e === 'sep') return h('hr', { role: 'separator' });
        if ('section' in e) return h('div', { class: 'mmdx-sect', role: 'presentation' }, e.section);
        return menuItemEl(e, radio, () => p.onPick?.(e), fx.signal);
      }));
    };
    return { el, render };
  });
}

export interface OpenMenuOptions {
  popovers: PopoverManager;
  /** The button the menu belongs to (focus returns to it); null for a menu opened at a point. */
  opener: HTMLElement | null;
  label: string;
  entries: readonly MenuEntry[];
  /**
   * The positioned element the menu is placed in (the component's host); default: the opener's offset parent. A menu
   * opened `at` a point is placed inside it.
   */
  within?: Element;
  /** Opens at this point (client coordinates, e.g. a right-click), kept inside `within`, instead of at the opener. */
  at?: { clientX: number; clientY: number };
  /** After the menu closed (picked, Esc, outside click). */
  onClose?: () => void;
  /** Aligns the menu's right edge (default) or left edge with the opener's. */
  align?: 'right' | 'left';
  /** Opens below (default) or above the opener. */
  placement?: 'below' | 'above';
  class?: string;
}

/**
 * Opens a menu under (or above) `opener`; picking an item closes it and returns the focus to the opener. Opening it
 * again from the same opener closes it (nothing is built then).
 */
export function openMenu(o: OpenMenuOptions): void {
  const opener = o.opener;
  if (opener && o.popovers.isOpenFor(opener)) {
    o.popovers.close();
    return;
  }
  const menu = createMenu({ label: o.label, entries: o.entries, ...(o.class ? { class: o.class } : {}), onPick: () => o.popovers.close(true) });
  const onClose = (): void => {
    menu.destroy();
    o.onClose?.();
  };
  const at = o.at, within = o.within;
  if (at && within) {
    // a context menu: at the point, kept inside the container (measured once it is in place)
    within.append(menu.el);
    o.popovers.open(menu.el, opener, { onClose });
    const box = within.getBoundingClientRect();
    menu.el.style.left = `${Math.max(0, Math.min(at.clientX - box.left, box.width - menu.el.offsetWidth - 8))}px`;
    menu.el.style.top = `${Math.max(0, Math.min(at.clientY - box.top, box.height - menu.el.offsetHeight - 8))}px`;
    return;
  }
  if (!opener) return;
  placeAtOpener(menu.el, opener, o);
  o.popovers.open(menu.el, opener, { onClose });
}

/** Places a popover below (or above) its opener, its right (or left) edge aligned with the opener's, inside `within`. */
export function placeAtOpener(el: HTMLElement, opener: HTMLElement, o: Pick<OpenMenuOptions, 'within' | 'align' | 'placement'>): void {
  const box = (o.within ?? opener.offsetParent ?? opener.parentElement)?.getBoundingClientRect();
  const r = opener.getBoundingClientRect();
  if (!box) return;
  if ((o.placement ?? 'below') === 'below') el.style.top = `${Math.round(r.bottom - box.top + 6)}px`;
  else el.style.bottom = `${Math.round(box.bottom - r.top + 6)}px`;
  if ((o.align ?? 'right') === 'right') el.style.right = `${Math.max(8, Math.round(box.right - r.right))}px`;
  else el.style.left = `${Math.max(8, Math.round(r.left - box.left))}px`;
}

export interface MenuButtonProps {
  /** The button (an IconButton's element, or any button). */
  button: HTMLButtonElement;
  popovers: PopoverManager;
  label: string;
  /** Built when the menu opens (so it reflects the current state). */
  entries: () => readonly MenuEntry[];
  within?: () => Element | undefined;
  align?: 'right' | 'left';
  placement?: 'below' | 'above';
  class?: string;
}

/** Wires a button to open a menu (`aria-haspopup`, `aria-expanded`). Returns a cleanup. */
export function attachMenu(p: MenuButtonProps): () => void {
  const scope = new Scope();
  p.button.setAttribute('aria-haspopup', 'menu');
  p.button.setAttribute('aria-expanded', 'false');
  scope.on(p.button, 'click', () => {
    // a second click closes it (the entries are not built for nothing)
    if (p.popovers.isOpenFor(p.button)) {
      p.popovers.close();
      return;
    }
    const within = p.within?.();
    openMenu({
      popovers: p.popovers, opener: p.button, label: p.label, entries: p.entries(),
      ...(within ? { within } : {}), ...(p.align ? { align: p.align } : {}), ...(p.placement ? { placement: p.placement } : {}), ...(p.class ? { class: p.class } : {}),
    });
  });
  return () => scope.dispose();
}
