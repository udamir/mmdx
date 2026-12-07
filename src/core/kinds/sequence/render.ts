// Sequence diagram renderer (prototype render/sequence.js). Layout is computed from message order; metadata can
// move participants horizontally (x), add vertical space (dy) and restyle anything.
//
// As Mermaid draws them (T11.1): message numbers follow every `autonumber` statement (start, step, off; self messages
// numbered too); half arrows draw a half head above or below the line, at the receiver or, reversed, at the sender;
// a central connection (`()`) ends the arrow at a small circle on the lifeline's centre; a created participant's head
// sits at its creating message's row and its lifeline starts there; a destroyed one's lifeline ends at its destroying
// message with a cross. A participant's Mermaid links (`link`, `links`) are its item link (the first one) and the
// viewer's menu (`data-links`, all of them).
//
// Participant types and media (T10.2): Mermaid's 8 types draw natively — box, database (the cylinder), collections
// (stacked boxes) and queue (the horizontal cylinder) with the name inside; actor, boundary, control and entity as
// their catalogue figure (core/shapes/figures.ts) with the name under it. A participant's icon (the leading token of
// its name, above the name unless `iconPos` says otherwise) and its image (metadata `img`, else its `properties` icon
// URL, Mermaid's undocumented corner image) draw as in every kind (render/decorate.ts), and its head grows to hold
// them. Icon tokens in names, messages and notes draw through the media kit (a lazy chunk; Mermaid has no markdown in
// sequence diagrams, so only the tokens); emoji are text.
import { a11yOf, EMPTY_META, str } from '../../render/graph-kit.js';
import { diagramTitle } from '../../render/title.js';
import { ICON_TOKEN } from '../../icons/names.js';
import { ActivationTracker } from '../../ids.js';
import type { ItemMeta } from '../../meta/types.js';
import type { Participant, SeqBlockStart, SeqMessage, SeqNote, SequenceModel } from '../../model.js';
import { messageNumbers } from './parse.js';
import { el, g, title as tooltip } from '../../scene/build.js';
import type { SceneNode, TextRun } from '../../scene/types.js';
import { shapeDef } from '../../shapes/registry.js';
import type { StyleProps } from '../../style.js';
import type { FontSpec } from '../../text/measure.js';
import { textBlockWidth, wrap } from '../../text/wrap.js';
import { ELLIPSIS, fitLines } from '../../text/fit.js';
import { fmt } from '../../scene/serialize.js';
import { baseStyle, countBy, Defs, font, hiddenOf, itemGroup, itemLink, LINK_COLOR, linkAttr, mergeStyle, metaNum, pickStyle, presetOf, shapeNodes, stackedShapeNodes, textBlock, urlRef, withLink } from '../../render/common.js';
import { hasLinkMarkup } from '../../text/links.js';
import { type RenderEnv, type SubResult, type MediaSource } from '../../render/types.js';
import { decorate, decorated, decoratedSize, decoration, lazyKit, type Decoration } from '../../render/decorate.js';
import { contrast } from '../../render/look.js';
import { assetBox, captionY, mediaAssetNodes, mediaLayout, type MediaBox } from '../../render/media-node.js';
import { metaMediaSource } from '../../media/meta-source.js';
import type { BoxGeom, SequenceGeometry, TextOpts } from '../../render/types.js';
import { dashAttrs } from '../../shapes/dash.js';
import { seqPresets, type SeqPresets } from './presets.js';
import { minOf } from '../../geom.js';

/** A participant preset belongs to one shape (like node presets): its own "shape", else "for", else the box. */


interface Layout {
  gap: number;
  top: number;
  rowH: number;
  lineH: number;
  blockGapTop: number;
  blockGapBottom: number;
  blockPad: number;
  mirror: boolean;
  margin: number;
  blockSpan: string | undefined;
  /** The page shows the blocks' kind tags (false: a page preset hides them; a block's own `showTag` still wins). */
  blockTags: boolean;
}

/** A text's lines, plain or as runs (icon tokens), and its width. */
interface Txt {
  lines: string[];
  rich?: TextRun[][];
  w: number;
  /** Cut short to its lines (the last ends with "…"): the whole text is the label's tooltip. */
  cut?: boolean;
}

interface Part {
  p: Participant;
  m: ItemMeta;
  st: StyleProps;
  preset: string;
  /** The name (without the icon token when the icon is drawn apart). */
  name: Txt;
  /** The size the name is drawn at (a figure's name is smaller). */
  nameSize: number;
  /** The icon beside the name (a token in it); `fromCode`: the image is the `properties` icon. */
  deco: Decoration;
  fromCode: boolean;
  /** An image or icon participant: its picture or icon and asset box (the head drawn as the flowchart's image node). */
  media?: { box: MediaBox; src: MediaSource };
  /** The figure drawn above the name (actor, boundary, control, entity), else null: the name is inside the shape. */
  figure: { w: number; h: number } | null;
  w: number;
  h: number;
  hidden: boolean;
  /** Created by a message: the centre height of its head (at that message's row). */
  createdY?: number;
  /** Destroyed by a message: where its lifeline ends (that message's row). */
  destroyedY?: number;
}

interface Act {
  y0: number;
  st: StyleProps;
  w: number;
  from?: string;
}

interface MsgOut {
  it: SeqMessage;
  st: StyleProps;
  m: ItemMeta;
  preset: string;
  hidden: boolean;
  self: boolean;
  y: number;
  x0: number;
  x1: number;
  text: Txt;
  lines: string[];
  lh: number;
  num: number;
  bg: string;
}

interface BlockOut {
  it: SeqBlockStart;
  m: ItemMeta;
  st: StyleProps;
  y0: number;
  y1: number;
  parts: Set<number>;
  /** How far across the notes in it reach (`blockSpan: touched` puts the frame around them too). */
  notesX0: number;
  notesX1: number;
  elses: { y: number; label: string }[];
  depth: number;
  /** The block it is drawn in (its fill is behind this one's labels when this one has none). */
  parent: BlockOut | undefined;
  hidden: boolean;
}


/** The shapes Mermaid draws as a figure with the name under it; the actor's own stick figure is 52 px tall, the others 40. */
const FIGURES = new Set(['actor', 'boundary', 'control', 'entity']);
const ACTOR_H = 52, FIGURE_H = 40;

/** The image a participant shows: metadata `img`, else the URL of its `properties` icon (`@…`, an embedded picture, is not read). */
/**
 * A participant's picture or icon: its metadata (`img` or `icon`, with the flowchart image node's keys), else the URL
 * of Mermaid's `properties A: {"icon": …}` (read, never written; `@…` embedded pictures are not read).
 */
function mediaOf(m: ItemMeta, p: Participant): { src: MediaSource; fromCode: boolean } | null {
  const own = metaMediaSource(m);
  if (own) return { src: own, fromCode: false };
  const icon = p.properties?.['icon'];
  const url = typeof icon === 'string' ? icon.trim() : '';
  return url && !url.startsWith('@') ? { src: { img: url }, fromCode: true } : null;
}

type ItemColl = 'participants' | 'messages' | 'notes' | 'blocks' | 'boxes' | 'activations';

/** What every phase reads (5.8, R1): the model and its environment, the theme section and presets, the page layout, the layers, the media kit and the text readers. */
interface SeqRun {
  model: SequenceModel;
  env: RenderEnv;
  S: RenderEnv['theme']['sequence'];
  P: SeqPresets;
  L: Layout;
  family: string;
  hidden: Record<'participant' | 'message' | 'note' | 'block' | 'box' | 'activation', ReadonlySet<string>>;
  mt(k: ItemColl, id: string): ItemMeta;
  kit: ReturnType<typeof lazyKit>;
  hasIcons(s: string): boolean;
  /**
   * A text's lines (wrapped at `maxW` when given; at most `fit.lines`, the last cut with "…", when given): runs when it
   * holds icon tokens, else plain as before. `fit.quiet`: its icon misses are not reported (read once already).
   */
  textOf(text: string, fnt: FontSpec, color: string | undefined, line: number | undefined, maxW?: number, fit?: { lines: number; quiet?: boolean }): Txt;
  drawText(t: Txt, x: number, y: number, o: TextOpts): SceneNode[];
  msgStyle(it: SeqMessage): { m: ItemMeta; preset: string; st: StyleProps };
  /** A message's text, read once (its icon tokens report their misses once). */
  msgText(it: SeqMessage, st: StyleProps): Txt;
  /** A message's label as drawn: wrapped at `maxW`, at most MSG_LINES lines, the rest cut with "…". */
  msgLabel(it: SeqMessage, st: StyleProps, maxW: number): Txt;
}

interface NoteOut {
  it: SeqNote;
  st: StyleProps;
  m: ItemMeta;
  x0: number;
  x1: number;
  y0: number;
  h: number;
  text: Txt;
  hidden: boolean;
}

interface ActOut {
  id: string;
  pid: string;
  y0: number;
  y1: number;
  level: number;
  st: StyleProps;
  w: number;
  from?: string;
  to?: string;
}

/** The vertical pass's rows: the messages, notes, blocks and processes in place, the heads' height and the last row. */
interface Rows {
  msgs: MsgOut[];
  notes: NoteOut[];
  blocks: BlockOut[];
  acts: ActOut[];
  headH: number;
  bottom: number;
}

export function renderSequence(model: SequenceModel, env: RenderEnv): SubResult {
  const { ctx } = env;
  const r = seqRun(model, env);
  const { L, family } = r;
  const defs = new Defs(ctx.idPrefix);

  // ---- layout input and layout: the participants, their places across, then the rows down
  const parts = measureParts(r);
  const idx = new Map(parts.map((x, i) => [x.p.id, i]));
  const { cx, auto } = placeParts(r, parts, idx);
  const rows = verticalPass(r, parts, idx, cx);
  const { msgs, bottom } = rows;
  const top = L.top;
  let W = 400; // no participants: a default page
  if (cx.length) {
    let m = -Infinity;
    cx.forEach((v, i) => (m = Math.max(m, v + parts[i]!.w / 2)));
    W = m + L.margin / 2;
  }

  // ---- draw: boxes, block frames (outer first), lifelines, processes, the blocks' tags, conditions and section labels
  // (over the lifelines and processes, which cross them), notes, messages, heads (and mirrored feet)
  const body: SceneNode[] = [];
  const boxGeom = drawBoxes(r, parts, idx, cx, bottom, body);
  const blockLabels: SceneNode[] = [];
  const blockGeom = drawBlocks(r, rows.blocks, cx, W, body, blockLabels);
  const lifelines = drawLifelines(r, parts, cx, bottom, body);
  const actGeom = drawActs(r, rows.acts, parts, idx, cx, body);
  body.push(...blockLabels);
  const noteGeom = drawNotes(r, rows.notes, body);
  const msgGeom = drawMessages(r, defs, msgs, body);
  const { partGeom, footGeom } = drawHeads(r, parts, cx, bottom, body);

  // ---- finish: bounds, the title, the geometry
  const pad = env.pad;
  // the page's top: 14 above the heads, 10 above the highest box (its title area)
  let y0 = top - (model.boxes.length ? 40 : 14) - pad;
  for (const b of boxGeom.values()) y0 = Math.min(y0, b.y - b.h / 2 - 10 - pad);
  const y1 = (L.mirror ? bottom + rows.headH : bottom + 24) + pad + (model.boxes.length ? 0 : 26);
  // the page's right side: past the last participant, and past the frames of blocks around their participants
  let right = W + L.margin / 2 + pad;
  for (const b of blockGeom.values()) right = Math.max(right, b.x + b.w / 2 + pad);
  const bounds = { x: 0, y: y0, w: right, h: y1 - y0 };

  // the diagram's `title` (parsed but never drawn by the prototype, A.13): a page title above the participants
  body.unshift(...diagramTitle(bounds, model.title, ctx, family, pad));

  const geom: SequenceGeometry = {
    type: 'sequence',
    participants: partGeom,
    participantFeet: footGeom,
    messages: msgGeom,
    activations: actGeom,
    boxes: boxGeom,
    blocks: blockGeom,
    notes: noteGeom,
    autoX: new Map(parts.map((x, i) => [x.p.id, auto[i]!])),
    lifelines,
  };
  const out: SubResult = { defs: defs.nodes(), body, bounds, geom, presetsUsed: { message: countBy(msgs.map((x) => x.preset || '(none)')) } };
  // `accTitle` / `accDescr`: the SVG's <title> and <desc>
  const a11y = a11yOf(model);
  if (a11y) out.a11y = a11y;
  return out;
}

/** The phases' shared reader: the page layout (theme, then canvas metadata), the layers, the media kit and the text readers. */
function seqRun(model: SequenceModel, env: RenderEnv): SeqRun {
  const { ctx, theme: T, meta, opts } = env;
  const S = T.sequence;
  const P = seqPresets(meta);
  const c = meta.canvas;
  const SL = S.layout;
  const L: Layout = {
    gap: metaNum(c.gap) ?? SL.gap ?? 90,
    top: SL.top ?? 30,
    rowH: metaNum(c.rowH) ?? SL.rowH ?? 52,
    lineH: SL.lineH ?? 1.35,
    blockGapTop: SL.blockGapTop ?? 58,
    blockGapBottom: SL.blockGapBottom ?? 26,
    blockPad: SL.blockPad ?? 12,
    mirror: typeof c.mirror === 'boolean' ? c.mirror : !!SL.mirror,
    margin: metaNum(c.margin) ?? SL.margin ?? 26,
    blockSpan: str(c.blockSpan),
    blockTags: c.blockTags !== false,
  };
  const family = T.font;
  const hidden = {
    participant: hiddenOf(opts, 'participant'), message: hiddenOf(opts, 'message'), note: hiddenOf(opts, 'note'),
    block: hiddenOf(opts, 'block'), box: hiddenOf(opts, 'box'), activation: hiddenOf(opts, 'activation'),
  };
  const mt = (k: ItemColl, id: string): ItemMeta => meta[k]?.[id] ?? EMPTY_META;

  // icon tokens in names, messages and notes draw through the media kit (a lazy chunk), asked for only when a text has one
  const kit = lazyKit();
  const hasIcons = (s: string): boolean => s.includes(':') && [...s.matchAll(ICON_TOKEN)].some((t) => ctx.icons.resolve(t[2]!, 'token') !== null);
  const textOf = (text: string, fnt: FontSpec, color: string | undefined, line: number | undefined, maxW?: number, fit?: { lines: number; quiet?: boolean }): Txt => {
    const k = hasIcons(text) || hasLinkMarkup(text) ? kit() : null;
    const diagnostics = fit?.quiet ? [] : env.diagnostics;
    const runs = k ? k.labelRuns(text, { icons: k.iconResolver(ctx, color, fnt.size, line === undefined ? { diagnostics } : { diagnostics, line }), iconSize: fnt.size, links: (url) => itemLink(ctx, url) }) : null;
    if (k && runs) {
      let r = k.wrapRuns(runs, maxW ?? 0, fnt, ctx.measure);
      const cut = !!fit && r.length > fit.lines;
      if (cut) r = cutRuns(r, fit.lines, maxW ?? 0, (l) => k.runsBlockWidth([l], fnt, ctx.measure));
      const out: Txt = { lines: r.map(k.runsText), w: k.runsBlockWidth(r, fnt, ctx.measure) };
      if (k.richLines(r)) out.rich = r;
      if (cut) out.cut = true;
      return out;
    }
    if (fit) {
      const f = fitLines(text, maxW ?? 0, fit.lines, fnt, ctx.measure);
      const out: Txt = { lines: f.lines, w: textBlockWidth(f.lines, fnt, ctx.measure) };
      if (f.cut) out.cut = true;
      return out;
    }
    const lines = maxW !== undefined ? wrap(text, maxW, fnt, ctx.measure) : text.split('\n');
    return { lines, w: textBlockWidth(lines, fnt, ctx.measure) };
  };
  const msgTexts = new Map<string, Txt>();
  return {
    model, env, S, P, L, family, hidden, mt, kit, hasIcons, textOf,
    drawText(t, x, y, o) {
      const k = t.rich ? kit() : null;
      return k && t.rich ? k.richText(t.rich, x, y, { ...o, measure: ctx.measure }) : [textBlock(t.lines, x, y, o)];
    },
    msgStyle(it) {
      const m = mt('messages', it.id);
      const preset = str(m.preset) ?? '';
      return { m, preset, st: mergeStyle(ctx, S.message, baseStyle(meta, 'message'), presetOf(P.message, preset), pickStyle(m, ['labelOnLine'])) };
    },
    msgText(it, st) {
      let t = msgTexts.get(it.id);
      if (!t) msgTexts.set(it.id, (t = textOf(it.text, msgFont(st, family), st.labelColor ?? undefined, it.src)));
      return t;
    },
    msgLabel(it, st, maxW) {
      // read once already (msgText): its icon misses are not reported again
      this.msgText(it, st);
      return textOf(it.text, msgFont(st, family), st.labelColor ?? undefined, it.src, maxW, { lines: MSG_LINES, quiet: true });
    },
  };
}

/** The participants: shape and style (own > Mermaid's type / actor > preset > theme), the name wrapped to fit, the icon and the image, the head's size; an image or icon participant as the flowchart's image node. */
function measureParts(r: SeqRun): Part[] {
  const { model, env, S, P, family, hidden, mt, kit } = r;
  const { ctx, meta } = env;
  return model.participants.map((p) => {
    const m = mt('participants', p.id);
    const preset = str(m.preset) ?? '';
    const pst = presetOf(P.participant, preset);
    // the shape: own > Mermaid's type / actor > the style's (never a preset's, design 006)
    const shape = str(m.shape) || p.shape || (p.kind === 'actor' ? 'actor' : null) || S.participant.shape || 'box';
    const st = mergeStyle(ctx, S.participant, baseStyle(meta, 'participant'), pst, pickStyle(m));
    st.shape = shape;
    const fontSize = st.fontSize ?? 14, padX = st.padX ?? 0, padY = st.padY ?? 8;
    const fnt = font(fontSize, st.fontWeight, st.fontFamily || family);
    // the figures beyond the actor are catalogue geometry (in the viewer, loaded on demand: core/shapes/registry.ts)
    const def = FIGURES.has(shape) && shape !== 'actor' ? shapeDef(shape) : null;
    const figure = shape === 'actor' ? { w: 28, h: ACTOR_H } : def ? { w: (def.size.w * FIGURE_H) / def.size.h, h: FIGURE_H } : null;
    const nameSize = figure ? fontSize * 0.6 : fontSize;
    const line = p.defLine ?? minOf(p.lines);
    // an image or icon participant: the picture or the icon is its head, the name the caption, as the flowchart's image
    // node (the figure and the box give way to it)
    const media = mediaOf(m, p);
    if (media) {
      st.shape = media.src.img != null ? 'image' : 'icon';
      const ln = Number.isFinite(line) ? line : undefined;
      const { box, caption, w, h } = mediaLayout(env, kit(), media.src, {}, fontSize, 200, st.text, ln ?? null, (cw) => r.textOf(p.label, fnt, st.text, ln, cw));
      const deco = decoration(ctx, kit, { label: '', meta: {}, fontSize, color: st.text });
      return { p, m, st, preset, name: caption, nameSize: fontSize, deco, fromCode: media.fromCode, figure: null, w, h, hidden: hidden.participant.has(p.id), media: { box, src: media.src } };
    }
    // the icon (above the name by default): a token in the name
    const deco = decoration(ctx, kit, { label: p.label, meta: m, fontSize: nameSize, color: st.text, pos: 't' });
    const fixedW = metaNum(m.w);
    // word wrap: lines break to fit the participant's width (its own width, else the style's maxW, else minW / 200)
    const maxW = st.wrap ? Math.max(20, (fixedW || st.maxW || Math.max(st.minW ?? 0, 200)) - padX * 2) : undefined;
    // a figure's name with inline icons is laid out at the size it is drawn at (a plain one keeps its width measured at
    // the head's size, as before)
    const nameFnt = figure && r.hasIcons(deco.label) ? font(nameSize, st.fontWeight, st.fontFamily || family) : fnt;
    const name = r.textOf(deco.label, nameFnt, deco.inlineColor ?? st.text, Number.isFinite(line) ? line : undefined, maxW);
    const textH = name.lines.length * nameSize * 1.3;
    const block = decorated(deco) ? decoratedSize(deco, { w: name.w, h: textH }) : null;
    const w = fixedW || Math.max(st.minW ?? 0, (block?.w ?? name.w) + 2 * padX);
    let h = metaNum(m.h) || st.h || 40;
    // a wrapped name never overflows: the head grows taller to fit its lines (a figure's name sits under the figure)
    if (st.wrap && !figure) h = Math.max(h, textH + 2 * padY);
    // the icon and the image too: inside the shape, or with the name under the figure
    if (block) h = Math.max(h, figure ? 4 + figure.h + 6 + block.h + 4 : block.h + 2 * padY);
    return { p, m, st, preset, name, nameSize, deco, fromCode: false, figure, w, h, hidden: hidden.participant.has(p.id) };
  });
}

/** The participants' centres across: base gaps, widened for the message labels, then metadata overrides that keep the following participants' relative spacing (`auto`: the centres before them). */
function placeParts(r: SeqRun, parts: readonly Part[], idx: ReadonlyMap<string, number>): { cx: number[]; auto: number[] } {
  const { model, env, L, family } = r;
  const cx: number[] = [];
  parts.forEach((x, i) => {
    cx[i] = i === 0 ? L.margin + x.w / 2 : cx[i - 1]! + parts[i - 1]!.w / 2 + L.gap + x.w / 2;
  });
  const need: [number, number, number][] = [];
  for (const it of model.items) {
    if (it.kind !== 'message') continue;
    const { st } = r.msgStyle(it);
    const txt = r.msgText(it, st);
    const lw = txt.rich ? txt.w : textBlockWidth(txt.lines, font(st.labelSize ?? 14, 400, family), env.ctx.measure);
    const a = idx.get(it.from), b = idx.get(it.to);
    if (a === undefined || b === undefined) continue;
    if (a === b) need.push([a, a + 1, lw + 90]);
    else need.push([Math.min(a, b), Math.max(a, b), lw + 70]);
  }
  need.sort((p, q) => p[1] - p[0] - (q[1] - q[0]));
  for (const [a, b, d] of need) {
    if (b >= cx.length) continue;
    const def = d - (cx[b]! - cx[a]!);
    if (def > 0) for (let i = b; i < cx.length; i++) cx[i]! += def;
  }
  const auto = [...cx];
  parts.forEach((x, i) => {
    const mx = metaNum(x.m.x);
    if (mx !== undefined) cx[i] = mx;
    else if (i > 0) cx[i] = cx[i - 1]! + (auto[i]! - auto[i - 1]!);
  });
  keepApart(r, parts, idx, cx);
  return { cx, auto };
}

/**
 * Heads never overlap (participants placed by hand included): left to right, each head starts at least PART_GAP past
 * the one before it in the same box (or both in none); past a box's edge, its padding and PART_GAP; between two boxes,
 * both paddings and BOX_GAP between the frames. A participant pushed right takes the ones after it along only as far
 * as they would overlap.
 */
function keepApart(r: SeqRun, parts: readonly Part[], idx: ReadonlyMap<string, number>, cx: number[]): void {
  const box = new Map<number, { id: string; pad: number }>();
  for (const bx of r.model.boxes) {
    if (r.hidden.box.has(bx.id)) continue;
    const pad = boxPad(boxStyle(r, bx));
    for (const id of bx.members) {
      const i = idx.get(id);
      if (i !== undefined) box.set(i, { id: bx.id, pad });
    }
  }
  const order = parts.map((_, i) => i).filter((i) => !parts[i]!.hidden).sort((a, b) => cx[a]! - cx[b]! || a - b);
  for (let k = 1; k < order.length; k++) {
    const a = order[k - 1]!, b = order[k]!;
    const ba = box.get(a), bb = box.get(b);
    // in one box (or none): PART_GAP between the heads; else the boxes' pads and BOX_GAP between two boxes' frames
    const apart = ba?.id === bb?.id ? PART_GAP : (ba?.pad ?? 0) + (bb?.pad ?? 0) + (ba && bb ? BOX_GAP : PART_GAP);
    const need = parts[a]!.w / 2 + parts[b]!.w / 2 + apart;
    if (cx[b]! - cx[a]! < need) cx[b] = cx[a]! + need;
  }
}

/** The vertical pass: the items row by row in code order — messages (self, created and destroyed participants, processes opened and closed), notes, blocks and their sections. */
function verticalPass(r: SeqRun, parts: readonly Part[], idx: ReadonlyMap<string, number>, cx: readonly number[]): Rows {
  const { model, env, S, P, L, family, hidden, mt } = r;
  const { ctx, meta } = env;
  const cxOf = (pid: string): number => cx[idx.get(pid) ?? -1] ?? 0;
  let headH = 40;
  for (const x of parts) if (!x.p.createdBy) headH = Math.max(headH, x.h);
  let y = L.top + headH + 40;
  const msgs: MsgOut[] = [];
  const notes: NoteOut[] = [];
  const blocks: BlockOut[] = [];
  const acts: ActOut[] = [];
  const blockStack: BlockOut[] = [];
  const numbers = messageNumbers(model);
  // participants created / destroyed by a message (their heads and lifelines start / end at its row)
  const createdBy = new Map<string, Part>(), destroyedBy = new Map<string, Part>();
  for (const x of parts) {
    if (x.p.createdBy) createdBy.set(x.p.createdBy, x);
    if (x.p.destroyedBy) destroyedBy.set(x.p.destroyedBy, x);
  }

  // a process is identified by its participant and its order on it: B:1, B:2… (core/ids);
  // its look: the theme's activation + its own overrides (meta.activations)
  const tracker = new ActivationTracker<Act>();
  const actEdge = (pid: string, dir: number): number => {
    const s = tracker.active(pid);
    const lv = s.length;
    if (!lv) return cxOf(pid);
    return cxOf(pid) + (lv - 1) * 5 + dir * (s[lv - 1]!.data.w / 2);
  };
  const activate = (pid: string, y0: number, from?: string): Act =>
    tracker.open(pid, (id) => {
      const m = mt('activations', id);
      const pr = presetOf(P.activation, str(m.preset));
      const st = mergeStyle(ctx, S.activation, baseStyle(meta, 'activation'), pr, pickStyle(m));
      const a: Act = { y0, st, w: metaNum(m.w) || toNum(pr?.w) || S.activation.w || 14 };
      if (from !== undefined) a.from = from;
      return a;
    }).data;
  const deactivate = (pid: string, y1: number, to?: string): void => {
    const a = tracker.close(pid);
    if (!a) return;
    const out: ActOut = { id: a.id, pid, y0: a.data.y0, y1, level: a.level, st: a.data.st, w: a.data.w };
    if (a.data.from !== undefined) out.from = a.data.from;
    if (to !== undefined) out.to = to;
    acts.push(out);
  };
  const touched = (pids: readonly string[]): void => {
    for (const b of blockStack) for (const p of pids) {
      const i = idx.get(p);
      if (i !== undefined) b.parts.add(i);
    }
  };
  const currentFill = (): string => {
    for (let i = blockStack.length - 1; i >= 0; i--) {
      const f = blockStack[i]!.st.fill;
      if (f && f !== 'none') return f;
    }
    return env.paper;
  };
  const inHiddenBlock = (): boolean => blockStack.some((x) => x.hidden);

  for (const it of model.items) {
    if (it.kind === 'message') {
      const { m, st, preset } = r.msgStyle(it);
      const isHidden = hidden.participant.has(it.from) || hidden.participant.has(it.to) || hidden.message.has(it.id) || inHiddenBlock();
      y += metaNum(m.dy) || 0;
      const lh = (st.labelSize ?? 14) * L.lineH;
      const self = it.from === it.to;
      const num = numbers.get(it.id) ?? 0;
      if (self) {
        const x0 = actEdge(it.from, 1);
        // the label (right of the loop) wraps before the next lifeline on the right, else at SELF_LABEL_W
        const text = r.msgLabel(it, st, selfLabelWidth(cx, cxOf(it.from), x0));
        const lines = text.lines, labelH = lines.length * lh;
        const ly = y + 14;
        msgs.push({ it, st, m, preset, hidden: isHidden, self: true, y: ly, x0, x1: x0 + 60, text, lines, lh, num, bg: currentFill() });
        y = ly + 34 + Math.max(0, labelH - 30);
      } else {
        const made = createdBy.get(it.id);
        // a created participant's head is centred on its creating message: room for its upper half first
        if (made && made.p.id === it.to) y += made.h / 2;
        const dir = cxOf(it.to) > cxOf(it.from) ? 1 : -1;
        // a process opened by the message (`+`): the arrow ends at its edge; its top follows the label's height
        const opened = it.activate ? activate(it.to, 0, it.id) : null;
        let x0 = actEdge(it.from, dir);
        let x1 = actEdge(it.to, -dir);
        // central connections end at the circle on the lifeline's centre
        if (it.central === 'from' || it.central === 'both') x0 = cxOf(it.from) + dir * CENTRAL_R;
        if (it.central === 'to' || it.central === 'both') x1 = cxOf(it.to) - dir * CENTRAL_R;
        if (made && made.p.id === it.to) x1 = cxOf(it.to) - dir * (made.w / 2 + 3);
        // the label wraps to cover at most MSG_LABEL_SHARE of the arrow (on the line: with its background's padding), in
        // at most MSG_LINES lines
        const share = Math.abs(x1 - x0) * MSG_LABEL_SHARE;
        const text = r.msgLabel(it, st, Math.max(1, st.labelOnLine ? share - 2 * ON_LINE_PAD : share));
        const lines = text.lines, labelH = lines.length * lh;
        const ly = y + (st.labelOnLine ? Math.max(L.rowH, labelH + 18) / 2 : labelH + 8);
        if (opened) opened.y0 = ly - 12;
        if (made && made.p.id === it.to) made.createdY = ly;
        msgs.push({ it, st, m, preset, hidden: isHidden, self: false, y: ly, x0, x1, text, lines, lh, num, bg: currentFill() });
        if (it.deactivate) deactivate(it.from, ly + 12, it.id);
        y = ly + (st.labelOnLine ? Math.max(L.rowH, labelH + 18) / 2 : 12);
        if (made && made.p.id === it.to) y += made.h / 2;
      }
      const gone = destroyedBy.get(it.id);
      if (gone) {
        gone.destroyedY = msgs[msgs.length - 1]!.y;
        y += 12;
      }
      touched([it.from, it.to]);
    } else if (it.kind === 'activate') {
      activate(it.who, y - 10);
    } else if (it.kind === 'deactivate') {
      deactivate(it.who, y);
    } else if (it.kind === 'note') {
      const m = mt('notes', it.id);
      const st = mergeStyle(ctx, S.note, baseStyle(meta, 'note'), presetOf(P.note, str(m.preset)), pickStyle(m));
      y += metaNum(m.dy) || 0;
      const fontSize = st.fontSize ?? 14;
      const text = r.textOf(it.text, font(fontSize, 400, family), st.text, it.src);
      const [x0, x1] = noteSpan(it, it.targets.map(cxOf), text.w + 24);
      const h = text.lines.length * fontSize * 1.3 + 16;
      const noteHidden = it.targets.some((t) => hidden.participant.has(t)) || hidden.note.has(it.id) || inHiddenBlock();
      notes.push({ it, st, m, x0, x1, y0: y + 6, h, text, hidden: noteHidden });
      if (!noteHidden)
        for (const b of blockStack) {
          b.notesX0 = Math.min(b.notesX0, x0);
          b.notesX1 = Math.max(b.notesX1, x1);
        }
      y += h + 18;
      touched(it.targets);
    } else if (it.kind === 'blockStart') {
      const m = mt('blocks', it.id);
      const fill = it.color ? it.color : undefined;
      const st = mergeStyle(ctx, S.block, L.blockTags ? null : { showTag: false }, baseStyle(meta, 'block'), fill ? { fill } : null, presetOf(P.block, str(m.preset)), pickStyle(m, ['showTag']));
      y += metaNum(m.dy) || 0;
      const b: BlockOut = { it, m, st, y0: y, y1: y, parts: new Set(), notesX0: Infinity, notesX1: -Infinity, elses: [], depth: blockStack.length, parent: blockStack[blockStack.length - 1], hidden: hidden.block.has(it.id) || inHiddenBlock() };
      blockStack.push(b);
      y += L.blockGapTop * (it.label || st.showTag ? 1 : 0.5);
    } else if (it.kind === 'blockElse') {
      const b = blockStack[blockStack.length - 1];
      if (b) {
        y += 8;
        b.elses.push({ y, label: it.label });
        y += 38;
      }
    } else if (it.kind === 'blockEnd') {
      const b = blockStack.pop();
      if (b) {
        y += L.blockGapBottom;
        b.y1 = y;
        blocks.push(b);
        y += 16;
      }
    }
  }
  for (const a of tracker.drain()) {
    const out: ActOut = { id: a.id, pid: a.participant, y0: a.data.y0, y1: y, level: a.level, st: a.data.st, w: a.data.w };
    if (a.data.from !== undefined) out.from = a.data.from;
    acts.push(out);
  }
  return { msgs, notes, blocks, acts, headH, bottom: y + 30 };
}

/** A note's span across: over its participants (40 px past them when it spans several, at least its text's width), or beside one. */
function noteSpan(it: SeqNote, xs: readonly number[], tw: number): [number, number] {
  if (it.pos === 'over') {
    let lo = Infinity, hi = -Infinity;
    for (const v of xs) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    let x0 = lo - (xs.length > 1 ? 40 : 0), x1 = hi + (xs.length > 1 ? 40 : 0);
    if (x1 - x0 < tw) {
      const cm = (x0 + x1) / 2;
      x0 = cm - tw / 2;
      x1 = cm + tw / 2;
    }
    return [x0, x1];
  }
  if (it.pos === 'left of') {
    const x1 = (xs[0] ?? 0) - 14;
    return [x1 - tw, x1];
  }
  const x0 = (xs[0] ?? 0) + 14;
  return [x0, x0 + tw];
}

/** A box's style: theme → preset → Mermaid's own colour (box rgb(…) Label) → the box's overrides. */
function boxStyle(r: SeqRun, bx: SequenceModel['boxes'][number]): StyleProps {
  const { env, S, P, mt } = r;
  const bm = mt('boxes', bx.id);
  return mergeStyle(env.ctx, S.box, baseStyle(env.meta, 'box'), presetOf(P.box, str(bm.preset)), bx.color ? { fill: bx.color } : null, pickStyle(bm));
}

/** A box's padding around its participants (sides, bottom, above its title). */
const boxPad = (st: StyleProps): number => st.pad ?? 12;

/**
 * Mermaid's participant boxes (`box`): around their members' heads (`pad` on the sides and below, down around the
 * mirrored feet too) with the title above them: `pad` above the title, the title (wrapped to the box, at most
 * MSG_LINES lines, cut with "…" and the whole title as its tooltip), then `padTop` above the heads; a box without a
 * title is `pad` + `padTop` above them.
 */
function drawBoxes(r: SeqRun, parts: readonly Part[], idx: ReadonlyMap<string, number>, cx: readonly number[], bottom: number, body: SceneNode[]): Map<string, BoxGeom> {
  const { model, env, L, family, hidden, mt } = r;
  const { ctx } = env;
  const top = L.top;
  const boxGeom = new Map<string, BoxGeom>();
  for (const bx of model.boxes) {
    if (hidden.box.has(bx.id)) continue;
    const ids = bx.members.map((id) => idx.get(id)).filter((i): i is number => i !== undefined);
    if (!ids.length) continue;
    const bm = mt('boxes', bx.id);
    const bst = boxStyle(r, bx);
    const pad = boxPad(bst), padTop = bst.padTop ?? 18;
    // with participants repeated at the bottom, the box reaches down around those copies too
    let maxH = -Infinity, x0 = Infinity, x1 = -Infinity;
    for (const i of ids) {
      const pt = parts[i]!;
      maxH = Math.max(maxH, pt.h);
      x0 = Math.min(x0, cx[i]! - pt.w / 2);
      x1 = Math.max(x1, cx[i]! + pt.w / 2);
    }
    x0 -= pad;
    x1 += pad;
    const size = bst.labelSize ?? 14;
    const fnt = font(size, bst.fontWeight || 400, family);
    const title = bx.label ? fitLines(bx.label, Math.max(1, x1 - x0 - 2 * pad), MSG_LINES, fnt, ctx.measure) : null;
    const titleH = title ? title.lines.length * size * 1.3 : 0;
    const y0 = top - pad - titleH - padTop;
    const boxBottom = L.mirror ? bottom + maxH + pad : bottom + Math.max(0, pad - 2);
    const href = itemLink(ctx, bm.link);
    const children: SceneNode[] = [
      el('rect', {
        x: x0, y: y0, width: x1 - x0, height: boxBottom - y0, rx: 8,
        fill: bst.fill, stroke: bst.stroke, 'stroke-width': bst.strokeWidth, ...dashAttrs(bst.dash, bst.strokeWidth ?? 1.5),
      }),
    ];
    if (title) {
      const t = withLink(href, [
        textBlock(title.lines, (x0 + x1) / 2, y0 + pad + titleH / 2, { size, weight: bst.fontWeight || 400, color: href ? LINK_COLOR : bst.text || ctx.color('@title') || '#333', family, underline: !!href }),
      ]);
      children.push(...(title.cut ? [g({ class: 'box-title' }, [tooltip(bx.label), ...t])] : t));
    }
    body.push(itemGroup('box', bx.id, 'box', children, linkAttr(href)));
    boxGeom.set(bx.id, { x: (x0 + x1) / 2, y: (y0 + boxBottom) / 2, w: x1 - x0, h: boxBottom - y0 });
  }
  return boxGeom;
}

/**
 * The blocks, outer first: the frame (the page's width, or around their participants) and the sections' dashed lines
 * into `body`; the kind tag, the condition and the sections' labels into `labels`, a part of the block drawn over the
 * lifelines and processes that cross it (each text on a backdrop of the colour behind it, so a lifeline or a process
 * never runs through the letters).
 */
function drawBlocks(r: SeqRun, blocks: readonly BlockOut[], cx: readonly number[], W: number, body: SceneNode[], labels: SceneNode[]): Map<string, BoxGeom & { y0: number; y1: number }> {
  const { env, L, family } = r;
  const { ctx } = env;
  const blockGeom = new Map<string, BoxGeom & { y0: number; y1: number }>();
  const fullX0 = L.margin / 2, fullX1 = W;
  const step = L.blockPad + 6;
  const touched = (L.blockSpan || 'full') !== 'full';
  // `touched`: a frame 60 px past its participants and 12 px past its notes, around the blocks in it a step further
  // out (a block ends before the one it is in: `blocks` has the inner ones first)
  const spans = new Map<BlockOut, [number, number]>();
  if (touched)
    for (const b of blocks) {
      if (b.hidden || !b.parts.size) continue;
      let [lo, hi] = spans.get(b) ?? [Infinity, -Infinity];
      for (const i of b.parts) {
        lo = Math.min(lo, cx[i]! - 60);
        hi = Math.max(hi, cx[i]! + 60);
      }
      lo = Math.min(lo, b.notesX0 - 12);
      hi = Math.max(hi, b.notesX1 + 12);
      spans.set(b, [lo, hi]);
      if (b.parent) {
        const [plo, phi] = spans.get(b.parent) ?? [Infinity, -Infinity];
        spans.set(b.parent, [Math.min(plo, lo - step), Math.max(phi, hi + step)]);
      }
    }
  for (const b of [...blocks].sort((p, q) => p.depth - q.depth)) {
    if (b.hidden) continue;
    const { st } = b;
    const labelSize = st.labelSize ?? 14, sw = st.strokeWidth ?? 1.5;
    let x0: number, x1: number;
    const span = spans.get(b);
    if (span) [x0, x1] = span;
    else {
      const inset = b.depth * step;
      x0 = fullX0 + inset;
      x1 = fullX1 - inset;
    }
    const tag = st.showTag && b.it.block !== 'rect' ? b.it.block : '';
    const inner: SceneNode[] = shapeNodes('rect', { x: (x0 + x1) / 2, y: (b.y0 + b.y1) / 2, w: x1 - x0, h: b.y1 - b.y0 }, st);
    const caption: SceneNode[] = [];
    const bg = labelGround(r, b);
    // a text on its backdrop (solid: the look leaves it as it is)
    const backed = (text: string, x: number, y: number, o: TextOpts): SceneNode => {
      const w = ctx.measure.width(text, font(o.size, o.weight ?? 400, o.family ?? family));
      return g({ class: 'look-solid' }, [
        el('rect', { x: x - 4, y: y - o.size * 0.7, width: w + 8, height: o.size * 1.4, fill: bg }),
        textBlock([text], x, y, o),
      ]);
    };
    let lx = x0 + 12;
    if (tag) {
      const tw = ctx.measure.width(tag, font(labelSize * 0.8, 700, family)) + 16;
      caption.push(g({ class: 'look-solid' }, [
        el('path', { d: `M${fmt(x0)},${fmt(b.y0)} h${fmt(tw)} v${fmt(labelSize + 4)} l-8,8 H${fmt(x0)} Z`, fill: st.stroke }),
        textBlock([tag], x0 + tw / 2 - 2, b.y0 + (labelSize + 10) / 2, { size: labelSize * 0.8, weight: 700, color: onColor(st.stroke), family }),
      ]));
      lx += tw;
    }
    const href = itemLink(ctx, b.m.link);
    if (b.it.label)
      caption.push(
        ...withLink(href, [
          backed(tag ? `[${b.it.label}]` : b.it.label, lx, b.y0 + 28, {
            size: labelSize, weight: st.fontWeight || 400, color: href ? LINK_COLOR : st.labelColor ?? undefined,
            family: st.fontFamily || family, anchor: 'start', underline: !!href,
          }),
        ]),
      );
    for (const e of b.elses) {
      inner.push(el('line', { x1: x0, y1: e.y, x2: x1, y2: e.y, stroke: st.stroke, 'stroke-width': sw * 0.6, 'stroke-dasharray': '7 5' }));
      if (e.label) caption.push(backed(`[${e.label}]`, lx, e.y + 20, { size: labelSize * 0.85, color: st.labelColor ?? undefined, family, anchor: 'start' }));
    }
    body.push(itemGroup('block', b.it.id, 'block', inner, linkAttr(href)));
    // the same item (selecting, hovering and editing it work on either); a part of its own in the diff and the morph
    if (caption.length) labels.push(itemGroup('block', b.it.id, 'block-label', caption, linkAttr(href), 'label'));
    blockGeom.set(b.it.id, { x: (x0 + x1) / 2, y: (b.y0 + b.y1) / 2, w: x1 - x0, h: b.y1 - b.y0, y0: b.y0, y1: b.y1 });
  }
  return blockGeom;
}

/**
 * The colour behind a block's labels: its own fill when it is drawn solid, else that of the block it is in, else the
 * page (a patterned or unfilled block shows the page there, as the look's halo does).
 */
function labelGround(r: SeqRun, b: BlockOut): string {
  const look = r.env.theme.look.fillStyle;
  for (let x: BlockOut | undefined = b; x; x = x.parent) {
    const f = x.st.fill, fs = x.st.fillStyle ?? look;
    if (fs !== 'solid') return r.env.paper;
    if (f && f !== 'none' && f !== 'transparent') return f;
  }
  return r.env.paper;
}

/** The lifelines (from a created participant's row, to a destroyed one's cross) and the editor's handle on each. */
function drawLifelines(r: SeqRun, parts: readonly Part[], cx: readonly number[], bottom: number, body: SceneNode[]): Map<string, { x: number; y0: number; y1: number }> {
  const { env, S, L } = r;
  const LL = mergeStyle(env.ctx, S.lifeline);
  const lifelines = new Map<string, { x: number; y0: number; y1: number }>();
  parts.forEach((x, i) => {
    if (x.hidden) return;
    const lx = cx[i]!;
    const y0 = x.createdY !== undefined ? x.createdY + x.h / 2 : L.top + x.h;
    const y1 = x.destroyedY ?? (L.mirror ? bottom : bottom + 20);
    const dash = LL.dash || undefined;
    // destroyed: a cross where the lifeline ends
    if (x.destroyedY !== undefined) {
      const c = 9;
      body.push(el('path', {
        d: `M${fmt(lx - c)},${fmt(y1 - c)} L${fmt(lx + c)},${fmt(y1 + c)} M${fmt(lx + c)},${fmt(y1 - c)} L${fmt(lx - c)},${fmt(y1 + c)}`,
        stroke: LL.color, 'stroke-width': Math.max(2, (LL.width ?? 1) * 1.6), 'stroke-linecap': 'round', fill: 'none',
      }, `destroy:${x.p.id}`));
    }
    body.push(
      el('line', {
        x1: lx, y1: y0, x2: lx, y2: y1, stroke: LL.color, 'stroke-width': LL.width, 'stroke-dasharray': dash,
        'stroke-linecap': dash?.startsWith('0') ? 'round' : undefined,
      }, `lifeline:${x.p.id}`),
      // the editor's lifeline handle (drag sideways for a message, up or down for a process)
      el('line', {
        class: 'lifeline-hit', 'data-handle': 'lifeline', 'data-id': x.p.id,
        x1: lx, y1: y0 + 8, x2: lx, y2: y1, stroke: 'transparent', 'stroke-width': 18,
      }, `lifeline-hit:${x.p.id}`),
    );
    lifelines.set(x.p.id, { x: lx, y0, y1 });
  });
  return lifelines;
}

/** The processes (activations): a bar on the lifeline, nested ones 5 px to the right, with a wider transparent box to hit. */
function drawActs(r: SeqRun, acts: readonly ActOut[], parts: readonly Part[], idx: ReadonlyMap<string, number>, cx: readonly number[], body: SceneNode[]): SequenceGeometry['activations'] {
  const actGeom: SequenceGeometry['activations'] = new Map();
  for (const a of acts) {
    const i = idx.get(a.pid);
    if (i === undefined || parts[i]!.hidden || r.hidden.activation.has(a.id)) continue;
    const { st, w } = a;
    const hitPad = 9; // easier to hover / click than the thin bar itself
    const x = cx[i]! - w / 2 + a.level * 5, h = Math.max(8, a.y1 - a.y0);
    body.push(
      itemGroup('activation', a.id, 'activation', [
        el('rect', { class: 'act-hit', x: x - hitPad, y: a.y0 - 4, width: w + 2 * hitPad, height: h + 8, rx: 4, fill: 'transparent' }),
        el('rect', {
          x, y: a.y0, width: w, height: h, fill: st.fill, stroke: st.stroke, 'stroke-width': st.strokeWidth,
          ...dashAttrs(st.dash, st.strokeWidth ?? 1.5), 'pointer-events': 'none',
        }),
      ]),
    );
    const geo: SequenceGeometry['activations'] extends Map<string, infer V> ? V : never = { x: x + w / 2, y0: a.y0, y1: a.y0 + h, w, participant: a.pid };
    if (a.from !== undefined) geo.from = a.from;
    if (a.to !== undefined) geo.to = a.to;
    actGeom.set(a.id, geo);
  }
  return actGeom;
}

/** The notes: a box with the text in it (the geometry of the hidden ones too). */
function drawNotes(r: SeqRun, notes: readonly NoteOut[], body: SceneNode[]): Map<string, BoxGeom> {
  const { env, family } = r;
  const noteGeom = new Map<string, BoxGeom>();
  for (const n of notes) {
    const box = { x: (n.x0 + n.x1) / 2, y: n.y0 + n.h / 2, w: n.x1 - n.x0, h: n.h };
    noteGeom.set(n.it.id, { ...box, hidden: n.hidden });
    if (n.hidden) continue;
    const { st } = n;
    const href = itemLink(env.ctx, n.m.link);
    body.push(
      itemGroup('note', n.it.id, 'note', [
        ...shapeNodes('rect', box, st),
        ...withLink(href, [
          ...r.drawText(n.text, box.x, box.y, {
            size: st.fontSize ?? 14, weight: st.fontWeight || 400, color: href ? LINK_COLOR : st.text, family: st.fontFamily || family, underline: !!href,
          }),
        ]),
      ], linkAttr(href)),
    );
  }
  return noteGeom;
}

/** The messages: a self message's loop, else the line with its head (a marker, a half head, a central connection's circle), the label above it or on it, the number's disc. */
function drawMessages(r: SeqRun, defs: Defs, msgs: readonly MsgOut[], body: SceneNode[]): SequenceGeometry['messages'] {
  const { env, L, family } = r;
  const { ctx, opts } = env;
  const msgGeom: SequenceGeometry['messages'] = new Map();
  for (const gm of msgs) {
    if (gm.hidden) continue;
    const { it, st } = gm;
    const width = st.width ?? 1.5, labelSize = st.labelSize ?? 14;
    const reply = it.line === 'dotted';
    // a reply (dotted arrow) is dashed with the theme's replyDash unless a preset or the message itself sets a dash
    const dash = (reply ? st.dash || st.replyDash : st.dash) || undefined;
    const dashOf = (w: number): ReturnType<typeof dashAttrs> => dashAttrs(dash, w);
    const head = it.head === 'arrow' ? st.arrow : it.head === 'open' ? 'none' : it.head === 'cross' ? 'cross' : 'open';
    const size = 10 + width * 3;
    // a half head is drawn as a path of its own (no marker); a reversed one sits at the sender's end
    const mk = it.half || it.reverse ? null : defs.marker(head, st.color, size);
    const mkS = it.both ? mk : null;
    const href = itemLink(ctx, gm.m.link);
    const labelColor = href ? LINK_COLOR : st.labelColor ?? undefined;
    const inner: SceneNode[] = [];
    if (gm.self) {
      const x = gm.x0, yy = gm.y;
      const d = `M${fmt(x)},${fmt(yy)} H${fmt(x + 40)} Q${fmt(x + 54)},${fmt(yy)} ${fmt(x + 54)},${fmt(yy + 12)} Q${fmt(x + 54)},${fmt(yy + 24)} ${fmt(x + 40)},${fmt(yy + 24)} H${fmt(x + 2)}`;
      inner.push(
        el('path', { class: 'hit', d, fill: 'none', stroke: 'transparent', 'stroke-width': 14 }),
        el('path', { d, fill: 'none', stroke: st.color, 'stroke-width': width * 0.75, ...dashOf(width * 0.75), 'marker-end': urlRef(mk) }),
        el('circle', { cx: x + 54, cy: yy + 12, r: 2.5, fill: st.color }),
        // the loop comes back leftwards; a reversed head sits where it leaves the lifeline
        ...halfHead(it, it.reverse ? x : x + 2, it.reverse ? yy : yy + 24, -1, -1, size, width * 0.75, st.color),
        ...tipped(gm, withLink(href, [
          ...r.drawText(gm.text, x + SELF_LABEL_DX, yy + 12, {
            size: labelSize, color: labelColor, family: st.fontFamily || family, weight: st.fontWeight || 400, anchor: 'start', lh: L.lineH, underline: !!href,
          }),
        ])),
      );
      if (gm.num) inner.push(...numberBadge(gm.num, x + 12, yy, st.color, family));
      msgGeom.set(it.id, { x0: x, x1: x + 60, y: yy, self: true });
    } else {
      const { x0, x1, y: yy } = gm;
      inner.push(
        el('line', { class: 'hit', x1: x0, y1: yy, x2: x1, y2: yy, stroke: 'transparent', 'stroke-width': 14 }),
        el('line', {
          x1: x0, y1: yy, x2: x1, y2: yy, stroke: st.color, 'stroke-width': width, 'stroke-opacity': st.strokeOpacity,
          ...dashOf(width), 'marker-end': urlRef(mk), 'marker-start': urlRef(mkS),
        }),
      );
      const dir = x1 >= x0 ? 1 : -1;
      if (it.reverse) inner.push(...halfHead(it, x0, yy, -dir, dir, size, width, st.color));
      else if (it.half) inner.push(...halfHead(it, x1, yy, dir, dir, size, width, st.color));
      if (it.central === 'to' || it.central === 'both') inner.push(el('circle', { cx: x1 + dir * CENTRAL_R, cy: yy, r: CENTRAL_R, fill: st.color }));
      if (it.central === 'from' || it.central === 'both') inner.push(el('circle', { cx: x0 - dir * CENTRAL_R, cy: yy, r: CENTRAL_R, fill: st.color }));
      if (it.text && !opts.hideLabels) {
        const cxm = (x0 + x1) / 2;
        const tw = gm.text.rich ? gm.text.w : textBlockWidth(gm.lines, font(labelSize, st.fontWeight || 400, st.fontFamily || family), ctx.measure);
        const th = gm.lines.length * gm.lh;
        const ty = st.labelOnLine ? yy : yy - th / 2 - 6;
        const lbl = [
          ...withLink(href, [
            ...r.drawText(gm.text, cxm, ty, {
              size: labelSize, color: labelColor, family: st.fontFamily || family, weight: st.fontWeight || 400, lh: L.lineH, underline: !!href,
            }),
          ]),
        ];
        if (st.labelOnLine) inner.push(g({ class: 'look-solid' }, [...(gm.text.cut ? [tooltip(gm.it.text)] : []), el('rect', { x: cxm - tw / 2 - ON_LINE_PAD, y: ty - th / 2, width: tw + 2 * ON_LINE_PAD, height: th, fill: gm.bg }), ...lbl]));
        else inner.push(...tipped(gm, lbl));
      }
      if (gm.num) inner.push(...numberBadge(gm.num, x0 + (x1 > x0 ? 12 : -12), yy, st.color, family));
      msgGeom.set(it.id, { x0, x1, y: yy });
    }
    body.push(itemGroup('message', it.id, 'message', inner, { 'data-from': it.from, 'data-to': it.to, ...linkAttr(href) }));
  }
  return msgGeom;
}

/** A label cut short (its last line ends with "…"): in a group whose tooltip is the whole text. */
function tipped(gm: MsgOut, nodes: SceneNode[]): SceneNode[] {
  return gm.text.cut ? [g({ class: 'msg-label' }, [tooltip(gm.it.text), ...nodes])] : nodes;
}

/** The participants' heads (at a created one's row), and their mirrored feet at the bottom (under a destroyed one's cross). */
function drawHeads(r: SeqRun, parts: readonly Part[], cx: readonly number[], bottom: number, body: SceneNode[]): { partGeom: Map<string, BoxGeom>; footGeom: Map<string, BoxGeom> } {
  const { env, L } = r;
  const { ctx } = env;
  const partGeom = new Map<string, BoxGeom>(), footGeom = new Map<string, BoxGeom>();
  parts.forEach((x, i) => {
    if (x.hidden) return;
    const px = cx[i]!;
    // its own link first, else the first of its Mermaid links; all of them make the viewer's menu
    const href = x.m.link ? itemLink(ctx, x.m.link) : firstLink(ctx, x.p);
    const attrs = { ...linkAttr(href), ...menuAttr(ctx, x.p) };
    const hy = x.createdY ?? L.top + x.h / 2;
    body.push(itemGroup('participant', x.p.id, 'participant', headNodes(r, x, px, hy, href, false), attrs));
    if (L.mirror) {
      // the copy at the bottom: selectable / resizable like the head (data-foot tells the editor which one was picked);
      // a destroyed participant's copy sits under its cross
      const fy = x.destroyedY !== undefined ? x.destroyedY + 14 + x.h / 2 : bottom + x.h / 2;
      body.push(
        itemGroup('participant', x.p.id, 'participant', headNodes(r, x, px, fy, href, true), { 'data-foot': '1', ...attrs }, 'foot'),
      );
      footGeom.set(x.p.id, { x: px, y: fy, w: x.w, h: x.h, ...(x.media ? { asset: assetBox({ x: px, y: fy, w: x.w, h: x.h }, x.media.box) } : {}) });
    }
    partGeom.set(x.p.id, { x: px, y: hy, w: x.w, h: x.h, ...(x.media ? { asset: assetBox({ x: px, y: hy, w: x.w, h: x.h }, x.media.box) } : {}) });
  });
  return { partGeom, footGeom };
}

/** A participant's head centred on (px, cy): its shape or figure, its icon and image, its name. */
function headNodes(r: SeqRun, x: Part, px: number, cy: number, href: ReturnType<typeof itemLink>, foot: boolean): SceneNode[] {
  const { env, family, kit } = r;
  const { ctx } = env;
  const { st, figure, deco } = x;
  const color = href ? LINK_COLOR : st.text;
  const to: TextOpts = { size: x.nameSize, weight: st.fontWeight, color, family: st.fontFamily || family, underline: !!href };
  if (x.media) {
    // an image or icon participant: the asset, then the name under (or above) it; the foot's assets are the head's again
    const box = { x: px, y: cy, w: x.w, h: x.h };
    const out = mediaAssetNodes(foot ? { ...env, diagnostics: [] } : env, kit(), box, x.media.box, x.media.src, st, {
      key: foot ? `${x.p.id}:foot` : x.p.id, family, line: x.p.defLine ?? minOf(x.p.lines), source: x.fromCode ? 'code' : 'meta',
    });
    if (x.name.lines.length) out.push(...withLink(href, r.drawText(x.name, px, captionY(box, x.media.box), { ...to, lh: 1.3 })));
    return out;
  }
  const text = { w: x.name.w, h: x.name.lines.length * x.nameSize * 1.3 };
  // the assets of the foot are the head's again: its diagnostics are not repeated, its images get keys of their own
  const at = (top: number): { nodes: SceneNode[]; y: number; x: number } => {
    if (!decorated(deco)) return { nodes: [], x: px, y: top + text.h / 2 };
    const D = decorate(foot ? { ctx, diagnostics: [] } : env, kit, deco, px, top, text, {
      key: foot ? `${x.p.id}:foot` : x.p.id, line: x.p.defLine ?? minOf(x.p.lines), family, ...(st.text ? { color: st.text } : {}), source: x.fromCode ? 'code' : 'meta',
    });
    return { nodes: D.nodes, x: D.contentBox.x, y: D.contentBox.y };
  };
  if (figure) {
    // the figure at the top, the name (with its icon and image) under it
    const top = cy - x.h / 2 + 4;
    const fig = st.shape === 'actor'
      ? [g({ fill: 'none', stroke: st.stroke, 'stroke-width': 2 }, [
        el('circle', { cx: px, cy: top + 8, r: 8 }),
        el('path', { d: `M${fmt(px)},${fmt(top + 16)} v20 M${fmt(px - 14)},${fmt(top + 24)} h28 M${fmt(px)},${fmt(top + 36)} l-12,16 M${fmt(px)},${fmt(top + 36)} l12,16` }),
      ])]
      : shapeDef(st.shape).draw({ x: px, y: top + figure.h / 2, w: figure.w, h: figure.h }, st, {});
    const name = at(top + figure.h + 6);
    return [...fig, ...name.nodes, ...withLink(href, r.drawText(x.name, name.x, name.y, to))];
  }
  const shape = st.shape === 'database' ? 'cylinder' : st.shape === 'box' ? 'rect' : st.shape;
  const block = decorated(deco) ? decoratedSize(deco, text) : text;
  const name = at(cy + (shape === 'cylinder' ? 4 : 0) - block.h / 2);
  return [...stackedShapeNodes(shape, { x: px, y: cy, w: x.w, h: x.h }, st), ...name.nodes, ...withLink(href, r.drawText(x.name, name.x, name.y, to))];
}

/** Radius of a central connection's circle. */
const CENTRAL_R = 5;

/** A message label's lines at most; the rest is cut with "…" (the whole text is its tooltip). */
const MSG_LINES = 3;
/** The share of its arrow a message label may cover (it wraps to fit). */
const MSG_LABEL_SHARE = 0.9;
/** A self message's label: where it starts right of the lifeline, its widest when no lifeline is to its right, its narrowest. */
const SELF_LABEL_DX = 66, SELF_LABEL_W = 250, SELF_LABEL_MIN = 120;
/** The padding of a label's background on the line, each side. */
const ON_LINE_PAD = 6;
/** The least space between two participants' heads, and between two boxes. */
const PART_GAP = 10, BOX_GAP = 10;

/** A message label's font. */
const msgFont = (st: StyleProps, family: string): FontSpec => font(st.labelSize ?? 14, st.fontWeight || 400, st.fontFamily || family);

/** A self message's label width: up to the next lifeline on the right (12 px short), else SELF_LABEL_W; at least SELF_LABEL_MIN. */
function selfLabelWidth(cx: readonly number[], at: number, x0: number): number {
  let next = Infinity;
  for (const v of cx) if (v > at && v < next) next = v;
  return Number.isFinite(next) ? Math.max(SELF_LABEL_MIN, next - (x0 + SELF_LABEL_DX) - 12) : SELF_LABEL_W;
}

/** Rich lines cut to `max`: the last one shortened (text from its end, then icons) until it fits `maxW` with "…" after it. */
function cutRuns(lines: readonly TextRun[][], max: number, maxW: number, width: (l: readonly TextRun[]) => number): TextRun[][] {
  const out = lines.slice(0, max);
  const last = (out[max - 1] ?? []).map((x) => ({ ...x }));
  const tail = (): TextRun[] => {
    const prev = last[last.length - 1];
    return [...last, { text: ELLIPSIS, mark: null, ...(prev?.href ? { href: prev.href } : {}) }];
  };
  while (last.length && maxW > 0 && width(tail()) > maxW) {
    const x = last[last.length - 1]!;
    const chars = [...x.text];
    if (x.icon || chars.length <= 1) last.pop();
    else x.text = chars.slice(0, -1).join('').trimEnd();
  }
  out[max - 1] = tail();
  return out;
}

/** Text on a badge or tag of colour `bg`: white, else near-black, else black, the first that reads at 4.5:1 (WCAG). */
const onColor = (bg: string | undefined): string => {
  const c = ['#ffffff', '#1f1f1f', '#000000'];
  return c.find((x) => contrast(bg, x) >= 4.5) ?? c.reduce((a, b) => (contrast(bg, b) > contrast(bg, a) ? b : a));
};

/** A message number in its disc. */
function numberBadge(n: number, x: number, y: number, color: string | undefined, family: string): SceneNode[] {
  return [g({ class: 'look-solid' }, [el('circle', { cx: x, cy: y, r: 9, fill: color }), textBlock([String(n)], x, y, { size: n >= 100 ? 8 : 10, weight: 700, color: onColor(color), family })])];
}

/**
 * A half arrow head at (x, y), pointing `dir` (±1 along x). `run` is the way the line runs from sender to receiver:
 * Mermaid's `top` head is above the line when it runs to the right, below when it runs to the left (its marker turns
 * with the line). Filled: a right triangle with its tip on the line; stick: one stroke back from the tip.
 */
function halfHead(it: SeqMessage, x: number, y: number, dir: number, run: number, size: number, width: number, color: string | undefined): SceneNode[] {
  if (!it.half) return [];
  const len = size * 0.8, h = size * 0.5;
  const up = (it.half === 'top') === run > 0 ? -1 : 1;
  const bx = x - dir * len, by = y + up * h;
  if (it.stick) return [el('path', { d: `M${fmt(x)},${fmt(y)} L${fmt(bx)},${fmt(by)}`, fill: 'none', stroke: color, 'stroke-width': Math.max(1.5, width), 'stroke-linecap': 'round' })];
  return [el('path', { d: `M${fmt(x)},${fmt(y)} L${fmt(bx)},${fmt(y)} L${fmt(bx)},${fmt(by)} Z`, fill: color, stroke: color, 'stroke-width': 1, 'stroke-linejoin': 'round' })];
}

/** The first of a participant's Mermaid links that passes the link policy. */
function firstLink(ctx: RenderEnv['ctx'], p: Participant): ReturnType<typeof itemLink> {
  for (const l of p.links ?? []) {
    const href = itemLink(ctx, l.url);
    if (href) return href;
  }
  return null;
}

/** `data-links`: a participant's Mermaid links that pass the link policy, for the viewer's menu (only with two or more). */
function menuAttr(ctx: RenderEnv['ctx'], p: Participant): Record<string, string> {
  const list: [string, string][] = [];
  for (const l of p.links ?? []) {
    const href = itemLink(ctx, l.url);
    if (href) list.push([l.label || l.url, href]);
  }
  return list.length > 1 ? { 'data-links': JSON.stringify(list) } : {};
}

const toNum = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
