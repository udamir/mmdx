import type { Meta, StoryObj } from '@storybook/web-components-vite';
import '../../src/theme-editor.js';
import { memoryStyleStore, memoryThemeStore } from '../../src/adapters/themes.js';
import { memoryStorage } from '../../src/adapters/storage.js';
import type { MmdxThemeEditorElement } from '../../src/elements/theme-editor.js';
import type { ThemeFile } from '../../src/core/theme/types.js';
import { BUILTIN_THEMES } from '../../src/core/theme/builtin.js';
import { SMALL_ER, SMALL_FLOW, SMALL_SEQUENCE, THEME_FILES, THEME_IDS, uiArg } from '../support.js';

type ThemeEditorArgs = {
  theme: string;
  canEdit: boolean;
  canDelete: boolean;
  canPublish: boolean;
  presentation: 'inline' | 'dialog';
  ui: 'light' | 'dark' | 'auto';
  customSamples: boolean;
  savedTheme: boolean;
  hostStyle: boolean;
  page: 'colours' | 'all';
};

/** The shipped theme files besides the built-ins: read only, as a host's source. */
const SHIPPED = THEME_FILES.filter((t) => !BUILTIN_THEMES.some((b) => b.id === t.id));
const source = { list: async () => SHIPPED.map((t) => ({ id: t.id, name: t.name ?? t.id, appearance: t.appearance === 'dark' ? ('dark' as const) : ('light' as const), extends: t.extends ?? null })), get: async (id: string) => SHIPPED.find((t) => t.id === id)! };
const OCEAN: ThemeFile = { id: 'ocean', name: 'Ocean', extends: 'default-light', appearance: 'light', palette: { page: '#f3f8fb', paper: '#ffffff', azure: '#0077aa', sky: '#cfe6f1' } };

function themeEditor(a: Partial<ThemeEditorArgs>): HTMLElement {
  const el = document.createElement('mmdx-theme-editor') as MmdxThemeEditorElement;
  // the shipped themes read only; saved themes in memory (nothing is written anywhere)
  el.source = source;
  el.store = memoryThemeStore(a.savedTheme ? [OCEAN] : []);
  el.storage = memoryStorage();
  if (a.hostStyle) el.styleSource = memoryStyleStore([{ id: 'team', name: 'Team', extends: 'clean', look: { handDrawn: 25, fillStyle: 'dots' }, flowchart: { node: { radius: 2 } } }]);
  if (a.customSamples) el.samples = { flowchart: SMALL_FLOW, sequence: SMALL_SEQUENCE, er: SMALL_ER };
  if (a.theme) el.setAttribute('theme', a.theme);
  el.setAttribute('can-edit', String(a.canEdit ?? true));
  el.setAttribute('can-delete', String(a.canDelete ?? true));
  el.setAttribute('can-publish', String(a.canPublish ?? false));
  if (a.presentation) el.setAttribute('presentation', a.presentation);
  if (a.ui) el.setAttribute('ui', a.ui);
  el.style.cssText = 'display:block;height:760px;';
  if (a.page === 'all') void el.ready.then(() => el.instance?.showPage('all'));
  for (const type of ['mmdx-theme-save', 'mmdx-theme-saved', 'mmdx-theme-dirty', 'mmdx-theme-select', 'mmdx-theme-close'])
    el.addEventListener(type, (e) => console.info(type, (e as CustomEvent).detail));
  return el;
}

const meta: Meta<ThemeEditorArgs> = {
  title: 'Elements/Theme editor',
  tags: ['autodocs'],
  parameters: {
    schemeTheme: true,
    docs: {
      story: { inline: false, iframeHeight: 800 },
      description: {
        component:
          '`<mmdx-theme-editor>` edits a theme\'s colours. It opens a draft with stock Mermaid\'s colours (Mermaid ' +
          'Default, or Mermaid Dark in a dark UI); **Use theme** (in the header) loads a built-in, shipped or saved theme ' +
          'into it, or **Import…** a file, then you edit and **Save** (a saved theme is edited in place, anything else saved ' +
          'as a new theme; **Save as new** in the ⋯ menu copies a saved one). **Colours** has the name, the appearance and ' +
          'the linked theme, four base colours and six accents (every named colour is derived from them); **All colours** ' +
          'the role colours and every named colour (picking one pins it; a dot on the tab while one is). The right half ' +
          'previews the theme in every style, one diagram type at a time (arrows, dots, ←/→); a thumbnail makes its style ' +
          'the large one. Import `@mmdx/studio/theme-editor`.',
      },
    },
  },
  render: (a) => themeEditor(a),
  argTypes: {
    theme: { control: 'select', options: ['', ...THEME_IDS, 'ocean'], description: 'A theme loaded into the draft (`theme`); empty: a new draft with stock Mermaid’s colours.' },
    presentation: { control: 'inline-radio', options: ['inline', 'dialog'] },
    ui: uiArg,
    customSamples: { control: 'boolean', description: 'Pass small custom `samples` for the preview instead of the defaults.' },
    savedTheme: { control: 'boolean', description: 'A saved theme (Ocean) in the store: it is edited in place.' },
    hostStyle: { control: 'boolean', description: 'A host style (Team) through `styleSource`: one more thumbnail.' },
    page: { control: 'inline-radio', options: ['colours', 'all'], description: 'The page shown first (`showPage()`).' },
  },
  args: { canEdit: true, canDelete: true, canPublish: false, presentation: 'inline', customSamples: false, savedTheme: false, hostStyle: false, page: 'colours' },
};
export default meta;

type Story = StoryObj<ThemeEditorArgs>;

export const Default: Story = {};

export const DarkUi: Story = { name: 'A new draft in a dark UI (Mermaid Dark)', args: { ui: 'dark' } };

export const DarkTheme: Story = { name: 'Dracula loaded (theme), in a dark UI', args: { theme: 'dracula', ui: 'dark' } };

export const SavedTheme: Story = { name: 'A saved theme, edited in place', args: { savedTheme: true, theme: 'ocean' } };

export const AllColours: Story = {
  name: 'All colours',
  args: { savedTheme: true, theme: 'ocean', page: 'all' },
  parameters: { docs: { description: { story: 'The All colours page of a saved theme: the role colours, one row each, and every named colour; a colour picked here is pinned.' } } },
};

export const HostStyles: Story = { name: 'With a host style in the preview', args: { hostStyle: true } };

export const ReadOnly: Story = {
  name: 'Read-only (can-edit=false)',
  args: { canEdit: false, canDelete: false },
};

export const CustomSamples: Story = { name: 'Custom samples', args: { customSamples: true, theme: 'github-light' } };

export const Dialog: Story = {
  name: 'Dialog presentation',
  args: { presentation: 'dialog' },
  parameters: { docs: { description: { story: 'Shown as a modal over the page, as the studio opens it; Esc or the close button asks about unsaved changes.' } } },
};
