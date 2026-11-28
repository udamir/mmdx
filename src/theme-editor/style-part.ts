// The Style part of the theme editor (design 006): how the standard elements of every diagram type look, edited one
// diagram type at a time. The style list on the left (built-in styles read only, Duplicate to change one); in the main
// column the style-wide Look (hand-drawn %, fill style, fonts) and Canvas cards, the diagram-type switcher (a dot on a
// type with unsaved changes), and one tile per item type of the chosen type; a tile opens its fields and the style
// toolbar, as the theme's tiles did. "Preview with" picks the theme whose colours the tiles and the preview use.
import { THEME_SECTIONS } from '../core/schema/style-fields.js';
import { FILL_STYLES } from '../core/style.js';
import type { DiagramType } from '../core/types.js';
import { Scope } from '../ui/blocks/block.js';
import { createIconButton } from '../ui/blocks/button.js';
import { createTileGallery, type Tile } from '../ui/blocks/tile-gallery.js';
import { createToolbar } from '../ui/blocks/toolbar.js';
import { drawItemPreview, type PreviewKind } from '../ui/diagram/item-preview.js';
import { h } from '../ui/kit/h.js';
import type { Signal } from '../reactive/signal.js';
import { card } from './cards/card.js';
import { FONTS } from './constants.js';
import type { Env } from './env.js';
import { fieldRow } from './fields.js';
import type { StyleLibrary } from './style-library.js';
import type { TileSel } from './types.js';
import { derived, fontName, obj } from './util.js';

export interface StylePartState {
  /** The diagram type whose items show. */
  type: Signal<DiagramType>;
  /** The theme whose colours the style is previewed with. */
  previewTheme: Signal<string>;
}

/** The Look and Canvas cards, the type switcher and the chosen type's item tiles (into `main`, after the header). */
export function stylePart(env: Env, main: HTMLElement, st: StylePartState, rerender: () => void): void {
  const { t, draft } = env;
  const scope = env.scope();
  const inherited = draft.parent.peek();
  // "Preview with": the theme whose colours the tiles and the preview use
  const themes = [...env.lib.files.peek()].map(([id, e]) => [id, e.file.name || id] as const);
  const pick = h('select', { 'aria-label': t('te.previewWith') });
  for (const [id, name] of themes) pick.append(new Option(name, id));
  pick.value = st.previewTheme.peek();
  pick.addEventListener('change', () => {
    st.previewTheme.set(pick.value);
    env.flush();
    for (const g of [...env.galleries]) g.refresh(null);
  });
  main.append(h('div', { class: 'te-preview-with' }, h('label', null, t('te.previewWith')), pick));

  const look = obj(inherited?.['look']);
  main.append(
    card(env, {
      key: 'look', title: t('te.look'), dirty: ['look'], hint: t('te.lookHint'),
      fill: (box) => {
        fieldRow(env, box, { label: t('te.handDrawn'), type: 'range', min: 0, max: 100, step: 5 }, ['look', 'handDrawn'], look['handDrawn'] ?? 0);
        fieldRow(env, box, { label: t('te.fillStyle'), type: 'select', options: FILL_STYLES.map((f) => [f, t(`te.fill.${f}`)] as const) }, ['look', 'fillStyle'], look['fillStyle'] ?? 'solid');
        fieldRow(env, box, { label: t('te.font'), type: 'select', options: FONTS }, ['look', 'font'], look['font'], { inheritLabel: fontName });
        fieldRow(env, box, { label: t('te.handFont'), type: 'select', options: FONTS }, ['look', 'handFont'], look['handFont'], { inheritLabel: fontName });
      },
    }),
    card(env, {
      key: 'canvas', title: t('te.canvasCard'), dirty: ['canvas'],
      fill: (box) => {
        const canvas = obj(inherited?.['canvas']);
        fieldRow(env, box, { label: t('te.pageBg'), type: 'color' }, ['canvas', 'background'], canvas['background']);
        fieldRow(env, box, { label: t('te.pageBorder'), type: 'color' }, ['canvas', 'border'], canvas['border']);
        fieldRow(env, box, { label: t('te.pagePad'), type: 'number', min: 0, max: 400 }, ['canvas', 'pad'], canvas['pad']);
      },
    }),
  );

  // the diagram-type switcher: one segment per type (kind plugins' too), a dot on types with unsaved changes
  const sections = THEME_SECTIONS;
  const types = h('div', { class: 'te-types seg', role: 'group', 'aria-label': t('te.diagramType') }, ...sections.map((sec) => {
    const on = sec.type === st.type.peek();
    const b = h('button', { type: 'button', class: 'te-type-seg' + (on ? ' on' : ''), 'aria-pressed': String(on), 'data-value': sec.type, 'data-dirty': sec.type }, env.tf(`te.section.${sec.type}`, sec.title));
    scope.on(b, 'click', () => {
      if (sec.type === st.type.peek()) return;
      st.type.set(sec.type);
      env.showPreview(sec.type);
      rerender();
    });
    return b;
  }));
  main.append(types);

  // one tile per item type of the chosen type
  const sec = sections.find((s) => s.type === st.type.peek()) ?? sections[0]!;
  const props = h('div', { class: 'te-props' });
  const pics = new Map<string, HTMLElement>();
  const selFor = (key: string): TileSel => {
    const it = sec.items.find((x) => x.key === key)!;
    return { type: sec.type, kind: it.key, preset: null, fields: it.fields, props };
  };
  const tiles = (): Tile[] => sec.items.map((it) => {
    const pic = h('span', { class: 'te-tile-pic', 'aria-hidden': 'true' });
    pics.set(it.key, pic);
    const label = env.tf(`te.item.${sec.type}.${it.key}`, env.tf(`te.item.${it.key}`, it.label));
    // WCAG AA: the item's text on its fill, in the theme it is previewed with
    const ratio = draft.lowContrast(selFor(it.key));
    const warn = ratio === null ? null : t('te.lowContrast', { ratio: (Math.floor(ratio * 10) / 10).toFixed(1) });
    const cap = h('span', { class: 'te-tile-cap' }, label, ...(warn ? [h('span', { class: 'te-warn', title: warn }, '⚠ AA')] : []));
    return { key: it.key, label: warn ? `${label}. ${warn}` : label, content: [pic, cap], attrs: { 'data-type': sec.type, 'data-kind': it.key, 'data-preset': '', 'data-dirty': `${sec.type}.${it.key}` } };
  });
  const draw = (): void => {
    for (const it of sec.items) {
      const pic = pics.get(it.key);
      if (pic) drawItemPreview(pic, (it.preview ?? it.key) as PreviewKind, null, draft.resolved.peek(), { zoom: env.zoom.peek(), minH: 90, ctx: env.ctx });
    }
  };
  const selected = derived(() => {
    const s = env.sel();
    return s && s.type === sec.type ? s.kind : null;
  });
  const gallery = createTileGallery({
    label: env.tf(`te.section.${sec.type}`, sec.title), tiles: tiles(), selected, readOnly: !env.canEdit(),
    onSelect: (key) => env.selectTile(selFor(key)), class: 'te-tiles', tileClass: 'te-tile', attrs: { 'data-type': sec.type },
  });
  scope.add(() => gallery.destroy());
  main.append(h('div', { class: 'te-items' }, gallery.el, props));
  const ref = { el: gallery.el, refresh: () => draw(), wake: () => draw() };
  env.galleries.add(ref);
  scope.add(() => env.galleries.delete(ref));
  if (gallery.el.isConnected) draw();
  else queueMicrotask(draw);
}

/** The style list: one row per style (a dot while the open one has unsaved changes); Duplicate, Import, Export under it. */
export function styleListView(env: Env, list: HTMLElement, lib: StyleLibrary, importFile: () => void): { render(): void; destroy(): void } {
  const { t } = env;
  const rounds = new Scope();
  const render = (): void => {
    const scope = rounds.renew();
    const draft = env.draft;
    const id = draft.id.peek();
    const rows = [...lib.files.peek()].map(([sid, e]) => {
      const on = sid === id;
      const tag = e.builtin ? t('te.tag.builtin') : e.file.extends ? t('te.tag.extends', { name: lib.files.peek().get(e.file.extends)?.file.name ?? e.file.extends }) : '';
      const row = h('button', { type: 'button', class: 'te-theme' + (on ? ' on' : '') + (on && draft.dirty.peek() ? ' dirty' : ''), 'aria-current': on ? 'true' : undefined },
        h('span', { class: 'te-tname' }, e.file.name || sid), tag ? h('span', { class: 'te-ttag' }, tag) : null);
      scope.on(row, 'click', () => void lib.select(sid, false));
      return row;
    });
    const add = lib.canAdd();
    const dup = add ? createIconButton({ icon: null, text: t('te.duplicate'), label: t('te.duplicate'), tip: t('te.duplicateStyleTitle'), class: 'primary te-new', onClick: () => void lib.create() }) : null;
    const imp = add ? createIconButton({ icon: null, text: t('te.import'), label: t('te.import'), tip: t('te.importStyleTitle'), onClick: importFile }) : null;
    const exp = createIconButton({ icon: null, text: t('te.export'), label: t('te.export'), tip: t('te.exportStyleTitle'), onClick: () => lib.exportStyle() });
    const bar = createToolbar({ label: t('te.listActions'), orientation: 'horizontal', class: 'te-list-acts', items: [dup?.el, imp?.el, exp.el] });
    scope.add(() => {
      dup?.destroy();
      imp?.destroy();
      exp.destroy();
      bar.destroy();
    });
    const note = lib.store ? null : h('div', { class: 'te-hint' }, t('te.noStyleStore'));
    list.replaceChildren(...rows, bar.el, ...(note ? [note] : []));
  };
  return { render, destroy: () => rounds.dispose() };
}
