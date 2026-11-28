// The fixes for presets of earlier versions (design 006): themes held item and page presets until mmdx 0.4, so a
// diagram may still name one (`%%@ node a {"preset":"core"}`, `a:::core`, `%%@ canvas {"preset":"grid"}`) that it
// does not define. The fixes write the preset into the diagram as it was (the diagram kind's `legacyPresets`, a lazy
// chunk loaded the first time a problem asks), so it looks as before. Used by the Problems list and the kinds'
// "undefined class" problems.
import type { LegacyPresets } from '../../core/kind/ops-types.js';
import { withOps } from '../../core/kinds/registry.js';
import type { DiagramMeta } from '../../core/meta/types.js';
import { cloneMeta, ensure, getM } from '../../core/ops/meta-util.js';
import { currentPreset, shapeOfItem, type StyleEnv } from '../../core/ops/style-env.js';
import { shapeIdOf } from '../../core/shapes/registry.js';
import { setOwn } from '../../core/own.js';
import type { ItemKind } from '../../core/types.js';
import type { EditorCore } from '../core.js';
import { applyMeta } from '../ops/doc.js';
import { shapeDoc, type ShapeDoc } from '../ops/shape.js';

const tables = new Map<string, LegacyPresets | null>();
const NONE: LegacyPresets = { items: {}, page: {} };

/** The diagram type's presets of earlier versions: undefined until loaded (the editor draws again once they are in). */
function legacyTable(core: EditorCore): LegacyPresets | undefined {
  const type = core.model.type;
  if (!type) return undefined;
  const t = tables.get(type);
  if (t !== undefined) return t ?? undefined;
  const load = withOps(core.model, (o) => o.legacyPresets);
  tables.set(type, load ? null : NONE);
  void load?.().then((table) => {
    tables.set(type, table);
    core.draw();
  });
  return undefined;
}

/** Whether the diagram type's presets of earlier versions are in (starts loading them when not). */
export const legacyReady = (core: EditorCore): boolean => legacyTable(core) !== undefined;

/** How many types' tables have loaded: part of what the Problems list compares to know it must look again. */
export const legacyTablesLoaded = (): number => [...tables.values()].filter((t) => t !== null).length;

type Fix = { label: string; run(): void };
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** The fix that adds preset `name` of earlier versions, for the first of `kinds` that had it; undefined when none did (or not loaded yet). */
export function legacyPresetFix(core: EditorCore, kinds: readonly ItemKind[], name: string): Fix | undefined {
  const items = legacyTable(core)?.items;
  const kind = kinds.find((k) => !!items?.[k] && Object.hasOwn(items[k]!, name));
  if (!kind) return undefined;
  const label = core.i18n.t('problems.fixAddPreset', { name });
  return {
    label,
    run: () => {
      // the preset as it was, but its shape: that goes onto the items drawn with it (design 006)
      const { shape, for: _for, ...look } = copy(items![kind]![name]) as Record<string, unknown>;
      const m = cloneMeta(core.meta);
      setOwn((m.styles[kind] ??= {}), name, look);
      const doc = typeof shape === 'string' && shape ? shapeOntoItems(core, kind, name, shape, m) : { code: core.code, meta: m };
      core.applyCode(doc, label);
    },
  };
}

/**
 * The fix of an old page preset (`canvas.preset`): its settings written where the diagram sets none, the name removed;
 * when no earlier version had it, only the name removed. Undefined until the presets of earlier versions are in.
 */
export function legacyPageFix(core: EditorCore, name: string): Fix | undefined {
  const page = legacyTable(core)?.page;
  if (!page) return undefined;
  const old = Object.hasOwn(page, name) ? page[name] : undefined;
  const label = core.i18n.t(old ? 'problems.fixPagePreset' : 'problems.fixDropPagePreset');
  return {
    label,
    run: () => {
      const m = cloneMeta(core.meta);
      for (const [k, v] of Object.entries(old ?? {})) if (m.canvas[k] === undefined) m.canvas[k] = copy(v);
      delete m.canvas.preset;
      applyMeta(core, label, { meta: m });
    },
  };
}

/**
 * A preset's shape moved onto the items drawn with it (design 006: a preset never draws a shape): each item that has
 * no shape of its own and is drawn in another one gets the preset's, in its Mermaid code where the type holds shapes
 * there, else in its metadata. `meta`: the metadata to start from (a fix may have changed it). The document; the
 * preset is left as it is.
 */
function shapeOntoItems(core: EditorCore, kind: ItemKind, name: string, shape: string, meta: DiagramMeta): ShapeDoc {
  const env: StyleEnv = { model: core.model, meta, theme: core.result.theme };
  const want = shapeIdOf(shape) ?? shape;
  const refs = (withOps(core.model, (o) => o.drawn(core.geom)) ?? [])
    .map((d) => d.ref)
    .filter((r) => r.kind === kind && currentPreset(env, r) === name && getM(meta, r.kind, r.id).shape === undefined)
    .filter((r) => {
      const now = shapeOfItem(env, r);
      return (now && (shapeIdOf(now) ?? now)) !== want;
    });
  const doc = shapeDoc(core, refs, shape, { code: core.code, meta });
  if (doc) return doc;
  // a type that keeps shapes in metadata (sequence participants, state and mindmap shapes mmdx adds)
  const out = cloneMeta(meta);
  for (const r of refs) ensure(out, r.kind, r.id).shape = shape;
  return { code: core.code, meta: out };
}

/** The fix of a preset of the diagram that still sets a shape (files of mmdx 0.4): the shape onto its items, off the preset. */
export function presetShapeFix(core: EditorCore, kind: ItemKind, name: string): Fix {
  const label = core.i18n.t('problems.fixPresetShape');
  return {
    label,
    run: () => {
      const p = (core.meta.styles[kind]?.[name] ?? {}) as Record<string, unknown>;
      const shape = typeof p['shape'] === 'string' ? p['shape'] : '';
      const doc = shape ? shapeOntoItems(core, kind, name, shape, core.meta) : { code: core.code, meta: cloneMeta(core.meta) };
      const own = doc.meta.styles[kind]?.[name] as Record<string, unknown> | undefined;
      if (own) {
        delete own['shape'];
        delete own['for'];
      }
      core.applyCode({ code: doc.code, meta: doc.meta }, label);
    },
  };
}
