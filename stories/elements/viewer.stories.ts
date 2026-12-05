import type { Meta, StoryObj } from '@storybook/web-components-vite';
import '../../src/viewer.js';
import { configure, type HostFullscreen as HostFullscreenHandler } from '../../src/viewer.js';
import { example, exampleHistory, SMALL_ER, SMALL_FLOW, SMALL_SEQUENCE, THEME_IDS, uiArg } from '../support.js';

type ViewerArgs = {
  source: string;
  theme: string;
  themeDark: string;
  fit: 'width' | 'contain' | 'none';
  controls: string[];
  interactive: boolean;
  labels: boolean;
  hoverHighlight: boolean;
  wheel: 'zoom' | 'ctrl' | 'always' | 'never';
  wheelActivation: 'focus' | 'always';
  fallback: 'mermaid' | 'source' | 'error';
  ui: 'light' | 'dark' | 'auto';
  height: number;
  label: string;
  /** An example whose version history the viewer gets (with the `history` control), or none. */
  historyOf: string;
};

/** Builds an `<mmdx-viewer>` from the args (attributes for options, the `source` property for the diagram). */
function viewer(a: Partial<ViewerArgs>, src?: string): HTMLElement {
  const el = document.createElement('mmdx-viewer') as HTMLElement & { source?: string; history?: unknown };
  if (a.theme) el.setAttribute('theme', a.theme);
  if (a.themeDark) el.setAttribute('theme-dark', a.themeDark);
  if (a.fit) el.setAttribute('fit', a.fit);
  if (a.controls) el.setAttribute('controls', a.controls.length ? a.controls.join(' ') : 'none');
  if (a.interactive === false) el.setAttribute('interactive', 'false');
  if (a.labels) el.setAttribute('labels', '');
  if (a.hoverHighlight) el.setAttribute('hover-highlight', '');
  if (a.wheel) el.setAttribute('wheel', a.wheel);
  if (a.wheelActivation) el.setAttribute('wheel-activation', a.wheelActivation);
  if (a.fallback) el.setAttribute('fallback', a.fallback);
  if (a.ui) el.setAttribute('ui', a.ui);
  if (a.label) el.setAttribute('label', a.label);
  if (a.height) el.style.height = `${a.height}px`;
  const versions = a.historyOf ? exampleHistory(a.historyOf) : null;
  if (versions) el.history = versions;
  if (src) el.setAttribute('src', src);
  else el.source = versions ? versions[0]!.source : a.source ?? SMALL_FLOW;
  for (const type of ['mmdx-render', 'mmdx-error', 'mmdx-link', 'mmdx-fullscreen'])
    el.addEventListener(type, (e) => console.info(type, (e as CustomEvent).detail));
  return el;
}

const frame = (...children: Node[]): HTMLElement => {
  const d = document.createElement('div');
  d.style.cssText = 'padding:16px;display:grid;gap:16px;';
  d.append(...children);
  return d;
};

const meta: Meta<ViewerArgs> = {
  title: 'Elements/Viewer',
  tags: ['autodocs'],
  parameters: {
    schemeTheme: true,
    docs: {
      description: {
        component:
          '`<mmdx-viewer>` renders a styled Mermaid diagram (flowchart, sequence, ER) read-only: pan and zoom, layers, ' +
          'a pen overlay, a code view (the Mermaid code without styles), export and fullscreen. Import `@mmdx/studio/viewer`; the source comes from an inline ' +
          '`<script type="text/mermaid">`, the `src` attribute or the `source` property. Events: `mmdx-render`, `mmdx-error`, ' +
          '`mmdx-link`, `mmdx-fullscreen` (logged to the console here).',
      },
    },
  },
  render: (a) => frame(viewer(a)),
  argTypes: {
    source: { control: 'text', description: 'Mermaid source, with the `%%@` layout metadata.' },
    theme: { control: 'select', options: THEME_IDS },
    themeDark: { control: 'select', options: ['', ...THEME_IDS], description: 'Theme used when the page is dark (`theme-dark`).' },
    fit: { control: 'inline-radio', options: ['width', 'contain', 'none'] },
    controls: { control: 'check', options: ['zoom', 'layers', 'pen', 'code', 'export', 'fullscreen'] },
    wheel: { control: 'inline-radio', options: ['zoom', 'ctrl', 'always', 'never'], description: 'What the wheel does once the viewer is active.' },
    wheelActivation: { control: 'inline-radio', options: ['focus', 'always'], description: 'When the wheel reaches the diagram (`wheel-activation`): once it is clicked or focused, or at once.' },
    fallback: { control: 'inline-radio', options: ['mermaid', 'source', 'error'], description: 'What to show for diagram types mmdx does not render.' },
    ui: uiArg,
    height: { control: { type: 'number', min: 0, step: 20 }, description: 'Fixed height in px (0 = natural height).' },
  },
  args: {
    source: SMALL_FLOW,
    fit: 'width',
    controls: ['zoom', 'fullscreen'],
    interactive: true,
    labels: false,
    hoverHighlight: false,
    wheel: 'zoom',
    wheelActivation: 'focus',
    fallback: 'mermaid',
    height: 0,
    label: '',
  },
};
export default meta;

type Story = StoryObj<ViewerArgs>;

export const Flowchart: Story = {};

export const Sequence: Story = { args: { source: SMALL_SEQUENCE } };

export const EntityRelationship: Story = { name: 'ER diagram', args: { source: SMALL_ER } };

/** A mindmap (T08): the two-sided tidy tree, the seven shapes, branch colours, icons as label tokens, markdown. */
export const Mindmap: Story = { args: { source: example('product-mindmap') } };

/** Colour by depth (`config.mindmap.colorBy`), the right-hand layout, an `::icon()`, a quoted label and a folded branch (+N). */
/** A state diagram (T09): composites, concurrency regions, notes, choice, fork and join, description rows, the frontmatter title. */
export const StateDiagram: Story = { name: 'State diagram', args: { source: example('order-lifecycle') } };

/** A left-to-right state diagram with presets from metadata and a cycle. */
export const StateTrafficLight: Story = { name: 'State diagram: traffic light', args: { source: example('traffic-light') } };

export const MindmapByDepth: Story = { name: 'Mindmap: colour by depth, folded branch', args: { source: example('study-notes') } };

export const AllControls: Story = {
  name: 'All controls',
  args: { source: example('production-microservices'), controls: ['zoom', 'layers', 'pen', 'code', 'export', 'fullscreen'] },
  parameters: { docs: { description: { story: 'Zoom, layers, pen (draw on top of the diagram), code view (the Mermaid code without metadata and styles, with Copy), export (SVG / PNG / Mermaid) and fullscreen.' } } },
};

export const WithHistory: Story = {
  name: 'With history',
  args: { historyOf: 'atom-schema-er', controls: ['zoom', 'history', 'fullscreen'] },
  parameters: { docs: { description: { story: '`controls="history"` and a `history` (the versions of the diagram): the History button opens the version panel — one version as it was, or a comparison with the current one; Back returns to the diagram.' } } },
};

export const HostFullscreen: Story = {
  name: 'Host full screen (sandboxed iframe)',
  render: (a) => {
    const box = document.createElement('div');
    box.style.cssText = 'border:1px dashed #9aa3b5;border-radius:8px;overflow:hidden;';
    const el = viewer(a) as HTMLElement & { fullscreen?: HostFullscreenHandler };
    // stands in for a sandboxed iframe without allowfullscreen: the browser's full screen is unavailable here
    Object.defineProperty(el, 'requestFullscreen', { value: undefined });
    let shown = false;
    const show = (on: boolean): void => {
      shown = on;
      box.style.cssText = on
        ? 'position:fixed;inset:0;z-index:1000;background:#fff;'
        : 'border:1px dashed #9aa3b5;border-radius:8px;overflow:hidden;';
    };
    el.fullscreen = { available: () => true, enter: async () => show(true), exit: async () => show(false), active: () => shown };
    el.addEventListener('mmdx-fullscreen-request', (e) => console.info('mmdx-fullscreen-request', (e as CustomEvent).detail));
    box.append(el);
    return frame(box);
  },
  args: { source: example('production-microservices'), controls: ['zoom', 'fullscreen'] },
  parameters: { docs: { description: { story: 'The browser\'s full screen is unavailable (as in a sandboxed iframe without `allowfullscreen`), so the full-screen button calls the host page\'s `fullscreen` handler, which shows the viewer in a modal-like box. `mmdx-fullscreen-request` (cancelable) comes first.' } } },
};

export const ContainInFixedBox: Story = {
  name: 'Fit: contain in a fixed box',
  args: { source: example('docker-deploy-sequence'), fit: 'contain', height: 360, controls: ['zoom', 'layers', 'code'] },
};

export const NaturalSize: Story = { name: 'Fit: none (natural size)', args: { fit: 'none', height: 360 } };

export const NonInteractive: Story = {
  name: 'Non-interactive',
  args: { source: example('atom-schema-er'), interactive: false, controls: [] },
  parameters: { docs: { description: { story: 'A static picture: no pan, zoom, hover or selection.' } } },
};

export const HoverHighlight: Story = {
  name: 'Hover highlight and labels',
  args: { source: example('fusion-services'), hoverHighlight: true, labels: true, controls: ['zoom', 'code'] },
};

/** Text around the viewers, so the page scrolls past them. */
const filler = (n: number): HTMLElement => {
  const p = document.createElement('p');
  p.style.cssText = 'font:14px/1.6 system-ui;color:#6b7385;margin:0;';
  p.textContent = 'Scroll the page over the diagrams: they scroll with it like images. Click one (or Tab to it) and the wheel zooms it; click outside or press Esc to give the wheel back to the page. '.repeat(n);
  return p;
};

export const InALongPage: Story = {
  name: 'In a long page (wheel activation)',
  render: (a) => frame(filler(6), viewer({ ...a, source: example('production-microservices') }), filler(10), viewer(a), filler(14)),
  parameters: { docs: { description: { story: 'The default `wheel-activation="focus"`: until a viewer is clicked, tapped or focused, the wheel (with Shift or ⌘ / Ctrl too) and touch scroll the page; ⌘ / Ctrl + wheel shows a short "Click to zoom" hint. Once active (a thin ring), the wheel zooms at the pointer and Shift + wheel pans, until the focus leaves it or Esc.' } } },
};

export const WheelAlways: Story = {
  name: 'The wheel at once (wheel-activation="always")',
  args: { wheelActivation: 'always', height: 400, fit: 'contain' },
  parameters: { docs: { description: { story: 'For a viewer that fills the page: the wheel zooms without a click first.' } } },
};

export const WheelCtrl: Story = { name: 'Only ⌘ / Ctrl + wheel zooms (wheel="ctrl")', args: { wheel: 'ctrl', height: 400, fit: 'contain' } };

export const DarkChrome: Story = {
  name: 'Dark chrome and theme',
  args: { ui: 'dark', theme: 'default-dark', controls: ['zoom', 'layers', 'export', 'fullscreen'], source: example('production-microservices') },
  parameters: { backgrounds: { default: 'dark' } },
  render: (a) => {
    const f = frame(viewer(a));
    f.style.background = '#121418';
    return f;
  },
};

export const ThemeGallery: Story = {
  name: 'Every theme',
  render: (a) =>
    frame(
      ...THEME_IDS.flatMap((id) => {
        const h = document.createElement('h3');
        h.textContent = id;
        h.style.cssText = 'margin:8px 0 0;font:600 14px system-ui;';
        return [h, viewer({ ...a, theme: id, fit: 'contain', height: 300, controls: [] })];
      }),
    ),
  args: { source: SMALL_FLOW },
};

// a host icon pack (T04): stock Mermaid receives it with the built-in Tabler subset before a fallback render
configure({
  iconPacks: [{
    name: 'demo',
    icons: {
      prefix: 'demo', width: 24, height: 24,
      icons: { rocket: { body: '<path fill="#e8590c" d="M12 2c3 2 5 6 5 10l-2 4H9l-2-4c0-4 2-8 5-10z"/><circle cx="12" cy="9" r="2" fill="#fff"/><path fill="#fab005" d="M9 17h6l-3 5z"/>' } },
    },
  }],
});

export const MermaidFallbackIcons: Story = {
  name: 'Stock Mermaid fallback with icons',
  parameters: {
    docs: { description: { story: 'An architecture diagram (a type mmdx does not draw) rendered by stock Mermaid, which receives the icon packs of `configure({ iconPacks })` and the built-in Tabler subset (`tabler:`) before it renders.' } },
  },
  args: {
    controls: [],
    source: `architecture-beta
  group api(tabler:cloud)[API]
  service db(tabler:database)[Database] in api
  service server(tabler:server)[Server] in api
  service launch(demo:rocket)[Deploy] in api
  db:L -- R:server
  launch:T -- B:server`,
  },
};

export const FromSrc: Story = {
  name: 'Loaded from src',
  render: (a) => frame(viewer(a, 'static/examples/microservice-patterns.mmdx')),
  args: { controls: ['zoom', 'layers', 'fullscreen'] },
};

export const InlineScript: Story = {
  name: 'Inline <script type="text/mermaid">',
  render: () => {
    const host = document.createElement('div');
    host.style.padding = '16px';
    host.innerHTML = `<mmdx-viewer controls="zoom fullscreen"><script type="text/mermaid">
flowchart LR
  a([Start]) --> b{Valid?}
  b -->|yes| c[Process]
  b -->|no| d[Reject]
  click c href "https://mermaid.js.org"
</script></mmdx-viewer>`;
    return host;
  },
};

export const UnsupportedSource: Story = {
  name: 'Unsupported type: source fallback',
  args: { source: 'pie title Pets\n  "Dogs" : 386\n  "Cats" : 85', fallback: 'source' },
};

export const UnsupportedMermaid: Story = {
  name: 'Unsupported type: stock Mermaid fallback',
  args: { source: 'pie title Pets\n  "Dogs" : 386\n  "Cats" : 85', fallback: 'mermaid' },
};

export const Broken: Story = {
  name: 'Syntax error',
  args: { source: 'flowchart LR\n  a --> \n  b[unclosed --> c', fallback: 'error' },
};

export const Sanitised: Story = {
  name: 'Unsafe input is sanitised',
  args: {
    source: `flowchart LR
  A["<img src=x onerror=alert(1)>"] --> B
  style A fill:red" onmouseover="alert(2)
  click B href "javascript:alert(3)"`,
  },
  parameters: { docs: { description: { story: 'HTML in labels is text, style values are validated and `javascript:` links are dropped.' } } },
};
