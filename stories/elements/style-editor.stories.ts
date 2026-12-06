import type { Meta, StoryObj } from '@storybook/web-components-vite';
import '../../src/style-editor.js';
import { memoryStyleStore } from '../../src/adapters/themes.js';
import { memoryStorage } from '../../src/adapters/storage.js';
import type { MmdxStyleEditorElement } from '../../src/elements/style-editor.js';
import type { StyleFile } from '../../src/core/theme/types.js';
import { BUILTIN_THEMES } from '../../src/core/theme/builtin.js';
import { SMALL_ER, SMALL_FLOW, SMALL_SEQUENCE, THEME_FILES, uiArg } from '../support.js';

type StyleEditorArgs = {
  style: string;
  previewTheme: string;
  canEdit: boolean;
  canDelete: boolean;
  presentation: 'inline' | 'dialog';
  ui: 'light' | 'dark' | 'auto';
  customSamples: boolean;
  savedStyle: boolean;
  page: 'global' | 'flowchart' | 'sequence' | 'er' | 'state' | 'mindmap';
};

/** The shipped themes besides the built-ins, as a host's theme source (the strip shows the style in each). */
const SHIPPED = THEME_FILES.filter((t) => !BUILTIN_THEMES.some((b) => b.id === t.id));
const themeSource = { list: async () => SHIPPED.map((t) => ({ id: t.id, name: t.name ?? t.id, appearance: t.appearance === 'dark' ? ('dark' as const) : ('light' as const), extends: t.extends ?? null })), get: async (id: string) => SHIPPED.find((t) => t.id === id)! };
/** A saved style with overrides: its flowchart nodes square, its ER diagrams crisp and solid (a type's own look). */
const TEAM = { id: 'team', name: 'Team', extends: 'clean', look: { handDrawn: 25, fillStyle: 'dots' }, flowchart: { node: { radius: 2 } }, er: { look: { handDrawn: 0, fillStyle: 'solid' } } } as StyleFile;

function styleEditor(a: Partial<StyleEditorArgs>): HTMLElement {
  const el = document.createElement('mmdx-style-editor') as MmdxStyleEditorElement;
  // saved styles in memory (nothing is written anywhere)
  el.store = memoryStyleStore(a.savedStyle ? [TEAM] : []);
  el.themeSource = themeSource;
  el.storage = memoryStorage();
  if (a.customSamples) el.samples = { flowchart: SMALL_FLOW, sequence: SMALL_SEQUENCE, er: SMALL_ER };
  if (a.style) el.setAttribute('style-id', a.style);
  if (a.previewTheme) el.setAttribute('preview-theme', a.previewTheme);
  el.setAttribute('can-edit', String(a.canEdit ?? true));
  el.setAttribute('can-delete', String(a.canDelete ?? true));
  if (a.presentation) el.setAttribute('presentation', a.presentation);
  if (a.ui) el.setAttribute('ui', a.ui);
  el.style.cssText = 'display:block;height:760px;';
  if (a.page && a.page !== 'global') void el.ready.then(() => el.instance?.showPage(a.page!));
  for (const type of ['mmdx-style-save', 'mmdx-style-saved', 'mmdx-style-dirty', 'mmdx-style-select', 'mmdx-style-close'])
    el.addEventListener(type, (e) => console.info(type, (e as CustomEvent).detail));
  return el;
}

const meta: Meta<StyleEditorArgs> = {
  title: 'Elements/Style editor',
  tags: ['autodocs'],
  parameters: {
    schemeTheme: true,
    docs: {
      story: { inline: false, iframeHeight: 800 },
      description: {
        component:
          '`<mmdx-style-editor>` edits a style, how the items of every diagram type look. Start from and the name sit above ' +
          'the pages: **Global** sets hand-drawn %, fill style, corner radius, line weight, font and text size, connectors, ' +
          'arrow heads and the hand-drawn font for every diagram type, its preview going through the types (arrows, dots, ' +
          '←/→); a page per diagram type overrides them for that type (each marked Global or Overridden, with a reset to ' +
          'Global; the tab counts the overrides), has a few item fields of its own and previews that type only. The right ' +
          'half previews the style in every theme; a thumbnail makes its theme the large one. A built-in style starts a ' +
          'copy, a saved one is edited in place. Import `@mmdx/studio/style-editor`.',
      },
    },
  },
  render: (a) => styleEditor(a),
  argTypes: {
    style: { control: 'select', options: ['clean', 'sketch', 'mermaid', 'team'] },
    previewTheme: { control: 'select', options: THEME_FILES.map((t) => t.id) },
    presentation: { control: 'inline-radio', options: ['inline', 'dialog'] },
    ui: uiArg,
    customSamples: { control: 'boolean', description: 'Pass small custom `samples` for the preview instead of the defaults.' },
    savedStyle: { control: 'boolean', description: 'A saved style (Team) in the store: it is edited in place.' },
    page: { control: 'select', options: ['global', 'flowchart', 'sequence', 'er', 'state', 'mindmap'], description: 'The page shown first (`showPage()`).' },
  },
  args: { canEdit: true, canDelete: true, presentation: 'inline', customSamples: false, savedStyle: false, page: 'global' },
};
export default meta;

type Story = StoryObj<StyleEditorArgs>;

export const Default: Story = {};

export const Sketch: Story = { name: 'Starting from Sketch, previewed in Dracula', args: { style: 'sketch', previewTheme: 'dracula', ui: 'dark' } };

export const SavedStyle: Story = { name: 'A saved style, edited in place', args: { savedStyle: true, style: 'team' } };

export const TypePage: Story = {
  name: 'A diagram type’s page, with overrides',
  args: { savedStyle: true, style: 'team', page: 'er' },
  parameters: { docs: { description: { story: 'The ER page of a saved style whose ER diagrams are crisp and solid while the rest is hand-drawn and dotted: its overridden settings are marked, the others follow Global; the preview shows ER diagrams only.' } } },
};

export const ReadOnly: Story = { name: 'Read-only (can-edit=false)', args: { canEdit: false, canDelete: false } };

export const CustomSamples: Story = { name: 'Custom samples', args: { customSamples: true } };

export const Dialog: Story = {
  name: 'Dialog presentation',
  args: { presentation: 'dialog' },
  parameters: { docs: { description: { story: 'Shown as a modal over the page, as the studio opens it; Esc or the close button asks about unsaved changes.' } } },
};
