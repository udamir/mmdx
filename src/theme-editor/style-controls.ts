// The style editor's left column, one page at a time. Global: the style's name, then hand-drawn %, the fill style,
// corner radius, line weight, font and text size, the connectors' curve and arrow head, the hand-drawn font — for every
// diagram type. A type's page (Flowchart, Sequence…): only that type's own settings, by item (fills, lines, layout,
// table and message options), each with a reset to the value of the style the draft was loaded from.
import { ARROW_HEADS, CONTROL_KEYS, TEXT_SIZES, type ControlKey, type StyleModel, type StyleType } from '../core/theme/style-model.js';
import { FILL_STYLES } from '../core/style.js';
import type { Translate } from '../ui/blocks/block.js';
import { fontLabel } from '../ui/diagram/font-label.js';
import { h } from '../ui/kit/h.js';
import { FONTS } from './constants.js';
import { field, fillIcon, row, seg, select, slider, type SelectOption } from './controls.js';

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
  /** The value an item field has in the style the draft was loaded from. */
  startValue(path: string): unknown;
  edit(f: (s: StyleState) => void, rebuild?: boolean): void;
  /** The end of a drag (one undo step). */
  endStep(): void;
}

type ItemKind = 'fill' | 'bool' | 'range' | 'px' | readonly (readonly [string, string])[];
type ItemField = readonly [path: string, label: string, kind: ItemKind];

const DASHES = [['', 'te.dash.solid'], ['6 4', 'te.dash.dashed'], ['1.5 4', 'te.dash.dotted']] as const;
/** A type's own settings, by item (a heading each): every one a real field of the style file. */
const ITEM_GROUPS: Readonly<Record<StyleType, readonly (readonly [heading: string, fields: readonly ItemField[]])[]>> = {
  flowchart: [
    ['te.ig.nodes', [['flowchart.node.fill', 'te.if.fill', 'fill']]],
    ['te.ig.groups', [['flowchart.group.fill', 'te.if.fill', 'fill'], ['flowchart.group.titleAlign', 'te.if.titleAlign', [['center', 'te.align.center'], ['left', 'te.align.left']]]]],
    ['te.ig.connectors', [['flowchart.edge.dash', 'te.if.line', DASHES]]],
  ],
  sequence: [
    ['te.ig.participants', [['sequence.participant.fill', 'te.if.fill', 'fill'], ['sequence.layout.mirror', 'te.if.mirror', 'bool']]],
    ['te.ig.messages', [['sequence.message.labelOnLine', 'te.if.labelOnLine', 'bool'], ['sequence.message.replyDash', 'te.if.replyLine', DASHES]]],
    ['te.ig.notes', [['sequence.note.fill', 'te.if.fill', 'fill']]],
    ['te.ig.blocks', [['sequence.block.fill', 'te.if.fill', 'fill'], ['sequence.block.showTag', 'te.if.blockTags', 'bool'],
      ['sequence.layout.blockSpan', 'te.if.blockSpan', [['full', 'te.span.full'], ['touched', 'te.span.touched']]]]],
    ['te.ig.boxes', [['sequence.box.pad', 'te.if.boxPad', 'px'], ['sequence.box.padTop', 'te.if.titleGap', 'px']]],
  ],
  er: [
    ['te.ig.tables', [['er.entity.fill', 'te.if.fill', 'fill'], ['er.entity.mode', 'te.if.entityMode', [['compact', 'te.mode.compact'], ['table', 'te.mode.table']]],
      ['er.entity.showTypes', 'te.if.showTypes', 'bool'], ['er.entity.showComments', 'te.if.showComments', 'bool'], ['er.entity.pkUnderline', 'te.if.pkUnderline', 'bool']]],
    ['te.ig.relationships', [['er.rel.dash', 'te.if.line', DASHES]]],
  ],
  state: [
    ['te.ig.states', [['state.node.fill', 'te.if.fill', 'fill']]],
    ['te.ig.composites', [['state.composite.fill', 'te.if.fill', 'fill']]],
    ['te.ig.transitions', [['state.transition.dash', 'te.if.line', DASHES]]],
    ['te.ig.notes', [['state.note.fill', 'te.if.fill', 'fill']]],
  ],
  mindmap: [
    ['te.ig.root', [['mindmap.root.fill', 'te.if.fill', 'fill']]],
    ['te.ig.branches', [['mindmap.branch.width', 'te.if.branchWidth', 'range']]],
  ],
};
/** The fills offered: palette colours by role, so every theme recolours them. */
const ROLE_FILLS = ['paper', 'sky', 'mint', 'lavender', 'peach', 'butter', 'rose', 'charcoal'] as const;
/** Controls shown side by side. */
const PAIRS: readonly (readonly [ControlKey, ControlKey])[] = [['font', 'textSize'], ['curve', 'arrow']];
const LABELS: Readonly<Record<ControlKey, string>> = {
  handDrawn: 'te.handDrawn', fillStyle: 'te.fillStyle', radius: 'te.radius', weight: 'te.weight', font: 'te.font', textSize: 'te.textSize',
  curve: 'te.connectors', arrow: 'te.arrow', handFont: 'te.handFont',
};

const fontKey = (f: string): string => f.split(',')[0]!.replace(/["']/g, '').trim().toLowerCase();
/** A palette name as a label: `@pale-lime` → Pale lime. */
const colourName = (v: string): string => {
  const n = v.replace(/^@/, '').replace(/-/g, ' ');
  return n.charAt(0).toUpperCase() + n.slice(1);
};
/** A type's name in the UI. */
export const typeLabel = (t: Translate, type: StyleType): string => t(`te.${type}`);

/** The paths of a type's own settings. */
export const itemPaths = (type: StyleType): string[] => ITEM_GROUPS[type].flatMap(([, fields]) => fields.map(([p]) => p));

/** The left column of the page. */
export function pageControls(env: StyleControlsEnv): HTMLElement[] {
  return env.page === 'global' ? globalPage(env) : typePage(env, env.page);
}

/** The control of one setting, showing `v`; `set` on a change. */
function control(t: Translate, k: ControlKey, v: StyleModel[ControlKey], set: (v: unknown) => void, endStep: () => void): HTMLElement {
  const label = t(LABELS[k]);
  switch (k) {
    case 'handDrawn':
      return slider({ label, min: 0, max: 100, step: 5, value: v as number, fmt: (x) => `${x}%`, ends: [t('te.crisp'), t('te.sketchy')], onInput: set, onChange: endStep }).el;
    case 'radius':
      return slider({ label, min: 0, max: 24, step: 1, value: v as number, fmt: (x) => `${x}px`, ends: [t('te.square'), t('te.round')], onInput: set, onChange: endStep }).el;
    case 'weight':
      return slider({ label, min: 0.5, max: 3, step: 0.1, value: v as number, fmt: (x) => `${x.toFixed(1)}×`, ends: [t('te.hairline'), t('te.bold')], onInput: set, onChange: endStep }).el;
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
          set(f);
        });
        return b;
      }));
      return field(label, fills);
    }
    case 'font':
    case 'handFont': {
      // the pickers' fonts, and the style's own when it is none of them (by its name: Trebuchet, not "trebuchet ms")
      const cur = v as string;
      const opts: SelectOption[] = k === 'handFont' ? [['', t('te.sameFont')], ...FONTS] : [...FONTS];
      const pick = FONTS.find(([x]) => cur && fontKey(x) === fontKey(cur))?.[0] ?? cur;
      if (pick && !opts.some(([x]) => x === pick)) opts.unshift([pick, fontLabel(pick)]);
      return field(label, select(label, opts, pick, set));
    }
    case 'textSize':
      return field(label, seg(label, TEXT_SIZES, v as number, set).el);
    case 'curve':
      return field(label, seg(label, [['curved', t('te.curved')], ['straight', t('te.straight')]], v as string, set).el);
    default:
      return field(label, seg(label, ARROW_HEADS.map((a) => [a, t(`te.arrow.${a}`)] as const), v as string, set).el);
  }
}

/** Global: the name, then the settings of every diagram type, the pairs side by side. */
function globalPage(env: StyleControlsEnv): HTMLElement[] {
  const { t } = env;
  const m = env.state.model;
  const name = h('input', { type: 'text', class: 'ed-name' });
  name.value = env.state.name;
  name.addEventListener('input', () => env.edit((s) => void (s.name = name.value)));
  name.addEventListener('change', () => {
    if (!name.value.trim()) env.edit((s) => void (s.name = t('te.styleNameDefault')), true);
  });
  const el = (k: ControlKey): HTMLElement => {
    const c = control(t, k, m[k], (v) => env.edit((s) => void ((s.model as unknown as Record<string, unknown>)[k] = v)), env.endStep);
    c.dataset['key'] = k;
    return c;
  };
  const out: HTMLElement[] = [field(t('te.name'), name, 'ed-name-f'), h('p', { class: 'ed-pnote' }, t('te.globalNote'))];
  for (const k of CONTROL_KEYS) {
    const pair = PAIRS.find((p) => p.includes(k));
    if (!pair) out.push(el(k));
    else if (k === pair[0]) out.push(row(...pair.map(el)));
  }
  return out;
}

/** A type's page: its own settings, by item. */
function typePage(env: StyleControlsEnv, type: StyleType): HTMLElement[] {
  const { t } = env;
  const name = typeLabel(t, type);
  return [
    h('p', { class: 'ed-pnote' }, t('te.typeNote', { type: name })),
    ...ITEM_GROUPS[type].map(([heading, fields]) => h('section', { class: 'ed-group' },
      h('h4', { class: 'ed-h' }, t(heading)),
      h('div', { class: 'ed-adv-fields ed-items' }, ...fields.map((f) => itemField(env, t(heading), f))))),
  ];
}

/** One setting of a type, with a reset to the loaded style's value once set. */
function itemField(env: StyleControlsEnv, group: string, [path, key, kind]: ItemField): HTMLElement {
  const { t } = env;
  const items = env.state.model.items;
  const own = Object.hasOwn(items, path);
  const cur = own ? items[path] : env.startValue(path);
  const label = t(key);
  const aria = `${group}: ${label}`;
  const reset = h('button', { type: 'button', class: 'ed-unset', title: t('te.itemReset', { name: aria }), 'aria-label': t('te.itemReset', { name: aria }) }, '↺');
  reset.hidden = !own;
  reset.addEventListener('click', () => env.edit((s) => void delete s.model.items[path], true));
  const setItem = (v: unknown): void => {
    env.edit((s) => void (s.model.items[path] = v));
    reset.hidden = false;
    wrap.classList.add('over');
  };
  let ctl: HTMLElement;
  if (kind === 'fill') {
    const opts: SelectOption[] = ROLE_FILLS.map((r) => [`@${r}`, t(`te.rf.${r}`)] as const);
    if (typeof cur === 'string' && !opts.some(([v]) => v === cur)) opts.unshift([cur, colourName(cur)]);
    ctl = select(aria, opts, typeof cur === 'string' ? cur : '@paper', setItem);
  } else if (kind === 'bool') {
    const c = h('input', { type: 'checkbox', class: 'ed-check', 'aria-label': aria });
    c.checked = !!cur;
    c.addEventListener('change', () => setItem(c.checked));
    ctl = c;
  } else if (kind === 'px') {
    // a size in px (0–80)
    const n = h('input', { type: 'number', class: 'ed-num', min: '0', max: '80', step: '1', 'aria-label': aria });
    n.value = String(typeof cur === 'number' ? cur : 0);
    n.addEventListener('input', () => {
      const v = Number(n.value);
      if (n.value !== '' && Number.isFinite(v) && v >= 0 && v <= 80) setItem(v);
    });
    n.addEventListener('change', env.endStep);
    ctl = n;
  } else if (kind === 'range') {
    const r = h('input', { type: 'range', min: '2', max: '20', step: '1', 'aria-label': aria });
    r.value = String(typeof cur === 'number' ? cur : 11);
    r.addEventListener('input', () => setItem(Number(r.value)));
    r.addEventListener('change', env.endStep);
    ctl = r;
  } else {
    // a value of the style's own (a dash pattern none of the choices has) is offered as it is
    const opts: SelectOption[] = kind.map(([x, l]) => [x, t(l)] as const);
    const v = typeof cur === 'string' ? (cur === 'none' ? '' : cur) : kind[0]![0];
    if (!opts.some(([x]) => x === v)) opts.push([v, kind === DASHES ? `${t('te.dash.dashed')} (${v})` : v]);
    ctl = select(aria, opts, v, setItem);
  }
  const wrap = h('div', { class: 'ed-adv-f', 'data-path': path }, h('span', null, label), ctl, reset);
  wrap.classList.toggle('over', own);
  if (!env.canEdit) for (const e of [ctl, reset]) (e as HTMLInputElement).disabled = true;
  return wrap;
}
