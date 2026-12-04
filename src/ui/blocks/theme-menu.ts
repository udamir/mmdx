// ThemeMenu (§5.2, §7.5): a popover with two columns. Themes: "Follow light / dark" first (ticked while nothing is
// picked; picking it clears the pick), then the themes of the chrome's light / dark appearance with the picked one
// ticked (a pick of the other appearance without a linked theme is listed too), and an optional "Edit theme…".
// Styles (when the host can set the diagram's style): every style with the diagram's ticked, and an optional
// "Edit style…". ↑ / ↓ move in a column, ← / → between the columns; on a narrow component the columns stack. The theme
// button is the view params' palette button with a caret, labelled with the theme currently drawn.
import { h, icon } from '../kit/h.js';
import { registerMessages } from '../../i18n.js';
import { I_chevronDown, I_palette } from '../kit/icons.js';
import { usable } from '../kit/focus.js';
import { BLOCK_MESSAGES_PANELS } from '../messages/blocks-panels.js';
import type { PopoverManager } from '../kit/popover.js';
import { defineBlock, read, Scope, type BlockHandle, type Translate, type Value } from './block.js';
import { menuItemEl, placeAtOpener, type MenuEntry } from './menu.js';

export interface ThemeInfo {
  id: string;
  name: string;
  appearance: 'light' | 'dark';
}

/** The Styles column: the styles, the diagram's (ticked) and what a pick does. */
export interface StyleMenu {
  styles: readonly { id: string; name: string }[];
  /** The style the diagram is drawn with. */
  current: string;
  onPick: (id: string) => void;
  /** "Edit style…" (shown only when given). */
  onEdit?: () => void;
}

export interface ThemeMenuProps {
  themes: readonly ThemeInfo[];
  /** The user's pick, or null while the theme follows the chrome scheme (read when the menu opens). */
  picked: Value<string | null>;
  /** The chrome's light / dark scheme: the themes of this appearance are listed (read when the menu opens). */
  mode: Value<'light' | 'dark'>;
  onPick: (id: string) => void;
  /** "Follow light / dark": clears the pick. */
  onFollow: () => void;
  /** "Edit theme…" (shown only when given). */
  onEdit?: () => void;
  /** The Styles column, or a function giving it (called when the menu opens); null or absent: the themes only. */
  style?: StyleMenu | null | (() => StyleMenu | null);
  t: Translate;
}

export const THEME_MENU_CSS = /* css */ `
.vp-btn { border: 0; background: none; height: 32px; padding: 0 6px 0 8px; display: flex; align-items: center; gap: 3px; border-radius: 8px; color: var(--mmdx-text); }
.vp-btn:hover:not(:disabled), .vp-btn[aria-expanded=true] { background: var(--mmdx-float-2); border-color: transparent; }
.vp-caret { color: var(--mmdx-muted); }
.mmdx-menu.mmdx-theme-menu { flex-direction: row; align-items: stretch; min-width: 0; }
.mmdx-theme-menu .tm-col { display: flex; flex-direction: column; min-width: 190px; max-height: min(70vh, 460px); overflow-y: auto; }
.mmdx-theme-menu .tm-col + .tm-col { border-left: 1px solid var(--mmdx-float-line); margin-left: 6px; padding-left: 6px; }
.mmdx-theme-menu.stacked { flex-direction: column; max-height: 70vh; overflow-y: auto; }
.mmdx-theme-menu.stacked .tm-col { max-height: none; overflow: visible; }
.mmdx-theme-menu.stacked .tm-col + .tm-col { border-left: 0; margin: 6px 0 0; padding: 6px 0 0; border-top: 1px solid var(--mmdx-float-line); }
`;

/** Below this width of the component the two columns stack. */
const STACK_BELOW = 460;

/** The Themes column's entries (built when the menu opens, so they show the current pick and appearance). */
export function themeMenuEntries(p: ThemeMenuProps): MenuEntry[] {
  registerMessages(BLOCK_MESSAGES_PANELS);
  const t = p.t;
  const picked = read(p.picked), mode = read(p.mode);
  const out: MenuEntry[] = [{ label: t('theme.follow'), checked: picked === null, run: () => p.onFollow() }];
  // the pick stays listed when it has no theme of this appearance to follow (it is still what is drawn)
  for (const th of p.themes) if (th.appearance === mode || th.id === picked) out.push({ label: th.name, checked: th.id === picked, run: () => p.onPick(th.id) });
  if (p.onEdit) {
    const edit = p.onEdit;
    out.push('sep', { label: t('theme.edit'), run: () => edit() });
  }
  return out;
}

/** The Styles column's entries. */
export function styleMenuEntries(s: StyleMenu, t: Translate): MenuEntry[] {
  registerMessages(BLOCK_MESSAGES_PANELS);
  const out: MenuEntry[] = s.styles.map((x) => ({ label: x.name, checked: x.id === s.current, run: () => s.onPick(x.id) }));
  if (s.onEdit) {
    const edit = s.onEdit;
    out.push('sep', { label: t('theme.editStyle'), run: () => edit() });
  }
  return out;
}

let uid = 0;

interface OpenThemeMenuOptions {
  props: ThemeMenuProps;
  popovers: PopoverManager;
  opener: HTMLElement;
  within?: Element;
  align?: 'right' | 'left';
  placement?: 'below' | 'above';
}

/** Opens the theme menu at its opener (opening it again from the same opener closes it). */
function openThemeMenu(o: OpenThemeMenuOptions): void {
  const { props: p, popovers, opener } = o;
  if (popovers.isOpenFor(opener)) {
    popovers.close();
    return;
  }
  registerMessages(BLOCK_MESSAGES_PANELS);
  const t = p.t;
  const style = (typeof p.style === 'function' ? p.style() : p.style) ?? null;
  const scope = new Scope();
  const close = (): void => popovers.close(true);
  const column = (heading: string, entries: readonly MenuEntry[], cls: string): HTMLElement => {
    const id = `mmdx-tm-${++uid}`;
    return h('div', { class: `tm-col ${cls}`, role: 'group', 'aria-labelledby': id },
      h('div', { class: 'mmdx-sect', id }, heading),
      ...entries.map((e) => (e === 'sep' ? h('hr', { role: 'separator' }) : 'section' in e ? h('div', { class: 'mmdx-sect', role: 'presentation' }, e.section) : menuItemEl(e, 'checked' in e && e.checked !== undefined, close, scope.signal))));
  };
  const cols = [column(read(p.mode) === 'dark' ? t('theme.dark') : t('theme.light'), themeMenuEntries(p), 'tm-themes')];
  if (style) cols.push(column(t('theme.styles'), styleMenuEntries(style, t), 'tm-styles'));
  const room = (o.within ?? opener.offsetParent)?.clientWidth ?? 0;
  const stacked = cols.length > 1 && room > 0 && room < STACK_BELOW;
  const el = h('div', { role: 'menu', class: `mmdx-menu mmdx-bmenu mmdx-theme-menu${stacked ? ' stacked' : ''}`, 'aria-label': t(style ? 'theme.menuStyle' : 'theme.menu') }, ...cols);

  // ↑ / ↓ / Home / End in a column (through both when they stack), ← / → to the same row of the other column; the
  // popover's own arrow keys leave a key handled here alone
  const itemsOf = (c: HTMLElement): HTMLElement[] => [...c.querySelectorAll<HTMLElement>('[role^=menuitem]')].filter(usable);
  scope.on(el, 'keydown', (ev) => {
    const k = ev.key;
    if (ev.altKey || ev.metaKey || ev.ctrlKey || ev.defaultPrevented) return;
    const target = ev.target as HTMLElement;
    const col = cols.find((c) => c.contains(target));
    if (!col) return;
    let to: HTMLElement | undefined;
    if (k === 'ArrowDown' || k === 'ArrowUp' || k === 'Home' || k === 'End') {
      const list = stacked ? cols.flatMap(itemsOf) : itemsOf(col);
      const n = list.length, i = list.indexOf(target);
      if (!n) return;
      to = k === 'Home' ? list[0] : k === 'End' ? list[n - 1] : list[(i + (k === 'ArrowDown' ? 1 : -1) + n) % n];
    } else if ((k === 'ArrowRight' || k === 'ArrowLeft') && !stacked && cols.length > 1) {
      const other = cols[(cols.indexOf(col) + (k === 'ArrowRight' ? 1 : -1) + cols.length) % cols.length]!;
      const list = itemsOf(other);
      to = list[Math.max(0, Math.min(itemsOf(col).indexOf(target), list.length - 1))];
    } else return;
    if (!to) return;
    ev.preventDefault();
    ev.stopPropagation();
    to.focus();
  });
  placeAtOpener(el, opener, o);
  popovers.open(el, opener, { onClose: () => scope.dispose() });
}

export interface ThemeButtonProps extends ThemeMenuProps {
  /** The theme currently drawn (the pick, or the scheme's default): the button's label names it. */
  shown: Value<string>;
  popovers: PopoverManager;
  within?: () => Element | undefined;
  align?: 'right' | 'left';
  placement?: 'below' | 'above';
}

export interface ThemeButtonHandle extends BlockHandle<ThemeButtonProps> {
  readonly el: HTMLButtonElement;
}

/** The palette button with a caret that opens the theme menu. */
export function createThemeButton(props: ThemeButtonProps): ThemeButtonHandle {
  registerMessages(BLOCK_MESSAGES_PANELS);
  return defineBlock(props, (p, scope) => {
    const caret = icon(I_chevronDown, 12);
    caret.setAttribute('class', 'mmdx-icon vp-caret');
    const el = h('button', { type: 'button', class: 'vp-btn mmdx-theme-btn', 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, icon(I_palette, 18), caret);
    // read when the menu opens: update({ t, popovers }) applies (B36)
    scope.on(el, 'click', () => {
      const within = p.within?.();
      openThemeMenu({ props: p, popovers: p.popovers, opener: el, ...(within ? { within } : {}), ...(p.align ? { align: p.align } : {}), ...(p.placement ? { placement: p.placement } : {}) });
    });
    const render = (): void => {
      const fx = scope.renew();
      const shown = p.shown;
      fx.effect(() => {
        const id = read(shown);
        const label = p.t('theme.current', { name: p.themes.find((x) => x.id === id)?.name ?? id });
        el.title = label;
        el.setAttribute('aria-label', label);
      });
    };
    return { el, render };
  });
}
