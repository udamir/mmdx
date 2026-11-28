// "All properties" of the selected tile: everything the floating toolbar does not cover, as field rows under the
// tile's gallery. An item style's fields come from the style schema.
import { FIELD_DEFS } from '../core/schema/style-fields.js';
import { h } from '../ui/kit/h.js';
import type { Env } from './env.js';
import { fieldRow } from './fields.js';
import type { TileSel } from './types.js';

/** "All properties" stays open from one item tile to the next (kept with the open cards). */
const PROPS = '@props';

export function renderProps(env: Env): void {
  const sel = env.sel.peek();
  if (!sel) return;
  const { t } = env;
  const p = sel.props;
  p.replaceChildren();
  const d = h('details', { class: 'te-allprops' });
  d.open = env.openCards.has(PROPS);
  d.addEventListener('toggle', () => {
    if (d.open) env.openCards.add(PROPS);
    else env.openCards.delete(PROPS);
  });
  const what = sel.preset ?? t('te.default');
  d.append(h('summary', null, t('te.allProps', { name: what })));
  styleFields(env, d, sel);
  p.append(d);
  env.decorate(p);
}

function styleFields(env: Env, d: HTMLElement, sel: TileSel): void {
  const { draft } = env;
  const path = draft.stylePath(sel);
  const inherited = draft.inheritedFor(sel);
  const inheritable = draft.inheritsFor(sel);
  for (const f of sel.fields) {
    const def = FIELD_DEFS[f];
    if (!def) continue;
    const k = def.key ?? f;
    fieldRow(env, d, { ...def, label: env.tf(`field.${f}`, def.label) }, [...path, k], inherited[k], { inheritable });
  }
}
