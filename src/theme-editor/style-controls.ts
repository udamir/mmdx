// The style editor's left column: Start from and Name, hand-drawn %, the fill style, corner radius, line weight, font
// and text size, the connectors' curve and arrow head and, under Advanced, a few real item fields per diagram type
// and the hand-drawn font.
import { ARROW_HEADS, TEXT_SIZES, type StyleModel } from '../core/theme/style-model.js';
import { FILL_STYLES } from '../core/style.js';
import type { DiagramType } from '../core/types.js';
import type { Translate } from '../ui/blocks/block.js';
import { h } from '../ui/kit/h.js';
import { FONTS } from './constants.js';
import { disclosure, field, fillIcon, row, seg, select, slider, type SelectOption } from './controls.js';
import type { StyleLibrary } from './style-library.js';

/** What the style editor edits (and its undo history snapshots). */
export interface StyleState {
  name: string;
  model: StyleModel;
}

export interface StyleControlsEnv {
  t: Translate;
  lib: StyleLibrary;
  startId: string;
  state: StyleState;
  canEdit: boolean;
  /** Advanced stays open across rebuilds, on the same diagram type. */
  advanced: { open: boolean; type: DiagramType };
  /** The value an item field has in the style the editor started from. */
  startValue(path: string): unknown;
  edit(f: (s: StyleState) => void, rebuild?: boolean): void;
  /** The end of a drag (one undo step). */
  endStep(): void;
  startFrom(id: string): void;
}

type ItemKind = 'fill' | 'bool' | 'range' | readonly (readonly [string, string])[];

const DASHES = [['', 'te.dash.solid'], ['6 4', 'te.dash.dashed'], ['1.5 4', 'te.dash.dotted']] as const;
/** The item fields Advanced offers per diagram type: a handful, each a real style field. */
const ITEM_FIELDS: Readonly<Record<string, readonly (readonly [path: string, label: string, kind: ItemKind])[]>> = {
  flowchart: [['flowchart.node.fill', 'te.if.nodeFill', 'fill'], ['flowchart.group.fill', 'te.if.groupFill', 'fill'], ['flowchart.edge.dash', 'te.if.edgeDash', DASHES]],
  sequence: [['sequence.participant.fill', 'te.if.participantFill', 'fill'], ['sequence.note.fill', 'te.if.noteFill', 'fill'], ['sequence.layout.mirror', 'te.if.mirror', 'bool']],
  er: [['er.entity.fill', 'te.if.entityFill', 'fill'], ['er.entity.mode', 'te.if.entityMode', [['compact', 'te.mode.compact'], ['table', 'te.mode.table']]], ['er.entity.showTypes', 'te.if.showTypes', 'bool']],
  state: [['state.node.fill', 'te.if.stateFill', 'fill'], ['state.transition.dash', 'te.if.transitionDash', DASHES]],
  mindmap: [['mindmap.root.fill', 'te.if.rootFill', 'fill'], ['mindmap.branch.width', 'te.if.branchWidth', 'range']],
};
/** The fills offered: palette colours by role, so every theme recolours them. */
const ROLE_FILLS = ['paper', 'sky', 'mint', 'lavender', 'peach', 'butter', 'rose', 'charcoal'] as const;

const fontKey = (f: string): string => f.split(',')[0]!.replace(/["']/g, '').trim().toLowerCase();

export function styleControls(env: StyleControlsEnv): HTMLElement[] {
  const { t, lib, state } = env;
  const m = state.model;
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

  const set = <K extends keyof StyleModel>(k: K) => (v: StyleModel[K]): void => env.edit((s) => void (s.model[k] = v));
  const hand = slider({ label: t('te.handDrawn'), min: 0, max: 100, step: 5, value: m.handDrawn, fmt: (v) => `${v}%`, ends: [t('te.crisp'), t('te.sketchy')], onInput: set('handDrawn'), onChange: env.endStep });
  const radius = slider({ label: t('te.radius'), min: 0, max: 24, step: 1, value: m.radius, fmt: (v) => `${v}px`, ends: [t('te.square'), t('te.round')], onInput: set('radius'), onChange: env.endStep });
  const weight = slider({ label: t('te.weight'), min: 0.5, max: 3, step: 0.1, value: m.weight, fmt: (v) => `${v.toFixed(1)}×`, ends: [t('te.hairline'), t('te.bold')], onInput: set('weight'), onChange: env.endStep });

  // the fill style: one button per style, with its pictogram
  const fills = h('div', { class: 'ed-fills', role: 'group', 'aria-label': t('te.fillStyle') }, ...FILL_STYLES.map((f) => {
    const b = h('button', { type: 'button', class: 'ed-fillb', 'data-value': f, 'aria-pressed': String(m.fillStyle === f) }, fillIcon(f), h('span', null, t(`te.fill.${f}`)));
    b.classList.toggle('on', m.fillStyle === f);
    b.addEventListener('click', () => {
      for (const x of Array.from(fills.children)) {
        x.classList.toggle('on', x === b);
        x.setAttribute('aria-pressed', String(x === b));
      }
      set('fillStyle')(f);
    });
    return b;
  }));

  // the font: the pickers' fonts, and the style's own when it is none of them
  const fontOpts: SelectOption[] = [...FONTS];
  const cur = FONTS.find(([v]) => fontKey(v) === fontKey(m.font))?.[0] ?? m.font;
  if (cur && !fontOpts.some(([v]) => v === cur)) fontOpts.unshift([cur, cur.split(',')[0]!.replace(/["']/g, '').trim()]);
  const font = select(t('te.font'), fontOpts, cur, (v) => set('font')(v));
  const size = seg(t('te.textSize'), TEXT_SIZES, TEXT_SIZES.some(([v]) => v === m.textSize) ? m.textSize : 1, set('textSize'));
  const curve = seg(t('te.connectors'), [['curved', t('te.curved')], ['straight', t('te.straight')]], m.curve, set('curve'));
  const arrow = seg(t('te.arrow'), ARROW_HEADS.map((a) => [a, t(`te.arrow.${a}`)] as const), m.arrow, set('arrow'));

  const adv = disclosure(t('te.advanced'), t('te.advancedStyle'), (body) => advanced(env, body), env.advanced.open);
  adv.addEventListener('toggle', () => void (env.advanced.open = adv.open));

  return [
    row(field(t('te.startFrom'), start, 'ed-grow'), field(t('te.name'), name, 'ed-grow')),
    hand.el,
    field(t('te.fillStyle'), fills),
    radius.el,
    weight.el,
    row(field(t('te.font'), font, 'ed-grow'), field(t('te.textSize'), size.el)),
    row(field(t('te.connectors'), curve.el), field(t('te.arrow'), arrow.el)),
    adv,
  ];
}

/** Advanced: a few item fields of one diagram type at a time, the hand-drawn font, and clearing what was set here. */
function advanced(env: StyleControlsEnv, body: HTMLElement): void {
  const { t } = env;
  const fieldsBox = h('div', { class: 'ed-adv-fields' });
  const fill = (): void => {
    const list = ITEM_FIELDS[env.advanced.type] ?? [];
    fieldsBox.replaceChildren(...list.map(([path, label, kind]) => {
      const items = env.state.model.items;
      const cur = Object.hasOwn(items, path) ? items[path] : env.startValue(path);
      const setItem = (v: unknown): void => {
        env.edit((s) => void (s.model.items[path] = v));
        clear.disabled = !env.canEdit;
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
      return h('div', { class: 'ed-adv-f', 'data-path': path }, h('span', null, t(label)), ctl);
    }));
    if (!env.canEdit) fieldsBox.querySelectorAll('input, select').forEach((e) => void ((e as HTMLInputElement).disabled = true));
  };
  const types = Object.keys(ITEM_FIELDS) as DiagramType[];
  if (!types.includes(env.advanced.type)) env.advanced.type = 'flowchart';
  const tabs = seg(t('te.diagramType'), types.map((x) => [x, t(`te.${x}`)] as const), env.advanced.type, (v) => {
    env.advanced.type = v;
    fill();
  });
  const handFont = select(t('te.handFont'), [['', t('te.sameFont')], ...FONTS], FONTS.find(([v]) => env.state.model.handFont && fontKey(v) === fontKey(env.state.model.handFont))?.[0] ?? '', (v) => env.edit((s) => void (s.model.handFont = v)));
  const clear = h('button', { type: 'button', class: 'link ed-clear' }, t('te.clearItems'));
  clear.disabled = !env.canEdit || !Object.keys(env.state.model.items).length;
  clear.addEventListener('click', () => env.edit((s) => void (s.model.items = {}), true));
  fill();
  body.append(h('div', { class: 'ed-adv-h' }, t('te.perType'), h('small', null, ` ${t('te.perTypeNote')}`)), tabs.el, fieldsBox,
    field(t('te.handFont'), handFont), clear);
  if (!env.canEdit) handFont.disabled = true;
}
