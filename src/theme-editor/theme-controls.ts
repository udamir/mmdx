// The theme editor's left column, one page at a time. Colours: the theme's name, the appearance and the linked theme,
// the four base colours and the six accents (each with its derived pale fill). All colours: the role colours and every
// named colour — picking one pins it. Built from the editor's state; `live` callbacks keep the derived colours and the
// contrast in step with each edit without rebuilding the column.
import { ACCENT_SWATCHES, BASE_SWATCHES, toHex, type SwatchKey, type ThemeModel } from '../core/theme/theme-model.js';
import { PALETTE_ROLES } from '../core/theme/types.js';
import type { Translate } from '../ui/blocks/block.js';
import { h } from '../ui/kit/h.js';
import { chip, field, heading, row, seg, select, type SelectOption } from './controls.js';
import type { ThemeLibrary } from './library.js';

/** What the theme editor edits (and its undo history snapshots). */
export interface ThemeState {
  name: string;
  counterpart: string;
  model: ThemeModel;
}

/** The theme editor's pages: the colours the theme is made from, and every named colour. */
export type ThemePage = 'colours' | 'all';
export const THEME_PAGES: readonly ThemePage[] = ['colours', 'all'];

export interface ThemeControlsEnv {
  t: Translate;
  lib: ThemeLibrary;
  /** The saved theme edited in place (it is not offered as its own linked theme). */
  editId: string | null;
  state: ThemeState;
  /** The full palette now. */
  palette(): Readonly<Record<string, string>>;
  canEdit: boolean;
  page: ThemePage;
  /** Changes the state (one undo step per burst); `rebuild`: the column is built again after it. */
  edit(f: (s: ThemeState) => void, rebuild?: boolean): void;
  /** Registers what follows each edit. */
  live(f: () => void): void;
}

/** The left column of the page. */
export function themeControls(env: ThemeControlsEnv): HTMLElement[] {
  return env.page === 'all' ? allPage(env) : coloursPage(env);
}

/** Colours: the name, the appearance and the linked theme, the base colours and the accents. */
function coloursPage(env: ThemeControlsEnv): HTMLElement[] {
  const { t, lib, state } = env;
  const reg = lib.reg.peek();
  const name = h('input', { type: 'text', class: 'ed-name' });
  name.value = state.name;
  name.addEventListener('input', () => env.edit((s) => void (s.name = name.value)));
  name.addEventListener('change', () => {
    if (!name.value.trim()) env.edit((s) => void (s.name = t('te.nameDefault')), true);
  });

  // appearance: a label for the theme pickers; the linked theme is shown instead when the UI switches light / dark
  const ap = state.model.appearance;
  const appearance = seg(t('te.appearance'), [['light', t('te.light')], ['dark', t('te.dark')]], ap, (v) => env.edit((s) => void (s.model.appearance = v), true));
  const others = [...lib.files.peek()].filter(([id]) => id !== env.editId && (reg.has(id) && reg.merged(id)?.appearance === 'dark' ? 'dark' : 'light') !== ap);
  const linkOpts: SelectOption[] = [['', t('te.counterpartNone')], ...others.map(([id, e]) => [id, e.file.name || id] as const)];
  if (state.counterpart && !others.some(([id]) => id === state.counterpart)) linkOpts.push([state.counterpart, state.counterpart]);
  const linkLabel = ap === 'dark' ? t('te.lightVersion') : t('te.darkVersion');
  const link = select(linkLabel, linkOpts, state.counterpart, (v) => env.edit((s) => void (s.counterpart = v)));

  // the four base colours
  const set = (k: SwatchKey) => (v: string): void => env.edit((s) => void (s.model.swatches[k] = v));
  const base = h('div', { class: 'ed-swatches' }, ...BASE_SWATCHES.map(({ key }) => {
    const label = t(`te.sw.${key}`);
    const hex = h('code', null, state.model.swatches[key]);
    const c = chip(label, state.model.swatches[key], (v) => {
      hex.textContent = v;
      set(key)(v);
    });
    return h('div', { class: 'ed-swatch', 'data-swatch': key }, c.el, h('div', { class: 'ed-sw-t' }, h('b', null, label), h('span', null, t(`te.sw.${key}Hint`)), hex));
  }));

  // the accents, each over the pale fill derived from it
  const accents = h('div', { class: 'ed-accents' }, ...ACCENT_SWATCHES.map(({ key, pale }) => {
    const label = t(`te.sw.${key}`);
    const c = chip(label, state.model.swatches[key], set(key), 'round');
    const fill = h('i', { class: 'ed-pale', title: t('te.paleOf', { name: label, pale }) });
    env.live(() => void (fill.style.background = env.palette()[pale] ?? 'transparent'));
    return h('div', { class: 'ed-acc', 'data-swatch': key }, c.el, fill, h('span', null, label));
  }));

  return [
    field(t('te.name'), name, 'ed-name-f'),
    h('p', { class: 'ed-pnote' }, t('te.coloursNote')),
    row(field(t('te.appearance'), appearance.el), field(linkLabel, link, 'ed-grow')),
    heading(t('te.baseColours')), base,
    heading(t('te.accents'), t('te.accentsNote')), accents,
  ];
}

/** All colours: the role colours, one labelled row each, and every named colour; a colour picked here is pinned. */
function allPage(env: ThemeControlsEnv): HTMLElement[] {
  const { t } = env;
  const pin = (name: string) => (v: string): void => env.edit((s) => void (s.model.pinned[name] = v));
  const roles = h('div', { class: 'ed-roles' }, ...PALETTE_ROLES.map((name) => {
    const v = env.palette()[name];
    const c = chip(name, toHex(v, '#ffffff'), pin(name), 'sm');
    const value = h('code', null, v ?? t('te.roleUnset'));
    env.live(() => {
      const now = env.palette()[name];
      c.el.classList.toggle('unset', now === undefined);
      c.el.style.setProperty('--c', now ?? 'transparent');
      value.textContent = now ?? t('te.roleUnset');
    });
    return h('div', { class: 'ed-role', 'data-role': name }, c.el, h('span', null, `@${name}`), h('small', null, t(`te.role.${name}`)), value);
  }));
  const roleSet = new Set<string>(PALETTE_ROLES);
  const names = Object.keys(env.palette()).filter((n) => !roleSet.has(n)).sort();
  const dots = h('div', { class: 'ed-dots' }, ...names.map((name) => {
    const c = chip(name, toHex(env.palette()[name]), pin(name), 'dot');
    c.el.dataset['name'] = name;
    env.live(() => {
      const v = env.palette()[name] ?? '';
      const pinned = env.state.model.pinned[name] !== undefined;
      c.el.style.setProperty('--c', v);
      c.el.classList.toggle('pinned', pinned);
      c.el.title = t(pinned ? 'te.pinnedTitle' : 'te.colorTitle', { name, value: v });
      c.input.setAttribute('aria-label', c.el.title);
    });
    return c.el;
  }));
  const clear = h('button', { type: 'button', class: 'link ed-clear' }, t('te.clearPinned'));
  clear.addEventListener('click', () => env.edit((s) => void (s.model.pinned = {}), true));
  env.live(() => void (clear.disabled = !env.canEdit || !Object.keys(env.state.model.pinned).length));
  return [
    h('p', { class: 'ed-pnote' }, t('te.allNote')),
    heading(t('te.roles')), roles,
    heading(t('te.allColours', { n: names.length })), dots, clear,
  ];
}
