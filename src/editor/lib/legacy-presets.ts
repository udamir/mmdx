// The fix for a preset of earlier versions (design 006): themes held presets until mmdx 0.4, so a diagram may still
// name one (`%%@ node a {"preset":"core"}`, `a:::core`) that it does not define. The fix writes the preset into the
// diagram as it was (the diagram kind's `legacyPresets`, a lazy chunk loaded the first time a problem asks), so its
// items look as before. Used by the Problems list and the kinds' "undefined class" problems.
import { withOps } from '../../core/kinds/registry.js';
import type { Presets } from '../../core/kind/types.js';
import { cloneMeta } from '../../core/ops/meta-util.js';
import { setOwn } from '../../core/own.js';
import type { ItemKind } from '../../core/types.js';
import type { EditorCore } from '../core.js';
import { applyMeta } from '../ops/doc.js';

type Table = Readonly<Partial<Record<ItemKind, Presets>>>;
const tables = new Map<string, Table | null>();

/** The diagram type's presets of earlier versions: undefined until loaded (the editor draws again once they are in). */
function legacyTable(core: EditorCore): Table | undefined {
  const type = core.model.type;
  if (!type) return undefined;
  const t = tables.get(type);
  if (t !== undefined) return t ?? undefined;
  const load = withOps(core.model, (o) => o.legacyPresets);
  tables.set(type, load ? null : {});
  void load?.().then((table) => {
    tables.set(type, table);
    core.draw();
  });
  return undefined;
}

/** The fix that adds preset `name` of earlier versions, for the first of `kinds` that had it; undefined when none did (or not loaded yet). */
export function legacyPresetFix(core: EditorCore, kinds: readonly ItemKind[], name: string): { label: string; run(): void } | undefined {
  const legacy = legacyTable(core);
  const kind = kinds.find((k) => !!legacy?.[k] && Object.hasOwn(legacy[k]!, name));
  if (!kind) return undefined;
  const label = core.i18n.t('problems.fixAddPreset', { name });
  return {
    label,
    run: () => {
      const m = cloneMeta(core.meta);
      setOwn((m.styles[kind] ??= {}), name, JSON.parse(JSON.stringify(legacy![kind]![name])) as Record<string, unknown>);
      applyMeta(core, label, { meta: m });
    },
  };
}

/** Whether the diagram type's presets of earlier versions are in (starts loading them when not). */
export const legacyReady = (core: EditorCore): boolean => legacyTable(core) !== undefined;

/** How many types' tables have loaded: part of what the Problems list compares to know it must look again. */
export const legacyTablesLoaded = (): number => [...tables.values()].filter((t) => t !== null).length;
