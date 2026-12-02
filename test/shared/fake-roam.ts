/**
 * Fakes for `extensionAPI` (async settings like Roam) and the UI half of
 * `window.roamAlphaAPI` (menus, main-window components, render helpers, utils).
 * Synced from roam-plugin-lab/shared — edit there, then run `npm run sync-core`.
 */
import type { AiTool, ExtensionAPI, OnloadArgs, PanelConfig, SlashCommand } from "../../src/types";

export interface FakeRoam {
  args: OnloadArgs;
  api: ExtensionAPI;
  stored: Map<string, unknown>;
  commands: Map<string, () => void>;
  slash: Map<string, SlashCommand>;
  tools: Map<string, AiTool>;
  panels: PanelConfig[];
  menus: Record<"blockContextMenu" | "msContextMenu" | "pageContextMenu", Map<string, RoamMenuCommand<never>>>;
  components: Map<string, unknown>;
  openedComponent: { id: string; args: unknown[] } | null;
  opened: { kind: "page" | "block" | "sidebar"; uid: string }[];
  rendered: { uid: string; el: HTMLElement }[];
  focused: { "block-uid": string; "window-id": string } | null;
  view: { type: string; uid?: string; title?: string };
  selected: string[];
}

export function fakeRoam(initial: Record<string, unknown> = {}): FakeRoam {
  const stored = new Map<string, unknown>(Object.entries(initial));
  const commands = new Map<string, () => void>();
  const slash = new Map<string, SlashCommand>();
  const tools = new Map<string, AiTool>();
  const panels: PanelConfig[] = [];
  const api: ExtensionAPI = {
    settings: {
      canSet: true,
      panel: { create: (config) => void panels.push(config) },
      get: (key) => stored.get(key) ?? null,
      set: (key, value) =>
        Promise.resolve().then(() => {
          if (value === null) stored.delete(key);
          else stored.set(key, value);
        }),
    },
    ui: {
      commandPalette: {
        addCommand: ({ label, callback }) => void commands.set(label, callback),
        removeCommand: ({ label }) => void commands.delete(label),
      },
      slashCommand: {
        addCommand: (command) => void slash.set(command.label, command),
        removeCommand: ({ label }) => void slash.delete(label),
      },
    },
    ai: {
      addTool: (tool) => void tools.set(tool.name, tool),
      removeTool: ({ name }) => void tools.delete(name),
    },
  };
  const menu = () => new Map<string, RoamMenuCommand<never>>();
  const fake: FakeRoam = {
    args: { extensionAPI: api, extension: { version: "test" } },
    api,
    stored,
    commands,
    slash,
    tools,
    panels,
    menus: { blockContextMenu: menu(), msContextMenu: menu(), pageContextMenu: menu() },
    components: new Map(),
    openedComponent: null,
    opened: [],
    rendered: [],
    focused: null,
    view: { type: "outline", uid: "page-uid", title: "Page" },
    selected: [],
  };
  const menuApi = (name: keyof FakeRoam["menus"]) => ({
    addCommand: (command: RoamMenuCommand<never>) => void fake.menus[name].set(command.label, command),
    removeCommand: ({ label }: { label: string }) => void fake.menus[name].delete(label),
  });
  let seq = 0;
  (window as unknown as { roamAlphaAPI: unknown }).roamAlphaAPI = {
    q: () => [],
    pull: () => null,
    data: { q: () => [], pull: () => null, async: { q: async () => [] }, block: {}, page: {} },
    ui: {
      getFocusedBlock: () => fake.focused,
      setBlockFocusAndSelection: async () => undefined,
      mainWindow: {
        openPage: async ({ page }: { page: { uid?: string; title?: string } }) => void fake.opened.push({ kind: "page", uid: page.uid ?? page.title ?? "" }),
        openBlock: async ({ block }: { block: { uid: string } }) => void fake.opened.push({ kind: "block", uid: block.uid }),
        getOpenPageOrBlockUid: async () => fake.view.uid ?? null,
        getOpenView: async () => fake.view,
        registerComponent: (id: string, component: unknown) => void fake.components.set(id, component),
        unregisterComponent: (id: string) => void fake.components.delete(id),
        openComponent: (id: string, ...args: unknown[]) => void (fake.openedComponent = { id, args }),
        closeComponent: () => void (fake.openedComponent = null),
      },
      rightSidebar: { addWindow: async ({ window: w }: { window: { "block-uid": string } }) => void fake.opened.push({ kind: "sidebar", uid: w["block-uid"] }), open: async () => undefined },
      components: {
        renderBlock: ({ uid, el }: { uid: string; el: HTMLElement }) => {
          el.setAttribute("data-rendered-block", uid);
          fake.rendered.push({ uid, el });
        },
        renderString: ({ string, el }: { string: string; el: HTMLElement }) => {
          el.textContent = string;
        },
        unmountNode: ({ el }: { el: HTMLElement }) => {
          el.removeAttribute("data-rendered-block");
          el.textContent = "";
        },
      },
      blockContextMenu: menuApi("blockContextMenu"),
      msContextMenu: menuApi("msContextMenu"),
      pageContextMenu: menuApi("pageContextMenu"),
      multiselect: { getSelected: () => fake.selected.map((uid) => ({ "block-uid": uid, "window-id": "main-window" })) },
      individualMultiselect: { getSelectedUids: () => [] },
      rightSidebarWindows: [],
    },
    util: {
      generateUID: () => `gen${(++seq).toString().padStart(6, "0")}`,
      dateToPageTitle: undefined,
      dateToPageUid: undefined,
    },
    user: { uid: () => "user-me" },
    graph: { name: "test", type: "hosted", isEncrypted: false },
  };
  return fake;
}

export function resetDom(): void {
  document.head.innerHTML = "";
  document.body.innerHTML = "";
  document.documentElement.className = "";
  document.body.className = "";
}

/** Lets pending promises and React effects run. */
export async function flush(times = 3): Promise<void> {
  for (let i = 0; i < times; i++) await new Promise((resolve) => setTimeout(resolve, 0));
}

/** A minimal Roam shell: top bar, main article, sidebars. */
export function roamShell(): void {
  document.body.innerHTML = `
    <div class="roam-app"><div class="roam-main">
      <div class="rm-topbar"><div class="rm-find-or-create-wrapper"></div><span class="rm-topbar__sync"></span></div>
      <div class="roam-body-main"><div class="rm-article-wrapper"><div class="roam-article"></div></div></div>
    </div>
    <div class="roam-sidebar-container"><div class="roam-sidebar-content"><div class="starred-pages-wrapper"></div></div></div>
    <div id="roam-right-sidebar-content"></div></div>`;
}

export function keydown(key: string, init: KeyboardEventInit = {}, target: EventTarget = document.body): KeyboardEvent {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}
