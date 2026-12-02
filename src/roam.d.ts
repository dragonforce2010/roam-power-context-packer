/**
 * The parts of `window.roamAlphaAPI` the lab extensions call (documented in Roam's
 * developer-documentation graph, 2026-12-01).
 *
 * Synced from roam-plugin-lab/shared — edit there, then run `npm run sync-core`.
 */
type RoamOrder = number | "first" | "last";

interface RoamBlockContext {
  "block-string": string;
  "block-uid": string;
  heading: number | null;
  "page-uid": string;
  "read-only?": boolean;
  "window-id": string;
}

interface RoamMenuCommand<C> {
  label: string;
  callback: (context: C) => void;
  "display-conditional"?: (context: C) => boolean;
}

interface RoamMenu<C> {
  addCommand: (command: RoamMenuCommand<C>) => unknown;
  removeCommand: (command: { label: string }) => unknown;
}

interface RoamBlockWrite {
  uid?: string;
  string?: string;
  heading?: number;
  open?: boolean;
  "text-align"?: string;
  "children-view-type"?: string;
}

interface RoamExtensionInfo {
  id: string;
  name: string;
  type: string;
  enabled: boolean;
  running: boolean;
}

interface Window {
  roamAlphaAPI?: {
    q: (query: string, ...args: unknown[]) => unknown;
    pull: (pattern: string, eid: unknown) => Record<string, unknown> | null;
    data: {
      q: (query: string, ...args: unknown[]) => unknown;
      pull: (pattern: string, eid: unknown) => Record<string, unknown> | null;
      async: {
        q: (query: string, ...args: unknown[]) => Promise<unknown>;
      };
      addPullWatch?: (pattern: string, eid: string, callback: (before: unknown, after: unknown) => void) => Promise<unknown>;
      removePullWatch?: (pattern: string, eid: string, callback?: (before: unknown, after: unknown) => void) => Promise<unknown>;
      undo?: () => Promise<unknown>;
      block: {
        create: (args: { location: { "parent-uid": string; order: RoamOrder }; block: RoamBlockWrite }) => Promise<unknown>;
        update: (args: { block: RoamBlockWrite & { uid: string } }) => Promise<unknown>;
        move: (args: { location: { "parent-uid": string; order: RoamOrder }; block: { uid: string } }) => Promise<unknown>;
        delete: (args: { block: { uid: string } }) => Promise<unknown>;
        reorderBlocks?: (args: { location: { "parent-uid": string }; blocks: string[] }) => Promise<unknown>;
        fromMarkdown?: (args: { location: { "parent-uid": string; order: RoamOrder }; "markdown-string": string }) => Promise<{ uids: string[] }>;
      };
      page: {
        create: (args: { page: { title: string; uid?: string; "children-view-type"?: string } }) => Promise<unknown>;
        fromMarkdown?: (args: { page: { title: string; uid?: string }; "markdown-string": string }) => Promise<{ uid: string }>;
        delete: (args: { page: { uid: string } }) => Promise<unknown>;
      };
    };
    ui: {
      getFocusedBlock: () => { "block-uid": string; "window-id": string } | null;
      setBlockFocusAndSelection?: (args: { location: { "block-uid": string; "window-id": string }; selection?: { start: number; end?: number } }) => Promise<unknown>;
      mainWindow: {
        openPage: (args: { page: { uid?: string; title?: string } }) => Promise<unknown>;
        openBlock: (args: { block: { uid: string } }) => Promise<unknown>;
        getOpenPageOrBlockUid: () => Promise<string | null>;
        getOpenView?: () => Promise<{ type: string; uid?: string; title?: string; id?: string }>;
        registerComponent?: (id: string, component: unknown) => unknown;
        unregisterComponent?: (id: string) => unknown;
        openComponent?: (id: string, ...args: unknown[]) => unknown;
        closeComponent?: () => unknown;
      };
      rightSidebar: {
        addWindow: (args: { window: { type: "block" | "outline" | "mentions" | "graph"; "block-uid": string } }) => Promise<unknown>;
        open?: () => Promise<unknown>;
      };
      components: {
        renderBlock: (args: { uid: string; el: HTMLElement; "open?"?: boolean; "zoom-path?"?: boolean }) => unknown;
        renderString?: (args: { string: string; el: HTMLElement }) => unknown;
        unmountNode?: (args: { el: HTMLElement }) => unknown;
      };
      filters?: {
        getPageLinkedRefsFilters: (args: { page: { title?: string; uid?: string } }) => { includes?: string[]; removes?: string[] };
        setPageLinkedRefsFilters: (args: { page: { title?: string; uid?: string }; filters: { includes?: string[]; removes?: string[] } }) => Promise<unknown>;
      };
      blockContextMenu?: RoamMenu<RoamBlockContext>;
      msContextMenu?: RoamMenu<Record<string, unknown>>;
      pageContextMenu?: RoamMenu<{ "page-uid": string; "page-title": string; "window-id"?: string }>;
      multiselect?: { getSelected: () => { "block-uid": string; "window-id": string }[] };
      individualMultiselect?: { getSelectedUids: () => string[] };
    };
    util: {
      generateUID: () => string;
      dateToPageTitle: (date: Date) => string;
      dateToPageUid: (date: Date) => string;
      pageTitleToDate?: (title: string) => Date | null;
    };
    user?: { uid: () => string | null };
    graph?: { name: string; type: string; isEncrypted: boolean };
    depot?: {
      getInstalledExtensions?: () => Promise<Record<string, RoamExtensionInfo>>;
    };
  };
}

/** Stylesheets are bundled as strings (webpack `asset/source`) and injected into style slots. */
declare module "*.css" {
  const css: string;
  export default css;
}
