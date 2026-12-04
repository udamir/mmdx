// The look of ER attributes (highlights in the table's metadata, keyed by attribute name), shared by the attribute
// toolbar of table editing and the attribute style popup of the Properties panel.
import type { AttrHighlight } from '../../core/meta/types.js';
import { cloneMeta, ensure, tidy } from '../../core/ops/meta-util.js';
import type { EditorCore } from '../core.js';
import { applyMeta } from '../ops/doc.js';

/**
 * Writes look keys (`color`, `bold`, `italic`, `underline`, `fontFamily`, `fontSize`) into the highlights of the named
 * attributes of table `id`, one history step. Undefined, '' or false removes a key (false is the default).
 */
export function writeAttrLook(core: EditorCore, id: string, names: readonly string[], patch: Readonly<Record<string, unknown>>): boolean {
  const meta = cloneMeta(core.meta);
  const m = ensure(meta, 'entity', id);
  const hl = (m.attrs ??= {});
  for (const name of names) {
    const o: Record<string, unknown> = { ...(hl[name] ?? {}) };
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || v === '' || v === false) delete o[k];
      else o[k] = v;
    }
    if (Object.keys(o).length) hl[name] = o as AttrHighlight;
    else delete hl[name];
  }
  if (!Object.keys(hl).length) delete m.attrs;
  tidy(meta, 'entity', id);
  return applyMeta(core, core.i18n.t('history.attrStyle'), { meta });
}
