// The component's theme and chrome scheme (component architecture §7.5): component state, not document state. One
// resolution for every product, independent of the light / dark chrome scheme:
//
//   the user's pick in this session → the host's `theme` attribute (and `theme-dark` while the chrome is dark)
//   → the pick remembered in storage (per product) → the default, which follows the chrome scheme.
//
// A theme always follows the light / dark scheme: a pick means its family — the pick in its own appearance, its linked
// theme in the other (GitHub Light while the chrome is light, GitHub Dark while it is dark); a pick with no linked
// theme shows the default theme of the other appearance (Default Light / Default Dark) until the scheme comes back. The
// pick itself is kept. With nothing picked, the default pair follows the scheme. Picking a dark theme does not switch
// the chrome to dark. The chrome scheme: an explicit `ui` (light / dark), else the user's remembered toggle, else the
// page's.
import type { StorageAdapter, ThemeSource } from '../ports.js';
import { getShared } from '../platform/config.js';
import { ensureBuiltinThemes } from '../platform/themes.js';
import { BUILTIN_IDS } from '../core/theme/builtin-ids.js';
import { HOUSE, counterpartTheme, linkedTheme, unloadedLink } from '../core/theme/pairs.js';
import type { ThemeRegistry } from '../core/theme/registry.js';
import { computed, signal, type ReadSignal, type Signal } from '../reactive/signal.js';
import { resolveUiScheme } from '../ui/kit/base.js';

export type Scheme = 'light' | 'dark';
export type UiOption = 'light' | 'dark' | 'auto';

export interface ThemeStateOptions {
  registry: ThemeRegistry;
  storage: StorageAdapter;
  /** Storage key prefix: `viewer`, `editor`, `diff`. */
  product: string;
  scheme: ReadSignal<Scheme>;
  theme?: string | undefined;
  themeDark?: string | undefined;
}

export class ThemeState {
  /** Host attribute `theme`. */
  readonly attr: Signal<string | null>;
  /** Host attribute `theme-dark` (`auto` = the dark counterpart of `theme`). */
  readonly attrDark: Signal<string | null>;
  /** The user's pick (null: none, the default pair); `session` when made in this component. */
  readonly pick: Signal<{ id: string; session: boolean } | null>;
  /** Bumped when themes are registered or changed (the shown theme may look different under the same id). */
  readonly rev: Signal<number> = signal(0);
  /** The theme every canvas, stage, panel and export of the component draws with (the theme menu ticks it). */
  readonly current: ReadSignal<string>;
  /** The pick's linked theme while it is not registered yet (the core loads it, then the pick can follow the scheme). */
  readonly missingLink: ReadSignal<string | null>;
  private readonly key: string;

  constructor(private readonly o: ThemeStateOptions) {
    this.key = `${o.product}.theme`;
    this.attr = signal<string | null>(o.theme ?? null);
    this.attrDark = signal<string | null>(o.themeDark ?? null);
    const stored = o.storage.get<string>(this.key);
    this.pick = signal<{ id: string; session: boolean } | null>(typeof stored === 'string' && stored ? { id: stored, session: false } : null);
    this.current = computed(() => this.resolve());
    this.missingLink = computed(() => {
      this.rev();
      const pick = this.pick(), reg = this.o.registry;
      if (!pick || !reg.has(pick.id) || reg.get(pick.id).appearance === this.o.scheme()) return null;
      return unloadedLink(reg, pick.id);
    });
  }

  /** Re-resolves after the registry changed (a theme loaded or edited). */
  themesChanged(): void {
    this.rev.update((n) => n + 1);
  }

  /** The user picks a theme (remembered per product). */
  choose(id: string): void {
    this.pick.set({ id, session: true });
    this.o.storage.set(this.key, id);
  }

  /** Reads the remembered pick again (the storage changed); a pick made in this session stays. */
  reload(): void {
    if (this.pick.peek()?.session) return;
    const stored = this.o.storage.get<string>(this.key);
    this.pick.set(typeof stored === 'string' && stored ? { id: stored, session: false } : null);
  }

  private resolve(): string {
    this.rev();
    const reg = this.o.registry;
    const scheme = this.o.scheme();
    const pick = this.pick();
    // the pick's family in the chrome's appearance: the pick, its linked theme, else the default theme of that
    // appearance (a pick not registered yet is shown as it is: it loads, then this resolves again)
    const family = (id: string): string => (reg.has(id) ? (linkedTheme(reg, id, scheme) ?? HOUSE[scheme]) : id);
    if (pick?.session) return family(pick.id);
    const attr = this.attr(), dark = this.attrDark();
    if (scheme === 'dark' && dark) {
      const base = attr ?? HOUSE.light;
      const known = reg.has(base) ? reg.get(base) : null;
      if (known && known.appearance === 'dark') return base;
      return dark === 'auto' ? counterpartTheme(reg, base, 'dark') : dark;
    }
    if (attr) return attr;
    if (pick) return family(pick.id);
    return HOUSE[scheme];
  }
}

/** The chrome's light / dark scheme: an explicit `ui`, else the remembered toggle, else the page's. */
export interface SchemeState {
  readonly scheme: Signal<Scheme>;
  /** The `ui` option: explicit light / dark, or `auto` / unset (the remembered toggle, else the page). */
  setUi(ui: UiOption | undefined): void;
  /** The user's toggle: remembered. */
  choose(s: Scheme): void;
  /** Re-resolves (the page's scheme changed). */
  apply(): void;
}

export function schemeState(storage: StorageAdapter, key: string, initial: UiOption | undefined): SchemeState {
  let ui = initial;
  const resolve = (): Scheme => {
    if (ui === 'light' || ui === 'dark') return ui;
    const stored = storage.get<string>(key);
    return stored === 'light' || stored === 'dark' ? stored : resolveUiScheme(null);
  };
  const scheme = signal<Scheme>(resolve());
  const apply = (): void => scheme.set(resolve());
  return {
    scheme,
    apply,
    setUi(u) {
      ui = u;
      apply();
    },
    choose(s) {
      storage.set(key, s);
      ui = s;
      apply();
    },
  };
}

/** Loads themes that are not registered yet: built-ins on demand, others through the theme source (read on every call). */
export function themeLoader(registry: ThemeRegistry, source: () => ThemeSource | undefined, alive: () => boolean): (id: string) => Promise<boolean> {
  const fetched = new Set<string>();
  let from: ThemeSource | undefined;
  const ensure = async (id: string): Promise<boolean> => {
    if (registry.has(id)) return true;
    if (BUILTIN_IDS.includes(id)) return ensureBuiltinThemes().then(() => registry.has(id));
    const src = source() ?? getShared().themeSource;
    // another source may have what the previous one did not
    if (src !== from) {
      fetched.clear();
      from = src;
    }
    if (!src || fetched.has(id)) return registry.has(id);
    fetched.add(id);
    try {
      const file = await src.get(id);
      if (!alive()) return false;
      registry.register(file);
      // a theme that extends another unknown theme pulls that one in too
      if (file.extends && !registry.has(file.extends)) await ensure(file.extends);
      return true;
    } catch {
      // missing or private theme: the diagram stays on baseline with an info diagnostic
      return false;
    }
  };
  return ensure;
}
