// Small helpers of the theme and style editors: plain objects, ids, and the events they dispatch.
export type Obj = Record<string, unknown>;
export const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
export const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));
export const slug = (s: string): string => s.toLowerCase().trim().replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'theme';
export const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));
/** The same JSON (key order included: the editors build their files in a fixed order). */
export const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Dispatches a bubbling, composed event; false when a listener cancelled it. */
export const emit = <M, K extends keyof M & string>(target: EventTarget, type: K, detail: M[K] extends CustomEvent<infer D> ? D : never, cancelable = false): boolean =>
  target.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true, cancelable }));
