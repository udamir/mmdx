// Pan and zoom (A.2 rows 17–18), shared by the viewer and the editor canvas. Instance-scoped; destroy() removes
// every listener and observer.
import type { Rect } from '../core/types.js';
import { observeSize } from './resize.js';
import { ease, reducedMotion, TRANSITION_MS } from './motion.js';

export interface ViewState {
  k: number;
  tx: number;
  ty: number;
}

/**
 * What the wheel does over an active diagram (`wheel`). `zoom`: zooms at the pointer (Shift + wheel and a sideways
 * scroll pan); `ctrl`: only ⌘ / Ctrl + wheel or a pinch zooms, the plain wheel scrolls the page; `always`: the wheel
 * pans and ⌘ / Ctrl + wheel zooms; `never`: the wheel is ignored.
 */
export type WheelMode = 'ctrl' | 'always' | 'zoom' | 'never';

/**
 * When the wheel, a pinch and a touch drag reach the diagram. `focus`: once it is active (clicked, tapped or focused
 * with the keyboard) until the focus leaves it or Esc; till then it scrolls with the page like an image. `always`: at
 * once (a component that fills the page).
 */
export type WheelActivation = 'focus' | 'always';

export interface ViewportOptions {
  minK?: number;
  maxK?: number;
  /** Margin kept around the content by fit(), in screen px. */
  pad?: number;
  /**
   * `zoom` (default, every product): plain wheel zooms at the pointer; Shift+wheel and a sideways scroll pan;
   * ⌘/Ctrl+wheel and a trackpad pinch zoom. `ctrl`: only ⌘/Ctrl+wheel (and trackpad pinch) zooms; plain scrolling is
   * left to the page, so a docs page never traps the scroll. `always`: plain wheel pans and ⌘/Ctrl+wheel zooms.
   * `never`: wheel is ignored.
   */
  wheel?: WheelMode;
  /** Primary-button drag on the element pans (viewer, Hand tool). */
  panOnDrag?: boolean;
  /** Extra insets (open side panels) that fit() keeps clear, in screen px. */
  insets?: () => { left: number; right: number; top: number; bottom: number };
  onChange?: (v: ViewState) => void;
  /**
   * Whether scrolling over the element reaches the view (default: always). While it is false the element is inert to
   * scrolling, like an image: the wheel (with Shift or ⌘ / Ctrl too), Safari's pinch and touch drags are left to the
   * page; a mouse drag still pans.
   */
  active?: () => boolean;
  /** A ⌘ / Ctrl + wheel or a pinch that was left to the page because the view is not active (a hint may show). */
  onInactiveZoom?: () => void;
}

export class Viewport {
  readonly state: ViewState = { k: 1, tx: 0, ty: 0 };
  /** Keep fitting the content (e.g. on resize) until the user pans or zooms. */
  auto = true;
  /** True while a wheel or pinch step applies: one of a burst, which the canvas may show cheaply until it rests. */
  wheeling = false;
  private bounds: Rect | null = null;
  private drag: { x: number; y: number; tx: number; ty: number; id: number } | null = null;
  private gestureScale = 1;
  /** The pointers down (touch): two make a pinch, which zooms about their midpoint and pans with it. */
  private readonly down = new Map<number, { x: number; y: number }>();
  private pinch: { dist: number; mid: { x: number; y: number }; k: number; tx: number; ty: number } | null = null;
  /** The animation frame of a fit gliding to its place (0: none). */
  private glide = 0;
  private readonly unobserve: () => void;
  private readonly ac = new AbortController();
  private readonly o: Required<Omit<ViewportOptions, 'insets' | 'onChange' | 'active' | 'onInactiveZoom'>> & {
    insets: ViewportOptions['insets'] | undefined;
    onChange: ViewportOptions['onChange'] | undefined;
    active: ViewportOptions['active'] | undefined;
    onInactiveZoom: ViewportOptions['onInactiveZoom'] | undefined;
  };

  constructor(private readonly el: Element, opts: ViewportOptions = {}) {
    this.o = {
      minK: opts.minK ?? 0.1,
      maxK: opts.maxK ?? 4,
      pad: opts.pad ?? 20,
      wheel: opts.wheel ?? 'zoom',
      panOnDrag: opts.panOnDrag ?? true,
      insets: opts.insets,
      onChange: opts.onChange,
      active: opts.active,
      onInactiveZoom: opts.onInactiveZoom,
    };
    const sig = { signal: this.ac.signal };
    el.addEventListener('wheel', (e) => this.onWheel(e as WheelEvent), { passive: false, signal: this.ac.signal });
    el.addEventListener('pointerdown', (e) => this.onDown(e as PointerEvent), sig);
    el.addEventListener('pointermove', (e) => this.onMove(e as PointerEvent), sig);
    el.addEventListener('pointerup', (e) => this.onUp(e as PointerEvent), sig);
    el.addEventListener('pointercancel', (e) => this.onUp(e as PointerEvent), sig);
    // Safari trackpad pinch (left to the page, which zooms, while the view is not active)
    el.addEventListener('gesturestart', (e) => {
      if (!this.live) {
        this.o.onInactiveZoom?.();
        return;
      }
      e.preventDefault();
      this.gestureScale = 1;
    }, sig);
    el.addEventListener('gesturechange', (e) => {
      if (!this.live) return;
      e.preventDefault();
      const g = e as Event & { scale: number; clientX: number; clientY: number };
      const p = this.local(g);
      this.wheeling = true;
      try {
        this.zoomAt(g.scale / this.gestureScale, p.x, p.y);
      } finally {
        this.wheeling = false;
      }
      this.gestureScale = g.scale;
    }, sig);
    // a resize while the view glides to a fit (panels sliding) goes on gliding to the new fit
    this.unobserve = observeSize(el, () => {
      if (this.auto) this.fit(!!this.glide);
    });
  }

  setOptions(opts: Partial<Pick<ViewportOptions, 'wheel' | 'panOnDrag'>>): void {
    if (opts.wheel) this.o.wheel = opts.wheel;
    if (opts.panOnDrag !== undefined) this.o.panOnDrag = opts.panOnDrag;
  }

  /** Scrolling over the element reaches the view (the `active` option). */
  private get live(): boolean {
    return this.o.active?.() ?? true;
  }

  get size(): { w: number; h: number } {
    const r = this.el.getBoundingClientRect();
    return { w: r.width || (this.el as HTMLElement).clientWidth || 0, h: r.height || (this.el as HTMLElement).clientHeight || 0 };
  }

  /**
   * Sets the content box; fits when it is the first content, when `fit` is asked, or while in auto mode. `animate`: the
   * view glides to the new fit (a picture switching to another version) instead of jumping.
   */
  setBounds(b: Rect, opts: { fit?: boolean; animate?: boolean } = {}): void {
    const first = !this.bounds;
    this.bounds = b;
    if (first || opts.fit || this.auto) this.fit(!first && !!opts.animate);
  }

  fit(animate = false): void {
    const b = this.bounds;
    if (!b || !b.w || !b.h) return;
    const { w, h } = this.size;
    if (!w || !h) return;
    const ins = this.o.insets?.() ?? { left: 0, right: 0, top: 0, bottom: 0 };
    const aw = Math.max(40, w - ins.left - ins.right - 2 * this.o.pad);
    const ah = Math.max(40, h - ins.top - ins.bottom - 2 * this.o.pad);
    const k = clampK(Math.min(aw / b.w, ah / b.h), this.o.minK, this.o.maxK);
    this.auto = true;
    const to = { k, tx: ins.left + this.o.pad + (aw - b.w * k) / 2 - b.x * k, ty: ins.top + this.o.pad + (ah - b.h * k) / 2 - b.y * k };
    if (animate && typeof requestAnimationFrame !== 'undefined' && !reducedMotion()) this.glideTo(to);
    else this.set(to);
  }

  /** Moves the view to `to` over a transition; any other change of the view (pan, zoom, fit) stops it. */
  private glideTo(to: ViewState): void {
    this.stopGlide();
    const from = { ...this.state };
    let t0 = -1;
    const step = (now: number): void => {
      if (t0 < 0) t0 = now;
      const p = Math.min(1, (now - t0) / TRANSITION_MS);
      const e = ease(p);
      this.apply({ k: from.k + (to.k - from.k) * e, tx: from.tx + (to.tx - from.tx) * e, ty: from.ty + (to.ty - from.ty) * e });
      this.glide = p < 1 ? requestAnimationFrame(step) : 0;
    };
    this.glide = requestAnimationFrame(step);
  }

  private stopGlide(): void {
    if (!this.glide) return;
    cancelAnimationFrame(this.glide);
    this.glide = 0;
  }

  zoomAt(f: number, x: number, y: number): void {
    const v = this.state;
    const k = clampK(v.k * f, this.o.minK, this.o.maxK);
    this.auto = false;
    this.set({ k, tx: x - (x - v.tx) * (k / v.k), ty: y - (y - v.ty) * (k / v.k) });
  }

  zoomTo(k: number): void {
    const { w, h } = this.size;
    this.zoomAt(k / this.state.k, w / 2, h / 2);
  }

  panBy(dx: number, dy: number): void {
    this.auto = false;
    this.set({ k: this.state.k, tx: this.state.tx + dx, ty: this.state.ty + dy });
  }

  set(v: ViewState): void {
    this.stopGlide();
    this.apply(v);
  }

  private apply(v: ViewState): void {
    this.state.k = v.k;
    this.state.tx = v.tx;
    this.state.ty = v.ty;
    this.o.onChange?.(this.state);
  }

  /** Screen (client) point → diagram coordinates. */
  toDiagram(clientX: number, clientY: number): { x: number; y: number } {
    const r = this.el.getBoundingClientRect(), v = this.state;
    return { x: (clientX - r.left - v.tx) / v.k, y: (clientY - r.top - v.ty) / v.k };
  }

  /** Starts a pan drag from a pointer event (Hand tool, Space+drag, middle button, empty canvas). */
  startPan(ev: PointerEvent): void {
    try {
      (this.el as Element & { setPointerCapture(id: number): void }).setPointerCapture(ev.pointerId);
    } catch {
      // the pointer may already be released
    }
    this.drag = { x: ev.clientX, y: ev.clientY, tx: this.state.tx, ty: this.state.ty, id: ev.pointerId };
    this.el.classList.add('panning');
  }

  get panning(): boolean {
    return this.drag !== null;
  }

  destroy(): void {
    this.stopGlide();
    this.ac.abort();
    this.unobserve();
  }

  private local(ev: { clientX: number; clientY: number }): { x: number; y: number } {
    const r = this.el.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  }

  private onWheel(ev: WheelEvent): void {
    const mod = ev.ctrlKey || ev.metaKey;
    const mode = this.o.wheel;
    if (mode === 'never' || (mode === 'ctrl' && !mod)) return;
    // not active: the page scrolls (or zooms, ⌘ / Ctrl), as over an image
    if (!this.live) {
      if (mod) this.o.onInactiveZoom?.();
      return;
    }
    // `zoom`: a mostly vertical scroll without Shift zooms; Shift and sideways scrolls pan
    const zoom = mod || (mode === 'zoom' && !ev.shiftKey && Math.abs(ev.deltaY) >= Math.abs(ev.deltaX));
    ev.preventDefault();
    const p = this.local(ev);
    this.wheeling = true;
    try {
      // trackpad pinch arrives as Ctrl+wheel with small steps: zoom faster per step
      if (zoom) this.zoomAt(Math.exp(-ev.deltaY * (Math.abs(ev.deltaY) < 40 ? 0.012 : 0.0022)), p.x, p.y);
      // Shift+wheel of a mouse the browser did not turn sideways itself
      else if (mode === 'zoom' && ev.shiftKey && !ev.deltaX) this.panBy(-ev.deltaY, 0);
      else this.panBy(-ev.deltaX, -ev.deltaY);
    } finally {
      this.wheeling = false;
    }
  }

  private onDown(ev: PointerEvent): void {
    // a touch on a view that is not active scrolls the page (touch-action lets it): a tap activates it
    if (ev.pointerType === 'touch' && !this.live) return;
    if (ev.pointerType === 'touch' && ev.button === 0) {
      this.down.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      // a second finger: the pan becomes a pinch (Chrome and Android send no gesture events)
      if (this.down.size === 2) {
        ev.preventDefault();
        this.endDrag();
        try {
          (this.el as Element & { setPointerCapture(id: number): void }).setPointerCapture(ev.pointerId);
        } catch {
          // best-effort
        }
        this.startPinch();
        return;
      }
      if (this.down.size > 2) return;
    }
    const middle = ev.button === 1;
    if (!middle && (ev.button !== 0 || !this.o.panOnDrag)) return;
    ev.preventDefault(); // no text selection while panning
    this.startPan(ev);
  }

  private startPinch(): void {
    const [a, b] = [...this.down.values()] as [{ x: number; y: number }, { x: number; y: number }];
    const v = this.state;
    this.pinch = { dist: Math.hypot(b.x - a.x, b.y - a.y) || 1, mid: this.local({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }), k: v.k, tx: v.tx, ty: v.ty };
  }

  private onMove(ev: PointerEvent): void {
    if (this.down.has(ev.pointerId)) this.down.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    const p = this.pinch;
    if (p && this.down.size === 2) {
      const [a, b] = [...this.down.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const k = clampK(p.k * (Math.hypot(b.x - a.x, b.y - a.y) / p.dist), this.o.minK, this.o.maxK);
      const mid = this.local({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 });
      // the diagram point under the fingers' first midpoint stays under their midpoint
      const px = (p.mid.x - p.tx) / p.k, py = (p.mid.y - p.ty) / p.k;
      this.auto = false;
      this.wheeling = true;
      try {
        this.set({ k, tx: mid.x - px * k, ty: mid.y - py * k });
      } finally {
        this.wheeling = false;
      }
      return;
    }
    const d = this.drag;
    if (!d || d.id !== ev.pointerId) return;
    this.auto = false;
    this.set({ k: this.state.k, tx: d.tx + ev.clientX - d.x, ty: d.ty + ev.clientY - d.y });
  }

  private onUp(ev: PointerEvent): void {
    this.down.delete(ev.pointerId);
    if (this.pinch) {
      if (this.down.size < 2) this.pinch = null;
      return;
    }
    this.endDrag();
  }

  private endDrag(): void {
    if (!this.drag) return;
    this.drag = null;
    this.el.classList.remove('panning');
  }
}

const clampK = (k: number, min: number, max: number): number => Math.min(max, Math.max(min, k));
