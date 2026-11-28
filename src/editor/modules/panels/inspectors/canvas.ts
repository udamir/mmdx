// The Properties panel with nothing selected (A.7 row 61, A.5 row 52; prototype app `canvasInspector`,
// `pageSizeFields`): the diagram type, direction or numbering, its style and how hand-drawn it is, routing, background and border, the page
// size (fit / custom, proportions, width × height with a ratio lock), the sequence layout and the editor's snap grid.
import type { DiagramMeta } from '../../../../core/meta/types.js';
import type { Direction, DiagramType } from '../../../../core/model.js';
import { cloneMeta } from '../../../../core/ops/meta-util.js';
import { ratioOf } from '../../../../core/render/page.js';
import { BASE_STYLE_ID } from '../../../../core/theme/style.js';
import { h, icon } from '../../../../ui/kit/h.js';
import { I_lock, I_unlock } from '../../../../ui/kit/icons.js';
import { applyMeta, diagramTypeChoices, FLOW_DIRS, setAutonumberOn, setFlowDirection, switchDiagramType } from '../../../ops/doc.js';
import { pageEff, RATIOS, setPageRatio, setPageSizeMode, setPageValue } from '../../../ops/page.js';
import { field } from '../fields.js';
import { editKind } from '../../../kinds/registry.js';
import { canvasTarget } from './shared.js';
import { row, sect, type PanelCtx } from '../../../lib/panel.js';

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

function pageSizeFields(p: PanelCtx, host: HTMLElement): void {
  const { core } = p;
  const t = core.i18n.t;
  const c = core.meta.canvas;
  const custom = !!(c.w && c.h);
  const er = typeof pageEff(core).ratio === 'string' ? (pageEff(core).ratio as string) : ''; // proportions in effect
  const k = ratioOf(er);
  const b = core.result.result.bounds;
  /** Resizes a custom page around its centre. */
  const resize = (meta: DiagramMeta, w: number, hh: number): void => {
    const cc = meta.canvas;
    w = Math.max(40, Math.round(w));
    hh = Math.max(40, Math.round(hh));
    const cx = (cc.x ?? 0) + (cc.w ?? 0) / 2, cy = (cc.y ?? 0) + (cc.h ?? 0) / 2;
    Object.assign(cc, { w, h: hh, x: Math.round(cx - w / 2), y: Math.round(cy - hh / 2) });
  };
  sect(host, t('page.size'));
  const seg = h('div', { class: 'seg small page-size-seg', role: 'radiogroup', 'aria-label': t('page.pageSize') });
  for (const [v, label] of [['fit', t('page.fit')], ['custom', t('page.custom')]] as const) {
    const on = (v === 'custom') === custom;
    const bt = h('button', { type: 'button', class: on ? 'on' : '', role: 'radio', 'aria-checked': String(on) }, label);
    bt.addEventListener('click', () => {
      if (!on) setPageSizeMode(core, v);
    });
    seg.append(bt);
  }
  host.append(row(t('page.pageSize'), seg));
  // proportions
  const preset = RATIOS.find(([r]) => r === er);
  const sel = h('select', { 'aria-label': t('page.proportions') });
  sel.append(new Option(t('page.free'), ''), ...RATIOS.map(([r, label]) => new Option(label.startsWith('ratio.') ? t(label) : label, r)), new Option(t('page.customRatio'), 'custom'));
  sel.value = !k ? '' : preset ? er : 'custom';
  sel.addEventListener('change', () => {
    if (sel.value === 'custom') {
      const w = Math.round(b.w), hh = Math.round(b.h), g = gcd(w, hh) || 1;
      setPageRatio(core, `${w / g}:${hh / g}`);
    } else setPageRatio(core, sel.value);
  });
  const ratioRow = row(t('page.proportions'), sel);
  ratioRow.classList.toggle('set', !!k);
  host.append(ratioRow);
  if (k && !preset) {
    // custom proportions: W : H
    const [rw = '', rh = ''] = er.split(':');
    const a = h('input', { type: 'number', min: '0.1', step: 'any', value: rw, class: 'ratio-in', 'aria-label': t('page.ratioW') });
    const z = h('input', { type: 'number', min: '0.1', step: 'any', value: rh, class: 'ratio-in', 'aria-label': t('page.ratioH') });
    const upd = (): void => {
      if (+a.value > 0 && +z.value > 0) setPageRatio(core, `${+a.value}:${+z.value}`);
    };
    a.addEventListener('change', upd);
    z.addEventListener('change', upd);
    host.append(row('', a, h('span', { class: 'ratio-sep' }, ':'), z));
  }
  // width × height (+ lock)
  const W = h('input', { type: 'number', min: '40', value: String(Math.round(b.w)), disabled: !custom, 'aria-label': t('page.width') });
  const H = h('input', { type: 'number', min: '40', value: String(Math.round(b.h)), disabled: !custom, 'aria-label': t('page.height') });
  if (!custom) W.title = H.title = t('page.fitsContent');
  const apply = (w: number, hh: number): void => {
    const meta = cloneMeta(core.meta);
    resize(meta, w, hh);
    applyMeta(core, t('history.pageSize'), { meta });
  };
  W.addEventListener('change', () => {
    const w = +W.value;
    if (w > 0) apply(w, k ? w / k : c.h ?? b.h);
  });
  H.addEventListener('change', () => {
    const hh = +H.value;
    if (hh > 0) apply(k ? hh * k : c.w ?? b.w, hh);
  });
  const lock = h('button', { type: 'button', class: 'lock-btn' + (k ? ' on' : ''), title: k ? t('page.unlock') : t('page.lock'), 'aria-label': k ? t('page.unlock') : t('page.lock'), 'aria-pressed': String(!!k) },
    icon(k ? I_lock : I_unlock, 15));
  lock.addEventListener('click', () => {
    if (k) {
      applyMeta(core, t('history.pageRatio'), { meta: setPageValue(core, 'ratio', '', '') });
      return;
    }
    const w = Math.round(b.w), hh = Math.round(b.h), g = gcd(w, hh) || 1;
    const named = RATIOS.find(([x]) => Math.abs(ratioOf(x) - w / hh) < 0.005)?.[0]; // name it when it is a known one
    applyMeta(core, t('history.pageRatio'), { meta: setPageValue(core, 'ratio', named ?? `${w / g}:${hh / g}`, '') });
  });
  const wh = row(t('page.wh'), W, lock, H);
  wh.classList.add('page-wh');
  host.append(wh);
}

export function canvasInspector(p: PanelCtx, host: HTMLElement): void {
  const { core } = p;
  const t = core.i18n.t;
  const M = core.model;
  const T = core.result.theme;
  host.append(h('div', { class: 'insp-title' }, t('props.diagram')), h('div', { class: 'insp-sub' }, t('props.nothingSelected')));
  sect(host, t('page.title'));
  const selRow = (label: string, opts: readonly (readonly [string, string])[], cur: string, pick: (v: string) => void): void => {
    const sel = h('select', { 'aria-label': label });
    sel.append(...opts.map(([v, l]) => new Option(l, v)));
    sel.value = cur;
    sel.addEventListener('change', () => {
      const v = sel.value;
      sel.value = cur; // the type switch may be cancelled
      pick(v);
    });
    host.append(row(label, sel));
  };
  if (!M.type) return;
  selRow(t('page.type'), diagramTypeChoices().map(([v, k]) => [v, t(k)] as const), M.type, (v) => void switchDiagramType(core, v as DiagramType));
  const kind = editKind(M.type);
  const dir = kind?.direction?.(M);
  if (dir) selRow(t('page.direction'), FLOW_DIRS.map(([v, k]) => [v, t(k)] as const), dir, (v) => setFlowDirection(core, v as Direction));
  const numbered = kind?.numbered?.(M);
  if (numbered !== undefined) selRow(t('page.numbers'), [['off', t('page.numbersOff')], ['on', t('page.numbersOn')]], numbered ? 'on' : 'off', (v) => setAutonumberOn(core, v === 'on'));
  for (const o of kind?.pageOptions?.(M, core) ?? []) selRow(o.label, o.options, o.value, o.set);
  // the diagram's style (design 006: how its items look; the theme is the viewer's) and its hand-drawn %
  const styles = core.ctx.themes.styles();
  if (styles.length > 1)
    selRow(t('page.style'), styles.map((s) => [s.id, s.name] as const), core.result.styleId, (v) => void applyMeta(core, t('history.pageStyle'), { meta: setPageValue(core, 'style', v, BASE_STYLE_ID) }));
  field(core.i18n, host, 'handDrawn', canvasTarget(p, { handDrawn: T.look.handDrawn }));
  if (!kind?.straight) field(core.i18n, host, 'routing', canvasTarget(p, { routing: 'curved' })); // messages are always straight
  const pageBase = { ...T.canvas };
  for (const f of ['background', 'border']) field(core.i18n, host, f, canvasTarget(p, pageBase));
  pageSizeFields(p, host);
  if (kind?.layout) {
    sect(host, t(kind.layout.title));
    const L = T.sequence.layout;
    const base = { ...L, blockSpan: L.blockSpan || 'full', blockTags: true, composites: 'single' };
    for (const f of kind.layout.fields) field(core.i18n, host, f, canvasTarget(p, base));
  }
  sect(host, t('props.editor'));
  const si = h('input', { type: 'number', min: '0', value: String(core.snap), 'aria-label': t('props.snap') });
  si.addEventListener('input', () => {
    core.uiState.snap.set(Math.max(0, Number(si.value) || 0));
  });
  host.append(row(t('props.snap'), si), h('div', { class: 'hint' }, t('props.metaHint')));
}
