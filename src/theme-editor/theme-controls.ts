// The theme editor's left column: Start from and Name, the appearance and the linked theme, the four base colours,
// the six accents (each with its derived pale fill) and, under Advanced, the role colours and every named colour —
// picking one pins it. Built from the editor's state; `live` callbacks keep the derived colours and the contrast in
// step with each edit without rebuilding the column.
import { ACCENT_SWATCHES, BASE_SWATCHES, toHex, type SwatchKey, type ThemeModel } from '../core/theme/theme-model.js';
import { PALETTE_ROLES } from '../core/theme/types.js';
import type { Translate } from '../ui/blocks/block.js';
import { h } from '../ui/kit/h.js';
import { chip, disclosure, field, heading, row, seg, select, type SelectOption } from './controls.js';
import type { ThemeLibrary } from './library.js';

/** What the theme editor edits (and its undo history snapshots). */
export interface ThemeState {
  name: string;
  counterpart: string;
  model: ThemeModel;
}

export interface ThemeControlsEnv {
  t: Translate;
  lib: ThemeLibrary;
  /** The theme picked in Start from. */
  startId: string;
  /** The saved theme edited in place (it is not offered as its own linked theme). */
  editId: string | null;
  state: ThemeState;
  /** The full palette now. */
  palette(): Readonly<Record<string, string>>;
  canEdit: boolean;
  /** Advanced stays open across rebuilds. */
  advanced: { open: boolean };
  /** Changes the state (one undo step per burst); `rebuild`: the column is built again after it. */
  edit(f: (s: ThemeState) => void, rebuild?: boolean): void;
  startFrom(id: string): void;
  /** Registers what follows each edit. */
  live(f: () => void): void;
}

export function themeControls(env: ThemeControlsEnv): HTMLElement[] {
  const { t, lib, state } = env;
  const reg = lib.reg.peek();
  const themes = [...lib.files.peek()].map(([id, e]) => ({ id, name: e.file.name || id, appearance: reg.has(id) && reg.merged(id)?.appearance === 'dark' ? 'dark' : 'light' }));
  const grouped = (list: typeof themes): { group: string; options: SelectOption[] }[] => [
    { group: t('te.group.light'), options: list.filter((x) => x.appearance === 'light').map((x) => [x.id, x.name] as const) },
    { group: t('te.group.dark'), options: list.filter((x) => x.appearance === 'dark').map((x) => [x.id, x.name] as const) },
  ];

  const start = select(t('te.startFrom'), grouped(themes), env.startId, (v) => env.startFrom(v));
  start.classList.add('ed-start');
  const name = h('input', { type: 'text', class: 'ed-name', 'aria-label': t('te.name') });
  name.value = state.name;
  name.addEventListener('input', () => env.edit((s) => void (s.name = name.value)));
  name.addEventListener('change', () => {
    if (!name.value.trim()) env.edit((s) => void (s.name = t('te.nameDefault')), true);
  });

  // appearance: a label for the theme pickers; the linked theme is shown instead when the UI switches light / dark
  const ap = state.model.appearance;
  const appearance = seg(t('te.appearance'), [['light', t('te.light')], ['dark', t('te.dark')]], ap, (v) => env.edit((s) => void (s.model.appearance = v), true));
  const others = themes.filter((x) => x.appearance !== ap && x.id !== env.editId);
  const linkOpts: SelectOption[] = [['', t('te.counterpartNone')], ...others.map((x) => [x.id, x.name] as const)];
  if (state.counterpart && !others.some((x) => x.id === state.counterpart)) linkOpts.push([state.counterpart, state.counterpart]);
  const link = select(ap === 'dark' ? t('te.lightVersion') : t('te.darkVersion'), linkOpts, state.counterpart, (v) => env.edit((s) => void (s.counterpart = v)));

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

  const adv = disclosure(t('te.advanced'), t('te.advancedTheme'), (body) => advanced(env, body), env.advanced.open);
  adv.addEventListener('toggle', () => void (env.advanced.open = adv.open));

  return [
    row(field(t('te.startFrom'), start, 'ed-grow'), field(t('te.name'), name, 'ed-grow')),
    row(field(t('te.appearance'), appearance.el), field(ap === 'dark' ? t('te.lightVersion') : t('te.darkVersion'), link, 'ed-grow')),
    heading(t('te.colours')), base,
    heading(t('te.accents'), t('te.accentsNote')), accents,
    adv,
  ];
}

/** Advanced: the role colours, one labelled row each, and every named colour; a colour picked here is pinned. */
function advanced(env: ThemeControlsEnv, body: HTMLElement): void {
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
  body.append(h('div', { class: 'ed-adv-h' }, t('te.roles')), roles,
    h('div', { class: 'ed-adv-h' }, t('te.allColours', { n: names.length }), h('small', null, ` ${t('te.allColoursNote')}`)), dots, clear);
  // the live callbacks registered above run once now (the column is already up)
  env.live(() => void (clear.disabled = !env.canEdit || !Object.keys(env.state.model.pinned).length));
  if (!env.canEdit) body.querySelectorAll('input, button').forEach((e) => void ((e as HTMLInputElement).disabled = true));
}
