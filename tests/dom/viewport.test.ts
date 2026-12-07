// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { Viewport, type WheelMode } from '../../src/dom/viewport.js';

function setup(wheel: WheelMode): { el: HTMLElement; vp: Viewport; seen: boolean[] } {
  const el = document.createElement('div');
  el.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, width: 400, height: 300, right: 400, bottom: 300, toJSON: () => ({}) }) as DOMRect;
  document.body.append(el);
  const seen: boolean[] = [];
  const vp: Viewport = new Viewport(el, { wheel, onChange: () => seen.push(vp.wheeling) });
  return { el, vp, seen };
}

const wheel = (el: Element, o: WheelEventInit): WheelEvent => {
  const ev = new WheelEvent('wheel', { clientX: 100, clientY: 100, bubbles: true, cancelable: true, ...o });
  el.dispatchEvent(ev);
  return ev;
};

afterEach(() => document.body.replaceChildren());

describe('Viewport wheel modes', () => {
  it('always: the wheel pans, ⌘ / Ctrl + wheel zooms', () => {
    const { el, vp } = setup('always');
    wheel(el, { deltaY: 50 });
    expect(vp.state).toEqual({ k: 1, tx: 0, ty: -50 });
    wheel(el, { deltaY: -100, ctrlKey: true });
    expect(vp.state.k).toBeGreaterThan(1);
  });

  it('zoom: the wheel zooms at the pointer; Shift + wheel and a sideways scroll pan', () => {
    const { el, vp } = setup('zoom');
    wheel(el, { deltaY: -100 });
    const k = vp.state.k;
    expect(k).toBeGreaterThan(1);
    // the point under the pointer stays put
    expect((100 - vp.state.tx) / k).toBeCloseTo(100);
    const { tx, ty } = vp.state;
    wheel(el, { deltaY: 40, shiftKey: true });
    expect(vp.state).toEqual({ k, tx: tx - 40, ty });
    wheel(el, { deltaX: 30, deltaY: 5 });
    expect(vp.state).toEqual({ k, tx: tx - 70, ty: ty - 5 });
  });

  it('zoom is the default: the plain wheel zooms, a pinch (Ctrl + wheel) zooms too', () => {
    const el = document.createElement('div');
    document.body.append(el);
    const vp = new Viewport(el);
    expect(wheel(el, { deltaY: -100 }).defaultPrevented).toBe(true);
    const k = vp.state.k;
    expect(k).toBeGreaterThan(1);
    wheel(el, { deltaY: -5, ctrlKey: true });
    expect(vp.state.k).toBeGreaterThan(k);
  });

  it('ctrl leaves the plain wheel to the page; never ignores the wheel', () => {
    const a = setup('ctrl');
    expect(wheel(a.el, { deltaY: 50 }).defaultPrevented).toBe(false);
    expect(a.vp.state).toEqual({ k: 1, tx: 0, ty: 0 });
    const b = setup('never');
    expect(wheel(b.el, { deltaY: 50, ctrlKey: true }).defaultPrevented).toBe(false);
    expect(b.vp.state).toEqual({ k: 1, tx: 0, ty: 0 });
  });

  it('wheeling is true only while a wheel step applies', () => {
    const { el, vp, seen } = setup('always');
    wheel(el, { deltaY: 50 });
    vp.panBy(10, 0);
    expect(seen).toEqual([true, false]);
    expect(vp.wheeling).toBe(false);
  });
});

describe('two-finger pinch (Chrome and Android send pointer events only)', () => {
  // jsdom has no PointerEvent: a MouseEvent with the pointer fields
  const ptr = (el: Element, type: string, id: number, x: number, y: number): void => {
    const ev = new MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true, cancelable: true });
    Object.assign(ev, { pointerId: id, pointerType: 'touch' });
    el.dispatchEvent(ev);
  };

  it('zooms about the fingers\' midpoint and pans with it; lifting a finger ends it', () => {
    const { el, vp, seen } = setup('always');
    vp.set({ k: 1, tx: 0, ty: 0 });
    ptr(el, 'pointerdown', 1, 100, 100);
    ptr(el, 'pointerdown', 2, 200, 100);
    expect(vp.panning).toBe(false);
    // twice as far apart around the same midpoint (150, 100): double the scale, that point stays put
    seen.length = 0;
    ptr(el, 'pointermove', 1, 50, 100);
    ptr(el, 'pointermove', 2, 250, 100);
    expect(vp.state.k).toBeCloseTo(2);
    expect(vp.state.tx).toBeCloseTo(150 - 150 * 2);
    expect(vp.state.ty).toBeCloseTo(100 - 100 * 2);
    expect(seen.every(Boolean)).toBe(true);
    // the fingers move together: the view pans with them
    ptr(el, 'pointermove', 1, 60, 120);
    ptr(el, 'pointermove', 2, 260, 120);
    expect(vp.state.k).toBeCloseTo(2);
    expect(vp.state.ty).toBeCloseTo(-100 + 20);
    ptr(el, 'pointerup', 2, 260, 120);
    const after = { ...vp.state };
    ptr(el, 'pointermove', 1, 90, 150);
    expect(vp.state).toEqual(after);
    ptr(el, 'pointerup', 1, 90, 150);
  });

  it('one finger pans as before', () => {
    const { el, vp } = setup('always');
    vp.set({ k: 1, tx: 0, ty: 0 });
    ptr(el, 'pointerdown', 1, 100, 100);
    ptr(el, 'pointermove', 1, 130, 110);
    expect(vp.state).toMatchObject({ k: 1, tx: 30, ty: 10 });
    ptr(el, 'pointerup', 1, 130, 110);
    expect(vp.panning).toBe(false);
  });
});

describe('the active gate (wheel activation)', () => {
  const ptr = (el: Element, type: string, id: number, x: number, y: number, pointerType: string): Event => {
    const ev = new MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true, cancelable: true });
    Object.assign(ev, { pointerId: id, pointerType });
    el.dispatchEvent(ev);
    return ev;
  };
  const gated = (): { el: HTMLElement; vp: Viewport; on: { v: boolean }; hints: number[] } => {
    const el = document.createElement('div');
    el.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, width: 400, height: 300, right: 400, bottom: 300, toJSON: () => ({}) }) as DOMRect;
    document.body.append(el);
    const on = { v: false }, hints: number[] = [];
    const vp = new Viewport(el, { wheel: 'zoom', active: () => on.v, onInactiveZoom: () => hints.push(1) });
    return { el, vp, on, hints };
  };

  it('not active: the plain, Shift and ⌘ / Ctrl wheel are left to the page; only a zoom asks for the hint', () => {
    const { el, vp, hints } = gated();
    const before = { ...vp.state };
    expect(wheel(el, { deltaY: -100 }).defaultPrevented).toBe(false);
    expect(wheel(el, { deltaY: 40, shiftKey: true }).defaultPrevented).toBe(false);
    expect(hints).toHaveLength(0);
    expect(wheel(el, { deltaY: -5, ctrlKey: true }).defaultPrevented).toBe(false);
    expect(wheel(el, { deltaY: -5, metaKey: true }).defaultPrevented).toBe(false);
    expect(hints).toHaveLength(2);
    expect(vp.state).toEqual(before);
  });

  it('active: the wheel follows its mode', () => {
    const { el, vp, on } = gated();
    on.v = true;
    expect(wheel(el, { deltaY: -100 }).defaultPrevented).toBe(true);
    expect(vp.state.k).toBeGreaterThan(1);
  });

  it('not active: Safari\'s pinch is left to the page', () => {
    const { el, vp, hints } = gated();
    const ev = new Event('gesturestart', { cancelable: true });
    el.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false);
    const ch = Object.assign(new Event('gesturechange', { cancelable: true }), { scale: 2, clientX: 10, clientY: 10 });
    el.dispatchEvent(ch);
    expect(ch.defaultPrevented).toBe(false);
    expect(vp.state.k).toBe(1);
    expect(hints).toHaveLength(1);
  });

  it('not active: a touch drag or pinch is the page\'s; a mouse drag still pans', () => {
    const { el, vp, on } = gated();
    vp.set({ k: 1, tx: 0, ty: 0 });
    expect(ptr(el, 'pointerdown', 1, 100, 100, 'touch').defaultPrevented).toBe(false);
    ptr(el, 'pointerdown', 2, 200, 100, 'touch');
    ptr(el, 'pointermove', 1, 50, 130, 'touch');
    ptr(el, 'pointermove', 2, 250, 130, 'touch');
    expect(vp.state).toEqual({ k: 1, tx: 0, ty: 0 });
    ptr(el, 'pointerup', 1, 50, 130, 'touch');
    ptr(el, 'pointerup', 2, 250, 130, 'touch');
    ptr(el, 'pointerdown', 3, 100, 100, 'mouse');
    ptr(el, 'pointermove', 3, 130, 110, 'mouse');
    expect(vp.state).toEqual({ k: 1, tx: 30, ty: 10 });
    ptr(el, 'pointerup', 3, 130, 110, 'mouse');
    // active: one finger pans
    on.v = true;
    ptr(el, 'pointerdown', 4, 100, 100, 'touch');
    ptr(el, 'pointermove', 4, 110, 100, 'touch');
    expect(vp.state.tx).toBe(40);
  });
});
