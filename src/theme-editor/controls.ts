// The controls of the editors' left column, as small DOM builders: a labelled field, a row of fields, segmented
// buttons, a slider with its value and ends, a colour swatch (the native colour input under a chip), a select with
// option groups, a disclosure filled on first open and the fill-style pictograms.
import { h, s } from '../ui/kit/h.js';

let uid = 0;
const nextId = (p: string): string => `${p}-${++uid}`;

/** A label over its control. */
export function field(label: string, control: HTMLElement, cls = ''): HTMLElement {
  const id = control.id || nextId('ed-f');
  if (control instanceof HTMLInputElement || control instanceof HTMLSelectElement) control.id = id;
  const lab = control instanceof HTMLInputElement || control instanceof HTMLSelectElement
    ? h('label', { for: id }, label)
    : h('span', { class: 'ed-label' }, label);
  return h('div', { class: `ed-f ${cls}`.trim() }, lab, control);
}

export const row = (...kids: (HTMLElement | null)[]): HTMLElement => h('div', { class: 'ed-row' }, ...kids);
export const heading = (text: string, note?: string): HTMLElement => h('h4', { class: 'ed-h' }, text, note ? h('small', null, ` ${note}`) : null);

export interface SegHandle<V> {
  el: HTMLElement;
  set(v: V): void;
}

/** Exclusive buttons (`aria-pressed`). */
export function seg<V extends string | number>(label: string, options: readonly (readonly [V, string])[], value: V, onChange: (v: V) => void): SegHandle<V> {
  const el = h('div', { class: 'ed-seg', role: 'group', 'aria-label': label });
  const buttons = options.map(([v, l]) => {
    const b = h('button', { type: 'button', 'data-value': String(v) }, l);
    b.addEventListener('click', () => {
      set(v);
      onChange(v);
    });
    return b;
  });
  const set = (v: V): void => {
    buttons.forEach((b, i) => {
      const on = options[i]![0] === v;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
  };
  el.append(...buttons);
  set(value);
  return { el, set };
}

export interface SliderOptions {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  fmt: (v: number) => string;
  ends?: readonly [string, string];
  onInput: (v: number) => void;
  /** The drag ended (one undo step). */
  onChange?: () => void;
}

/** A range input under its label and value, with the meaning of its two ends. */
export function slider(o: SliderOptions): { el: HTMLElement; set(v: number): void } {
  const out = h('output', null, o.fmt(o.value));
  const id = nextId('ed-r');
  const input = h('input', { id, type: 'range', min: String(o.min), max: String(o.max), step: String(o.step) });
  input.value = String(o.value);
  input.addEventListener('input', () => {
    out.textContent = o.fmt(Number(input.value));
    o.onInput(Number(input.value));
  });
  if (o.onChange) input.addEventListener('change', o.onChange);
  const el = h('div', { class: 'ed-f ed-slider' }, h('div', { class: 'ed-slider-h' }, h('label', { for: id }, o.label), out), input,
    o.ends ? h('div', { class: 'ed-ends' }, h('span', null, o.ends[0]), h('span', null, o.ends[1])) : null);
  return {
    el,
    set(v) {
      input.value = String(v);
      out.textContent = o.fmt(v);
    },
  };
}

/** A colour chip over a native colour input. */
export function chip(label: string, value: string, onInput: (v: string) => void, cls = ''): { el: HTMLElement; input: HTMLInputElement; set(v: string): void } {
  const input = h('input', { type: 'color', 'aria-label': label });
  input.value = value;
  const el = h('label', { class: `ed-chip ${cls}`.trim(), title: label }, input);
  el.style.setProperty('--c', value);
  input.addEventListener('input', () => {
    el.style.setProperty('--c', input.value);
    onInput(input.value);
  });
  return {
    el, input,
    set(v) {
      input.value = v;
      el.style.setProperty('--c', v);
    },
  };
}

export type SelectOption = readonly [value: string, label: string];
export type SelectGroup = { group: string; options: readonly SelectOption[] };

/** A select; entries are options or groups of options (empty groups are left out). */
export function select(label: string, entries: readonly (SelectOption | SelectGroup)[], value: string, onChange: (v: string) => void): HTMLSelectElement {
  const el = h('select', { 'aria-label': label });
  for (const e of entries) {
    if ('group' in e) {
      if (!e.options.length) continue;
      const g = h('optgroup', { label: e.group });
      for (const [v, l] of e.options) g.append(new Option(l, v));
      el.append(g);
    } else el.append(new Option(e[1], e[0]));
  }
  el.value = value;
  el.addEventListener('change', () => onChange(el.value));
  return el;
}

/** A disclosure whose body is built the first time it opens. */
export function disclosure(title: string, sub: string, fill: (body: HTMLElement) => void, open = false): HTMLDetailsElement {
  const body = h('div', { class: 'ed-adv' });
  const d = h('details', { class: 'ed-disc' }, h('summary', null, h('span', null, title), h('small', null, sub)), body);
  let filled = false;
  const go = (): void => {
    if (filled || !d.open) return;
    filled = true;
    fill(body);
  };
  d.addEventListener('toggle', go);
  if (open) {
    d.open = true;
    go();
  }
  return d;
}

/** A fill style's pictogram: a rounded box painted that way. */
export function fillIcon(kind: string): SVGElement {
  const id = nextId('ed-fp');
  const line = (attrs: Record<string, string>): SVGElement => s('path', { fill: 'none', stroke: 'currentColor', ...attrs });
  const pattern = (attrs: Record<string, string>, ...kids: SVGElement[]): SVGElement => s('pattern', { id, patternUnits: 'userSpaceOnUse', ...attrs }, ...kids);
  const pats: Record<string, SVGElement | null> = {
    hachure: pattern({ width: '5', height: '5', patternTransform: 'rotate(-45)' }, line({ d: 'M0 0V5', 'stroke-width': '1.4' })),
    'cross-hatch': pattern({ width: '5', height: '5', patternTransform: 'rotate(45)' }, line({ d: 'M0 0V5M0 0H5', 'stroke-width': '1.2' })),
    dots: pattern({ width: '5', height: '5' }, s('circle', { cx: '2.5', cy: '2.5', r: '1.1', fill: 'currentColor' })),
    zigzag: pattern({ width: '6', height: '5' }, line({ d: 'M0 4L1.5 1L3 4L4.5 1L6 4', 'stroke-width': '1.1' })),
  };
  const pat = pats[kind] ?? null;
  const fill = kind === 'solid' ? 'currentColor' : pat ? `url(#${id})` : 'none';
  const rect = s('rect', { x: '2', y: '2', width: '24', height: '16', rx: '3', fill, stroke: 'currentColor', 'stroke-width': '1.4' });
  if (kind === 'solid') rect.setAttribute('fill-opacity', '.35');
  return s('svg', { viewBox: '0 0 28 20', width: '28', height: '20', 'aria-hidden': 'true', class: 'ed-fill-ic' }, ...(pat ? [s('defs', null, pat)] : []), rect);
}
