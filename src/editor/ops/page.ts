// Page ops of the editor (no UI): the page values in effect, fit / custom page size and proportions,
// each applied as one history step. Shared by the Properties panel and the page toolbar.
import type { DiagramMeta } from '../../core/meta/types.js';
import { setPage } from '../../core/ops/document.js';
import { cloneMeta } from '../../core/ops/meta-util.js';
import { effectivePage, ratioOf } from '../../core/render/page.js';
import { BASE_STYLE_ID } from '../../core/theme/style.js';
import type { EditorCore } from '../core.js';
import { applyMeta } from './doc.js';

/** Named proportions (the label is an i18n key when it starts with `ratio.`). */
export { RATIOS } from '../../ui/diagram/page-ratios.js';

/** Page values the diagram sets (the style's canvas is under them). */
export const pageEff = (core: EditorCore): ReturnType<typeof effectivePage> => effectivePage(core.meta);

/** The metadata with one page value set (`dflt`: the value that means "not set"); not applied. */
export function setPageValue(core: EditorCore, k: string, v: unknown, dflt?: unknown): DiagramMeta {
  return setPage(core.meta, k, v, dflt).meta;
}

/**
 * Sets the diagram's style (`canvas.style`; the base style is not written) as one history step. Shared by the page
 * toolbar, Properties and the theme menu of the view params.
 */
export function setDiagramStyle(core: EditorCore, id: string): boolean {
  return applyMeta(core, core.i18n.t('history.pageStyle'), { meta: setPageValue(core, 'style', id, BASE_STYLE_ID) });
}

/** Fit content / custom page size (a custom page starts from the current page). */
export function setPageSizeMode(core: EditorCore, mode: string): void {
  const out = cloneMeta(core.meta), c = out.canvas, b = core.result.result.bounds;
  if (mode === 'fit') {
    delete c.w;
    delete c.h;
    delete c.x;
    delete c.y;
  } else if (!(c.w && c.h)) Object.assign(c, { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) });
  applyMeta(core, core.i18n.t('history.pageSize'), { meta: out });
}

/** Proportions; a custom page keeps its width and centre. */
export function setPageRatio(core: EditorCore, r: string): void {
  const meta = setPageValue(core, 'ratio', r || '', '');
  const c = meta.canvas;
  const kk = ratioOf(r);
  if (c.w && c.h && kk) {
    const cy = (c.y ?? 0) + c.h / 2, hh = Math.round(c.w / kk);
    Object.assign(c, { h: hh, y: Math.round(cy - hh / 2) });
  }
  applyMeta(core, core.i18n.t('history.pageRatio'), { meta });
}
