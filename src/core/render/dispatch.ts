// Render dispatch (prototype render/index.js): model + meta + resolved theme → scene tree + geometry, plus the
// page and the standalone SVG export (§7). The kinds are passed in, as for parsing.

import type { DiagramMeta } from '../meta/types.js';
import { collectMisses } from '../shapes/misses.js';
import type { DiagramModel } from '../model.js';
import { escAttr, escText, fmt, serializeNodes } from '../scene/serialize.js';
import type { SceneNode } from '../scene/types.js';
import type { ResolvedTheme } from '../theme/types.js';
import type { Rect } from '../types.js';
import { toNumber } from '../validate.js';
import type { RenderEnv, SubResult, RenderContext, RenderOptions, RenderResult } from './types.js';
import type { Kinds } from '../kind/types.js';
import { applyLook, readableLabels } from './look.js';
import { effectivePage, fitPage, gridPattern, isClear, pageBounds, pageScene } from './page.js';
import { stackScene } from './stack.js';


/** What an unsupported (or empty) model renders: an empty 400×200 page (before the page minimum). */
const empty = (): SubResult => ({ defs: [], body: [], bounds: { x: 0, y: 0, w: 400, h: 200 }, geom: { type: null }, presetsUsed: {} });

export function renderWith(kinds: Kinds, model: DiagramModel, meta: DiagramMeta, styled: ResolvedTheme, ctx: RenderContext, opts: RenderOptions = {}): RenderResult {
  const canvas = effectivePage(meta);
  // the style's look (design 006): the diagram's hand-drawn % over the style's; a hand-drawn picture takes the
  // style's hand-writing font, when it has one, before the text is measured
  const handDrawn = toNumber(canvas.handDrawn) ?? styled.look.handDrawn;
  const theme = handDrawn > 0 && styled.look.handFont ? { ...styled, font: styled.look.handFont } : styled;
  const bg = ctx.color(canvas.background ?? theme.canvas.background);
  // renderers use this colour behind labels (halo) and inside markers: on a transparent page, the paper colour
  const paper = isClear(bg) ? ctx.color(theme.palette['paper']) ?? '#ffffff' : bg!;
  const env: RenderEnv = {
    ctx,
    theme,
    meta: { ...meta, canvas },
    opts,
    paper,
    pad: toNumber(canvas.pad) ?? theme.canvas.pad,
    diagnostics: [],
  };
  const kind = model.type ? kinds[model.type] : undefined;
  const [r, missing] = collectMisses(() => (kind && model.type ? kind.render(model, env) : empty()));
  const contentBounds = r.bounds;
  const bounds = pageBounds(fitPage(r.bounds, canvas), canvas);
  const border = ctx.color(canvas.border ?? theme.canvas.border);
  const grid = ctx.color(canvas.grid ?? theme.canvas.grid);
  const defs = [...r.defs];
  if (grid) defs.push(gridPattern(ctx, grid));
  const ink = ctx.color(theme.palette['ink']);
  // labels in a colour that reads on their fill first (a palette or literal fill in any theme), then the style's look
  // a container with everything inside it, a connector on the layer of the items it joins
  const stacked = kind?.stacking && model.type ? stackScene(r.body, kind.stacking(model)) : r.body;
  const readable = readableLabels(stacked, { paper, ...(ink ? { ink } : {}) });
  const body = applyLook(readable, defs, { handDrawn, fillStyle: theme.look.fillStyle, meta, paper, idPrefix: ctx.idPrefix, ...(ink ? { ink } : {}) });
  const out: RenderResult = {
    defs,
    body,
    bounds,
    contentBounds,
    page: { background: isClear(bg) ? 'transparent' : bg!, grid, border: isClear(border) ? null : border! },
    pageSettings: canvas,
    geom: r.geom,
    presetsUsed: r.presetsUsed,
  };
  if (env.diagnostics.length) out.diagnostics = env.diagnostics;
  if (r.a11y && (r.a11y.title || r.a11y.desc)) out.a11y = r.a11y;
  if (missing.shapes || missing.media) out.missing = missing;
  return out;
}

export interface ExportScene {
  /** viewBox of the document (the page). */
  bounds: Rect;
  defs: SceneNode[];
  /** Page, then the diagram. */
  body: SceneNode[];
}

/** The scene of a standalone document: page + diagram (prototype `exportSvg` before serialization). */
export function exportScene(result: RenderResult, ctx: RenderContext): ExportScene {
  return { bounds: result.bounds, defs: result.defs, body: [...pageScene(result, ctx), ...result.body] };
}

export interface SvgStringOptions {
  /** Server-side render: marks the root for hydration and records how text was measured (§7.3). */
  ssr?: boolean;
}

/** Standalone `<svg xmlns=…>` document (export, SSR, previews), through the escaping serializer. */
export function renderSvgString(result: RenderResult, ctx: RenderContext, opts: SvgStringOptions = {}): string {
  const s = exportScene(result, ctx);
  const b = s.bounds;
  const extra = opts.ssr ? ` data-mmdx-ssr="1" data-mmdx-measure="${escAttr(ctx.measure.kind)}"` : '';
  // the diagram's own accessible title and description (`accTitle`, `accDescr`) name the document for assistive technology
  const a = result.a11y;
  const named = a?.title ? ` role="img" aria-label="${escAttr(a.title)}"` : '';
  const head = (a?.title ? `<title>${escText(a.title)}</title>` : '') + (a?.desc ? `<desc>${escText(a.desc)}</desc>` : '');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${fmt(b.x)} ${fmt(b.y)} ${fmt(b.w)} ${fmt(b.h)}" width="${fmt(b.w)}" height="${fmt(b.h)}"${extra}${named}>` +
    `${head}<defs>${serializeNodes(s.defs)}</defs>${serializeNodes(s.body)}</svg>`
  );
}
