// A card of the main column: a Disclosure whose body is built on first open, with a "n changed" badge (the theme's
// own values in it) and the theme paths it shows in `data-dirty` (marked while they have unsaved changes).
import { createDisclosure } from '../../ui/blocks/disclosure.js';
import { h } from '../../ui/kit/h.js';
import type { Env } from '../env.js';
import { obj, slug } from '../util.js';

export interface CardOptions {
  key: string;
  title: string;
  fill: (box: HTMLElement) => void;
  hint?: string | null;
  /** Opening the card (e.g. shows its diagram type in the preview). */
  onOpen?: (() => void) | null;
  /** The theme paths it shows. */
  dirty: readonly string[];
}

/** How many of the theme's own values a card shows. */
function changedCount(env: Env, key: string): number {
  const raw = env.draft.current() ?? {};
  if (key === 'page') return ['appearance', 'counterpart'].filter((k) => raw[k] !== undefined).length;
  // the palette, the style's look and canvas: their own values
  if (!key.includes('.')) return Object.keys(obj(raw[key])).length;
  const [type, item] = key.split('.') as [string, string];
  return Object.keys(obj(obj(raw[type])[item])).length;
}

export function card(env: Env, o: CardOptions): HTMLElement {
  const n = changedCount(env, o.key);
  const d = createDisclosure({
    title: o.title,
    open: env.openCards.has(o.key),
    id: `te-card-${slug(o.key)}-${env.ctx.idPrefix}`,
    class: 'te-card', headClass: 'te-card-head', bodyClass: 'te-card-body',
    headAttrs: { 'data-card': o.key },
    badge: n && !env.draft.isBase() ? env.t('te.changed', { n }) : null,
    fill: (body) => {
      if (o.hint) body.append(h('div', { class: 'te-hint' }, o.hint));
      o.fill(body);
      env.decorate(body);
    },
    onToggle: (open) => {
      if (!open) return void env.openCards.delete(o.key);
      env.openCards.add(o.key);
      for (const g of env.galleries) if (d.body.contains(g.el)) g.wake();
      o.onOpen?.();
    },
  });
  env.scope().add(() => d.destroy());
  d.el.dataset['dirty'] = o.dirty.join('|');
  return d.el;
}
