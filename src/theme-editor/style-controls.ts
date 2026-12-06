// The style editor's left column, one page at a time. Global: hand-drawn %, the fill style, corner radius, line weight,
// font and text size, the connectors' curve and arrow head, the hand-drawn font — for every diagram type. A type's page
// (Flowchart, Sequence…): the same controls showing the type's value, each marked as following Global or overridden
// (with a reset to Global), then a few item fields of that type. Start from and Name sit above the pages (`metaRow`).
import {
  ARROW_HEADS, isOverridden, setGlobal, setOverride, TEXT_SIZES, typeControls, valueFor,
  type LookControls, type LookKey, type StyleModel, type StyleType,
} from '../core/theme/style-model.js';
import { FILL_STYLES } from '../core/style.js';
import type { Translate } from '../ui/blocks/block.js';
import { h } from '../ui/kit/h.js';
import { FONTS } from './constants.js';
import { field, fillIcon, row, seg, select, slider, type SelectOption } from './controls.js';
import type { StyleLibrary } from './style-library.js';

/** What the style editor edits (and its undo history snapshots). */
export interface StyleState {
  name: string;
  model: StyleModel;
}

/** The style editor's pages: Global, then one per diagram type. */
export type StylePage = 'global' | StyleType;

export interface StyleControlsEnv {
  t: Translate;
  state: StyleState;
  canEdit: boolean;
  page: StylePage;
  /** The value an item field has in the style the editor started from. */
  startValue(path: string): unknown;
  edit(f: (s: StyleState) => void, rebuild?: boolean): void;
  /** The end of a drag (one undo step). */
  endStep(): void;
}

type ItemKind = 'fill' | 'bool' | 'range' | readonly (readonly [string, string])[];

const DASHES = [['', 'te.dash.solid'], ['6 4', 'te.dash.dashed'], ['1.5 4', 'te.dash.dotted']] as const;
/** The item fields a type's page offers: a handful, each a real style field. */
const ITEM_FIELDS: Readonly<Record<StyleType, readonly (readonly [path: string, label: string, kind: ItemKind])[]>> = {
  flowchart: [['flowchart.node.fill', 'te.if.nodeFill', 'fill'], ['flowchart.group.fill', 'te.if.groupFill', 'fill'], ['flowchart.edge.dash', 'te.if.edgeDash', DASHES]],
  sequence: [['sequence.participant.fill', 'te.if.participantFill', 'fill'], ['sequence.note.fill', 'te.if.noteFill', 'fill'], ['sequence.layout.mirror', 'te.if.mirror', 'bool'],
    ['sequence.message.labelOnLine', 'te.if.labelOnLine', 'bool'], ['sequence.block.showTag', 'te.if.blockTags', 'bool']],
  er: [['er.entity.fill', 'te.if.entityFill', 'fill'], ['er.entity.mode', 'te.if.entityMode', [['compact', 'te.mode.compact'], ['table', 'te.mode.table']]], ['er.entity.showTypes', 'te.if.showTypes', 'bool'],
    ['er.entity.showComments', 'te.if.showComments', 'bool'], ['er.entity.pkUnderline', 'te.if.pkUnderline', 'bool'], ['er.rel.dash', 'te.if.relDash', DASHES]],
  state: [['state.node.fill', 'te.if.stateFill', 'fill'], ['state.composite.fill', 'te.if.compositeFill', 'fill'], ['state.transition.dash', 'te.if.transitionDash', DASHES]],
  mindmap: [['mindmap.root.fill', 'te.if.rootFill', 'fill'], ['mindmap.branch.width', 'te.if.branchWidth', 'range']],
};
/** The fills offered: palette colours by role, so every theme recolours them. */
const ROLE_FILLS = ['paper', 'sky', 'mint', 'lavender', 'peach', 'butter', 'rose', 'charcoal'] as const;
/** Controls shown side by side. */
const PAIRS: readonly (readonly [LookKey, LookKey])[] = [['font', 'textSize'], ['curve', 'arrow']];
const LABELS: Readonly<Record<LookKey, string>> = {
  handDrawn: 'te.handDrawn', fillStyle: 'te.fillStyle', radius: 'te.radius', weight: 'te.weight', font: 'te.font', textSize: 'te.textSize',
  curve: 'te.connectors', arrow: 'te.arrow', handFont: 'te.handFont',
};

const fontKey = (f: string): string => f.split(',')[0]!.replace(/["']/g, '').trim().toLowerCase();
const fontName = (f: string): string => f.split(',')[0]!.replace(/["']/g, '').trim();
/** A type's name in the UI. */
export const typeLabel = (t: Translate, type: StyleType): string => t(`te.${type}`);

/** Start from and Name: the style's, above the pages. */
export function metaRow(env: { t: Translate; lib: StyleLibrary; startId: string; state: StyleState; edit: StyleControlsEnv['edit']; startFrom(id: string): void }): HTMLElement {
  const { t, lib, state } = env;
  const files = [...lib.files.peek().values()];
  const opt = (e: (typeof files)[number]): SelectOption => [e.file.id, e.file.name || e.file.id];
  const start = select(t('te.startFrom'), [
    { group: t('te.group.builtin'), options: files.filter((e) => e.readOnly && !e.inSource).map(opt) },
    { group: t('te.group.host'), options: files.filter((e) => e.inSource).map(opt) },
    { group: t('te.group.yours'), options: files.filter((e) => !e.readOnly).map(opt) },
  ], env.startId, (v) => env.startFrom(v));
  start.classList.add('ed-start');
  const name = h('input', { type: 'text', class: 'ed-name', 'aria-label': t('te.name') });
  name.value = state.name;
  name.addEventListener('input', () => env.edit((s) => void (s.name = name.value)));
  name.addEventListener('change', () => {
    if (!name.value.trim()) env.edit((s) => void (s.name = t('te.styleNameDefault')), true);
  });
  return h('div', { class: 'ed-meta' }, field(t('te.startFrom'), start, 'ed-grow'), field(t('te.name'), name, 'ed-grow'));
}

/** A control under its label; the label's line takes the override mark. */
function labelled(label: string, control: HTMLElement): HTMLElement {
  const f = field(label, control);
  const lab = f.firstElementChild!;
  f.insertBefore(h('div', { class: 'ed-ov-h' }), lab).append(lab);
  return f;
}

/** The control of one setting, showing `v`; `set` on a change. */
function control<K extends LookKey>(t: Translate, k: K, v: LookControls[K], set: (v: LookControls[K]) => void, endStep: () => void): HTMLElement {
  const put = set as (v: unknown) => void;
  const label = t(LABELS[k]);
  switch (k) {
    case 'handDrawn':
      return slider({ label, min: 0, max: 100, step: 5, value: v as number, fmt: (x) => `${x}%`, ends: [t('te.crisp'), t('te.sketchy')], onInput: put, onChange: endStep }).el;
    case 'radius':
      return slider({ label, min: 0, max: 24, step: 1, value: v as number, fmt: (x) => `${x}px`, ends: [t('te.square'), t('te.round')], onInput: put, onChange: endStep }).el;
    case 'weight':
      return slider({ label, min: 0.5, max: 3, step: 0.1, value: v as number, fmt: (x) => `${x.toFixed(1)}×`, ends: [t('te.hairline'), t('te.bold')], onInput: put, onChange: endStep }).el;
    case 'fillStyle': {
      // one button per style, with its pictogram
      const fills = h('div', { class: 'ed-fills', role: 'group', 'aria-label': label }, ...FILL_STYLES.map((f) => {
        const b = h('button', { type: 'button', class: 'ed-fillb', 'data-value': f, 'aria-pressed': String(v === f) }, fillIcon(f), h('span', null, t(`te.fill.${f}`)));
        b.classList.toggle('on', v === f);
        b.addEventListener('click', () => {
          for (const x of Array.from(fills.children)) {
            x.classList.toggle('on', x === b);
            x.setAttribute('aria-pressed', String(x === b));
          }
          put(f);
        });
        return b;
      }));
      return labelled(label, fills);
    }
    case 'font':
    case 'handFont': {
      // the pickers' fonts, and the style's own when it is none of them
      const cur = v as string;
      const opts: SelectOption[] = k === 'handFont' ? [['', t('te.sameFont')], ...FONTS] : [...FONTS];
      const pick = FONTS.find(([x]) => cur && fontKey(x) === fontKey(cur))?.[0] ?? cur;
      if (pick && !opts.some(([x]) => x === pick)) opts.unshift([pick, fontName(pick)]);
      return labelled(label, select(label, opts, pick, put));
    }
    case 'textSize': {
      // a size between S, M, L and XL (a style's own) is shown as it is
      const opts: (readonly [number, string])[] = [...TEXT_SIZES];
      if (!opts.some(([x]) => x === v)) opts.push([v as number, `${v}×`]);
      return labelled(label, seg(label, opts, v as number, put).el);
    }
    case 'curve':
      return labelled(label, seg(label, [['curved', t('te.curved')], ['straight', t('te.straight')]], v as string, put).el);
    default:
      return labelled(label, seg(label, ARROW_HEADS.map((a) => [a, t(`te.arrow.${a}`)] as const), v as string, put).el);
  }
}

/** The controls of a page, the pairs side by side. */
function arrange(keys: readonly LookKey[], el: (k: LookKey) => HTMLElement): HTMLElement[] {
  const out: HTMLElement[] = [];
  for (const k of keys) {
    const pair = PAIRS.find((p) => p.includes(k));
    if (!pair) out.push(el(k));
    else if (k === pair[0] || !keys.includes(pair[0])) out.push(row(...pair.filter((x) => keys.includes(x)).map(el)));
  }
  return out;
}

/** The left column of the page. */
export function pageControls(env: StyleControlsEnv): HTMLElement[] {
  return env.page === 'global' ? globalPage(env) : typePage(env, env.page);
}

function globalPage(env: StyleControlsEnv): HTMLElement[] {
  const { t } = env;
  const m = env.state.model;
  const keys = typeControls('flowchart');
  return [
    h('p', { class: 'ed-pnote' }, t('te.globalNote')),
    ...arrange(keys, (k) => {
      const el = control(t, k, m[k], (v) => env.edit((s) => setGlobal(s.model, k, v)), env.endStep);
      el.dataset['key'] = k;
      return el;
    }),
  ];
}

function typePage(env: StyleControlsEnv, type: StyleType): HTMLElement[] {
  const { t } = env;
  const m = env.state.model;
  const name = typeLabel(t, type);
  const resetAll = h('button', { type: 'button', class: 'link ed-unset-all', 'data-type': type }, t('te.useGlobalAll'));
  resetAll.disabled = !env.canEdit || !Object.keys(m.types[type] ?? {}).length;
  resetAll.addEventListener('click', () => env.edit((s) => void delete s.model.types[type], true));
  const controls = arrange(typeControls(type), (k) => {
    const el = control(t, k, valueFor(m, type, k), (v) => env.edit((s) => setOverride(s.model, type, k, v)), env.endStep);
    el.classList.add('ed-ov-f');
    el.dataset['key'] = k;
    el.dataset['type'] = type;
    return el;
  });
  const page = [
    h('div', { class: 'ed-ph' }, h('h4', { class: 'ed-h' }, t('te.overrides'), h('small', null, ` ${t('te.typeNote', { type: name })}`)), resetAll),
    ...controls,
    h('h4', { class: 'ed-h' }, t('te.items', { type: name }), h('small', null, ` ${t('te.itemsNote', { type: name })}`)),
    itemFields(env, type),
  ];
  return page;
}

/** Marks each control of a type's page as following Global or overridden (after an edit, without rebuilding it). */
export function syncMarks(root: ParentNode, m: StyleModel, t: Translate, canEdit: boolean, reset: (type: StyleType, k: LookKey) => void): void {
  for (const b of Array.from(root.querySelectorAll<HTMLButtonElement>('.ed-unset-all'))) b.disabled = !canEdit || !Object.keys(m.types[b.dataset['type'] as StyleType] ?? {}).length;
  for (const el of Array.from(root.querySelectorAll<HTMLElement>('.ed-ov-f'))) {
    const k = el.dataset['key'] as LookKey, type = el.dataset['type'] as StyleType;
    const over = isOverridden(m, type, k);
    el.classList.toggle('over', over);
    const head = el.querySelector('.ed-slider-h, .ed-ov-h')!;
    const old = head.querySelector('.ed-mark');
    if (old && old.classList.contains('over') === over) continue;
    const label = t(LABELS[k]);
    let mark: HTMLElement;
    if (over) {
      const b = h('button', { type: 'button', class: 'ed-unset', title: t('te.useGlobal', { name: label }), 'aria-label': t('te.useGlobal', { name: label }) }, '↺');
      b.disabled = !canEdit;
      b.addEventListener('click', () => reset(type, k));
      mark = h('span', { class: 'ed-mark over' }, h('span', { class: 'ed-tag' }, t('te.overridden')), b);
    } else mark = h('span', { class: 'ed-mark', title: t('te.inheritedTitle', { type: typeLabel(t, type) }) }, h('span', { class: 'ed-tag' }, t('te.inherited')));
    if (old) old.replaceWith(mark);
    else head.firstElementChild!.after(mark);
  }
}

/** A type's item fields, each with a reset once set. */
function itemFields(env: StyleControlsEnv, type: StyleType): HTMLElement {
  const { t } = env;
  const box = h('div', { class: 'ed-adv-fields ed-items' });
  box.append(...ITEM_FIELDS[type].map(([path, label, kind]) => {
    const items = env.state.model.items;
    const cur = Object.hasOwn(items, path) ? items[path] : env.startValue(path);
    const reset = h('button', { type: 'button', class: 'ed-unset', title: t('te.itemReset', { name: t(label) }), 'aria-label': t('te.itemReset', { name: t(label) }) }, '↺');
    reset.hidden = !Object.hasOwn(items, path);
    reset.disabled = !env.canEdit;
    reset.addEventListener('click', () => env.edit((s) => void delete s.model.items[path], true));
    const setItem = (v: unknown): void => {
      env.edit((s) => void (s.model.items[path] = v));
      reset.hidden = false;
      wrap.classList.add('over');
    };
    let ctl: HTMLElement;
    if (kind === 'fill') {
      const opts: SelectOption[] = ROLE_FILLS.map((r) => [`@${r}`, t(`te.rf.${r}`)] as const);
      if (typeof cur === 'string' && !opts.some(([v]) => v === cur)) opts.unshift([cur, cur.startsWith('@') ? cur.slice(1) : cur]);
      ctl = select(t(label), opts, typeof cur === 'string' ? cur : '@paper', setItem);
    } else if (kind === 'bool') {
      const c = h('input', { type: 'checkbox', class: 'ed-check', 'aria-label': t(label) });
      c.checked = !!cur;
      c.addEventListener('change', () => setItem(c.checked));
      ctl = c;
    } else if (kind === 'range') {
      const r = h('input', { type: 'range', min: '2', max: '20', step: '1', 'aria-label': t(label) });
      r.value = String(typeof cur === 'number' ? cur : 11);
      r.addEventListener('input', () => setItem(Number(r.value)));
      r.addEventListener('change', env.endStep);
      ctl = r;
    } else {
      const v = typeof cur === 'string' ? cur : kind[0]![0];
      const opts: SelectOption[] = kind.map(([x, l]) => [x, t(l)] as const);
      ctl = select(t(label), opts, opts.some(([x]) => x === v) ? v : (cur === 'none' ? '' : kind[0]![0]), setItem);
    }
    const wrap = h('div', { class: 'ed-adv-f', 'data-path': path }, h('span', null, t(label)), ctl, reset);
    wrap.classList.toggle('over', Object.hasOwn(items, path));
    return wrap;
  }));
  if (!env.canEdit) box.querySelectorAll('input, select').forEach((e) => void ((e as HTMLInputElement).disabled = true));
  return box;
}
