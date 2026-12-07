// The preview half of the theme and style editors: diagram-type tabs (the theme editor) or a type the host sets — with
// previous / next arrows, its name and position dots to go through the types, or alone (the style editor's pages) —,
// one large picture and a strip of the same diagram in every variant (the theme editor: the theme in each style; the
// style editor: the style in each theme). A thumbnail picks the variant of the large picture. Edits ask for a repaint (`refresh`), done once per animation
// frame; a picture is drawn again only when what it shows changed (its type, its variant's look or its sample).
import { splitSource } from '../core/meta/index.js';
import { parse } from '../core/parse/index.js';
import type { CoreContext } from '../core/context.js';
import { renderContext } from '../core/pipeline.js';
import { render } from '../core/render/index.js';
import type { ResolvedTheme } from '../core/theme/types.js';
import type { DiagramType } from '../core/types.js';
import { patchChildren } from '../dom/patch.js';
import type { Translate } from '../ui/blocks/block.js';
import { createTabs } from '../ui/blocks/tabs.js';
import { h } from '../ui/kit/h.js';
import { signal, type Signal } from '../reactive/signal.js';
import { TYPES } from './constants.js';

const NS = 'http://www.w3.org/2000/svg';

export interface PreviewVariant {
  id: string;
  label: string;
}

/** How a variant looks now: the theme and style composed, and a key that changes whenever the picture would. */
export interface VariantLook {
  theme: ResolvedTheme;
  key: string;
}

export interface PreviewOptions {
  ctx: CoreContext;
  t: Translate;
  /** The strip's heading ("Your theme in each style"). */
  heading: string;
  variants(): readonly PreviewVariant[];
  /** The variant of the large picture. */
  selected: Signal<string>;
  look(variant: string): VariantLook | null;
  /** The sample diagram of a type. */
  sample(type: DiagramType): string;
  /**
   * How the type is picked: `tabs` (default) a tab per type; `cycle` the host sets it (`show`), and either previous /
   * next arrows, its name and position dots (←/→ while the preview has the focus) go through `types`, or it is alone.
   */
  nav?: 'tabs' | 'cycle';
  /** The types `cycle` goes through (default: every type). */
  types?: readonly DiagramType[];
  /** The type changed by the arrows, the dots or the keys. */
  onType?: (type: DiagramType) => void;
}

interface Tile {
  el: HTMLElement;
  box: HTMLElement;
  variant: () => string;
  key: string;
}

/** Runs `f` on the next animation frame; returns the way to cancel it. */
function frame(f: () => void): () => void {
  if (typeof requestAnimationFrame === 'function') {
    const id = requestAnimationFrame(f);
    return () => cancelAnimationFrame(id);
  }
  const id = setTimeout(f, 16);
  return () => clearTimeout(id);
}

export class PreviewPane {
  readonly el: HTMLElement;
  readonly type = signal<DiagramType>('flowchart');
  private readonly big: Tile;
  private readonly strip: HTMLElement;
  private readonly thumbs = new Map<string, Tile>();
  private readonly tabs: ReturnType<typeof createTabs<DiagramType>> | null = null;
  private readonly cycle: { el: HTMLElement; name: HTMLElement; dots: HTMLElement; arrows: HTMLButtonElement[] } | null = null;
  private cycling = true;
  private parsed = new Map<string, { doc: ReturnType<typeof splitSource>['doc']; model: ReturnType<typeof parse> }>();
  private queued: (() => void) | null = null;
  private gone = false;
  private seq = 0;

  constructor(private readonly o: PreviewOptions) {
    const { t } = o;
    let bar: HTMLElement;
    if (o.nav === 'cycle') {
      this.cycle = this.cycleBar();
      bar = this.cycle.el;
    } else {
      this.tabs = createTabs<DiagramType>({
        label: t('te.diagramType'), class: 'ed-tabs', value: this.type,
        tabs: TYPES.map((type) => ({ value: type, label: typeName(t, type) })),
        onChange: (type) => {
          this.type.set(type);
          this.refresh();
        },
      });
      bar = this.tabs.el;
    }
    this.big = this.tile('ed-big', () => o.selected.peek());
    this.big.el.setAttribute('role', 'img');
    this.strip = h('div', { class: 'ed-strip', role: 'group', 'aria-label': o.heading });
    // cycling: the arrows over the sides of the large picture
    const stage = this.cycle ? h('div', { class: 'ed-stage' }, this.cycle.arrows[0]!, this.big.el, this.cycle.arrows[1]!) : this.big.el;
    this.el = h('section', { class: 'ed-preview', 'aria-label': t('te.preview') },
      h('div', { class: 'ed-pbar' }, bar), stage, h('div', { class: 'ed-strip-h' }, o.heading), this.strip);
    if (this.cycle) {
      // ←/→ go through the types while the large picture or the bar has the focus
      this.big.el.tabIndex = 0;
      this.el.addEventListener('keydown', (ev) => {
        if (!this.cycling || ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey || (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight')) return;
        if (!(ev.target instanceof Node) || this.strip.contains(ev.target)) return;
        ev.preventDefault();
        this.step(ev.key === 'ArrowLeft' ? -1 : 1);
      });
      this.syncCycle();
    }
    this.syncStrip();
  }

  /** `cycle`: shows `type`, with the arrows and the dots (`cycle`) or alone. */
  show(type: DiagramType, cycle: boolean): void {
    this.cycling = cycle;
    if (this.type.peek() !== type) this.type.set(type);
    this.syncCycle();
    this.refresh();
  }

  /** `cycle`: the previous (-1) or next (1) type. */
  step(by: number): void {
    const types = this.cycleTypes();
    const i = types.indexOf(this.type.peek());
    this.go(types[(i + by + types.length) % types.length]!);
  }

  private cycleTypes(): readonly DiagramType[] {
    return this.o.types ?? TYPES;
  }

  private go(type: DiagramType): void {
    this.type.set(type);
    this.syncCycle();
    this.refresh();
    this.o.onType?.(type);
  }

  private cycleBar(): NonNullable<PreviewPane['cycle']> {
    const { t } = this.o;
    const arrow = (by: number): HTMLButtonElement => {
      const label = t(by < 0 ? 'te.prevType' : 'te.nextType');
      const b = h('button', { type: 'button', class: `ed-arrow ${by < 0 ? 'prev' : 'next'}`, title: label, 'aria-label': label }, by < 0 ? '\u2039' : '\u203A');
      b.addEventListener('click', () => this.step(by));
      return b;
    };
    const arrows = [arrow(-1), arrow(1)];
    const name = h('span', { class: 'ed-ctype', 'aria-live': 'polite' });
    const dots = h('span', { class: 'ed-cdots', role: 'group', 'aria-label': t('te.diagramType') });
    const el = h('div', { class: 'ed-cycle' }, name, dots);
    return { el, name, dots, arrows };
  }

  /** The cycle bar: the type's name, its dot, the arrows shown while cycling. */
  private syncCycle(): void {
    const c = this.cycle;
    if (!c) return;
    const { t } = this.o;
    const types = this.cycleTypes(), cur = this.type.peek();
    c.name.textContent = typeName(t, cur);
    c.el.classList.toggle('single', !this.cycling);
    for (const a of c.arrows) a.hidden = !this.cycling;
    c.dots.hidden = !this.cycling;
    if (c.dots.childElementCount !== types.length) c.dots.replaceChildren(...types.map((type) => {
      const d = h('button', { type: 'button', class: 'ed-cdot', 'data-type': type, title: typeName(t, type), 'aria-label': typeName(t, type) });
      d.addEventListener('click', () => this.go(type));
      return d;
    }));
    for (const d of Array.from(c.dots.children)) {
      const on = (d as HTMLElement).dataset['type'] === cur;
      d.classList.toggle('on', on);
      d.setAttribute('aria-pressed', String(on));
    }
  }

  /** Rebuilds the thumbnails (the variants changed: styles or themes loaded, one saved). */
  syncStrip(): void {
    const variants = this.o.variants();
    const ids = new Set(variants.map((v) => v.id));
    for (const [id, tile] of this.thumbs) if (!ids.has(id)) {
      tile.el.remove();
      this.thumbs.delete(id);
    }
    const els = variants.map((v) => {
      let tile = this.thumbs.get(v.id);
      if (!tile) {
        tile = this.tile('ed-thumb', () => v.id, 'button');
        tile.el.addEventListener('click', () => this.pick(v.id));
        tile.el.append(h('span', { class: 'ed-cap' }));
        this.thumbs.set(v.id, tile);
      }
      tile.el.querySelector('.ed-cap')!.textContent = v.label;
      tile.el.setAttribute('aria-label', v.label);
      return tile.el;
    });
    this.strip.replaceChildren(...els);
    this.refresh();
  }

  /** Makes `id` the large picture. */
  pick(id: string): void {
    this.o.selected.set(id);
    this.refresh();
  }

  /** Repaints what changed, on the next animation frame. */
  refresh(): void {
    if (this.queued || this.gone) return;
    this.queued = frame(() => {
      this.queued = null;
      this.flush();
    });
  }

  /** Repaints what changed now. */
  flush(): void {
    if (this.gone) return;
    const sel = this.o.selected.peek();
    for (const [id, tile] of this.thumbs) {
      const on = id === sel;
      tile.el.classList.toggle('on', on);
      tile.el.setAttribute('aria-pressed', String(on));
      this.paint(tile);
    }
    this.big.el.setAttribute('aria-label', this.o.t('te.previewOf', { name: this.o.variants().find((v) => v.id === sel)?.label ?? sel }));
    this.paint(this.big);
  }

  destroy(): void {
    this.gone = true;
    this.queued?.();
    this.queued = null;
    this.tabs?.destroy();
  }

  private tile(cls: string, variant: () => string, tag: 'div' | 'button' = 'div'): Tile {
    const box = h('div', { class: 'ed-tile-svg' });
    const el = tag === 'button' ? h('button', { type: 'button', class: `ed-tile ${cls}` }, box) : h('div', { class: `ed-tile ${cls}` }, box);
    return { el, box, variant, key: '' };
  }

  private sampleOf(type: DiagramType): { doc: ReturnType<typeof splitSource>['doc']; model: ReturnType<typeof parse>; text: string } {
    const text = this.o.sample(type);
    let p = this.parsed.get(text);
    if (!p) {
      const { doc } = splitSource(text);
      p = { doc, model: parse(doc.code) };
      this.parsed.set(text, p);
    }
    return { ...p, text };
  }

  /** Draws a tile when what it shows changed. */
  private paint(tile: Tile): void {
    const variant = tile.variant();
    const type = this.type.peek();
    const look = this.o.look(variant);
    if (!look) return;
    const { doc, model, text } = this.sampleOf(type);
    const key = `${type}\u0000${look.key}\u0000${text}`;
    if (tile.key === key) return;
    tile.key = key;
    tile.el.dataset['variant'] = variant;
    tile.el.dataset['type'] = type;
    try {
      if (!model.type) throw new Error(model.diagnostics.find((d) => d.severity === 'error')?.message ?? this.o.t('te.notDiagram'));
      const T = look.theme;
      const meta = { ...doc.meta, canvas: { ...doc.meta.canvas } };
      delete meta.canvas.theme;
      delete meta.canvas.style;
      // each picture its own ids: markers and fill patterns of another theme must not be picked up
      const rctx = { ...renderContext(this.o.ctx, T, { ...doc, meta }), idPrefix: `${this.o.ctx.idPrefix}p${++this.seq}-` };
      const res = render(model, meta, T, rctx);
      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      // the drawing, not the page around it: small diagrams fill the tile
      const b = res.contentBounds;
      const pad = Math.max(b.w, b.h) * 0.04 + 10;
      svg.setAttribute('viewBox', `${b.x - pad} ${b.y - pad} ${b.w + 2 * pad} ${b.h + 2 * pad}`);
      const defs = document.createElementNS(NS, 'defs');
      const g = document.createElementNS(NS, 'g');
      patchChildren(defs, res.defs);
      patchChildren(g, res.body);
      svg.append(defs, g);
      tile.box.replaceChildren(svg);
      tile.box.style.background = backgroundOf(T);
      tile.el.classList.remove('err');
    } catch (e) {
      tile.box.replaceChildren(h('span', { class: 'ed-tile-err' }, this.o.t('te.previewErr', { msg: e instanceof Error ? e.message : String(e) })));
      tile.el.classList.add('err');
    }
  }
}

/** A type's name in the UI (a kind plugin's type: its id). */
function typeName(t: Translate, type: DiagramType): string {
  return t(`te.${type}`) === `te.${type}` ? type : t(`te.${type}`);
}

/** The page a theme draws on: its canvas colour, else its page colour. */
function backgroundOf(T: ResolvedTheme): string {
  const c = T.canvas.background;
  if (typeof c === 'string' && c && c !== 'none' && c !== 'transparent') return c;
  return T.palette['page'] ?? T.palette['paper'] ?? '#ffffff';
}
