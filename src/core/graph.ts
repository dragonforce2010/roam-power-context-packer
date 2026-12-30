/**
 * The graph operations the lab extensions need, behind one interface: `roamGraph()`
 * talks to `window.roamAlphaAPI`; tests use an in-memory graph with the same contract.
 *
 * Synced from roam-plugin-lab/shared — edit there, then run `npm run sync-core`.
 */
export type Order = number | "first" | "last";

export interface BlockInfo {
  uid: string;
  string: string;
  order: number;
  open: boolean;
  heading: number | null;
  viewType: string | null;
  textAlign: string | null;
  /** Uid of the parent block or page. */
  parentUid: string | null;
  pageUid: string | null;
  pageTitle: string | null;
  childUids: string[];
  createTime: number;
  editTime: number;
  createUserUid: string | null;
}

export interface TreeNode {
  uid: string;
  string: string;
  order: number;
  open: boolean;
  heading: number | null;
  viewType: string | null;
  textAlign: string | null;
  children: TreeNode[];
}

export interface PageInfo {
  uid: string;
  title: string;
  createTime: number;
  editTime: number;
}

export interface BlockPatch {
  string?: string;
  heading?: number;
  open?: boolean;
  viewType?: string;
  textAlign?: string;
}

export interface Graph {
  pageUidByTitle(title: string): string | null;
  pageTitle(uid: string): string | null;
  isPage(uid: string): boolean;
  block(uid: string): BlockInfo | null;
  /** Ordered children of a page or block. */
  children(uid: string): BlockInfo[];
  /** Page or block with ordered descendants; `maxDepth` 0 = only the node itself. */
  tree(uid: string, maxDepth?: number): TreeNode | null;
  /** Ancestor block uids from the page's top-level block down to the parent. */
  ancestors(uid: string): string[];
  /** Blocks whose `:block/refs` directly contain the page/block. */
  referencingBlocks(uid: string): string[];
  allPages(): PageInfo[];
  /** Titles only: much cheaper than `allPages()` on large graphs. */
  pageTitles(): string[];
  currentUserUid(): string | null;
  createBlock(parentUid: string, order: Order, block: BlockPatch & { string: string; uid?: string }): Promise<string>;
  updateBlock(uid: string, patch: BlockPatch): Promise<void>;
  moveBlock(uid: string, parentUid: string, order: Order): Promise<void>;
  deleteBlock(uid: string): Promise<void>;
  createPage(title: string, uid?: string): Promise<string>;
  /** Reorders all direct children of `parentUid` (must list every child exactly once). */
  reorderChildren(parentUid: string, uids: string[]): Promise<void>;
  /** Inserts blocks parsed from markdown; returns the top-level uids. */
  fromMarkdown(parentUid: string, order: Order, markdown: string): Promise<string[]>;
}

type Raw = Record<string, unknown>;

const num = (value: unknown, fallback = 0) => (typeof value === "number" ? value : fallback);
const str = (value: unknown) => (typeof value === "string" ? value : "");

function api() {
  const roam = window.roamAlphaAPI;
  if (!roam) throw new Error("roamAlphaAPI is not available");
  return roam;
}

const BLOCK_PATTERN =
  "[:block/uid :block/string :block/order :block/open :block/heading :children/view-type :block/text-align :create/time :edit/time {:create/user [:user/uid]} {:block/page [:block/uid :node/title]} {:block/_children [:block/uid]} {:block/children [:block/uid :block/order]} :node/title]";

function toBlock(raw: Raw | null): BlockInfo | null {
  if (!raw || typeof raw[":block/uid"] !== "string") return null;
  if (typeof raw[":node/title"] === "string") return null; // a page, not a block
  const page = raw[":block/page"] as Raw | undefined;
  const parents = (raw[":block/_children"] as Raw[] | undefined) ?? [];
  const children = ((raw[":block/children"] as Raw[] | undefined) ?? []).slice().sort((a, b) => num(a[":block/order"]) - num(b[":block/order"]));
  const viewType = raw[":children/view-type"];
  return {
    uid: str(raw[":block/uid"]),
    string: str(raw[":block/string"]),
    order: num(raw[":block/order"]),
    open: raw[":block/open"] !== false,
    heading: typeof raw[":block/heading"] === "number" && raw[":block/heading"] > 0 ? raw[":block/heading"] : null,
    viewType: typeof viewType === "string" ? viewType.replace(/^:/, "") : null,
    textAlign: typeof raw[":block/text-align"] === "string" ? raw[":block/text-align"] : null,
    parentUid: parents[0] ? str(parents[0][":block/uid"]) : null,
    pageUid: page ? str(page[":block/uid"]) : null,
    pageTitle: page && typeof page[":node/title"] === "string" ? page[":node/title"] : null,
    childUids: children.map((child) => str(child[":block/uid"])),
    createTime: num(raw[":create/time"]),
    editTime: num(raw[":edit/time"]),
    createUserUid: raw[":create/user"] ? str((raw[":create/user"] as Raw)[":user/uid"]) || null : null,
  };
}

function toTree(raw: Raw, depth: number, maxDepth: number): TreeNode {
  const children = ((raw[":block/children"] as Raw[] | undefined) ?? []).slice().sort((a, b) => num(a[":block/order"]) - num(b[":block/order"]));
  const viewType = raw[":children/view-type"];
  return {
    uid: str(raw[":block/uid"]),
    string: typeof raw[":node/title"] === "string" ? raw[":node/title"] : str(raw[":block/string"]),
    order: num(raw[":block/order"]),
    open: raw[":block/open"] !== false,
    heading: typeof raw[":block/heading"] === "number" && raw[":block/heading"] > 0 ? raw[":block/heading"] : null,
    viewType: typeof viewType === "string" ? viewType.replace(/^:/, "") : null,
    textAlign: typeof raw[":block/text-align"] === "string" ? raw[":block/text-align"] : null,
    children: depth >= maxDepth ? [] : children.map((child) => toTree(child, depth + 1, maxDepth)),
  };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function roamGraph(): Graph {
  const pull = (pattern: string, uid: string) => api().pull(pattern, [":block/uid", uid]);
  const graph: Graph = {
    pageUidByTitle(title) {
      const raw = api().pull("[:block/uid]", [":node/title", title]);
      return raw ? str(raw[":block/uid"]) || null : null;
    },
    pageTitle(uid) {
      const raw = pull("[:node/title]", uid);
      return raw && typeof raw[":node/title"] === "string" ? raw[":node/title"] : null;
    },
    isPage(uid) {
      return graph.pageTitle(uid) !== null;
    },
    block(uid) {
      return toBlock(pull(BLOCK_PATTERN, uid));
    },
    children(uid) {
      const raw = pull("[{:block/children [:block/uid :block/order]}]", uid);
      const kids = ((raw?.[":block/children"] as Raw[] | undefined) ?? []).slice().sort((a, b) => num(a[":block/order"]) - num(b[":block/order"]));
      return kids.map((kid) => graph.block(str(kid[":block/uid"]))).filter((b): b is BlockInfo => b !== null);
    },
    tree(uid, maxDepth = Infinity) {
      const raw = pull("[:block/uid :block/string :node/title :block/order :block/open :block/heading :children/view-type :block/text-align {:block/children ...}]", uid);
      return raw ? toTree(raw, 0, maxDepth) : null;
    },
    ancestors(uid) {
      const out: string[] = [];
      let current = graph.block(uid);
      while (current?.parentUid && current.parentUid !== current.pageUid) {
        out.unshift(current.parentUid);
        current = graph.block(current.parentUid);
      }
      return out;
    },
    referencingBlocks(uid) {
      const raw = pull("[{:block/_refs [:block/uid]}]", uid);
      return ((raw?.[":block/_refs"] as Raw[] | undefined) ?? []).map((r) => str(r[":block/uid"])).filter(Boolean);
    },
    allPages() {
      try {
        const rows = (api().q("[:find ?u ?t ?c ?e :where [?p :node/title ?t] [?p :block/uid ?u] [(get-else $ ?p :create/time 0) ?c] [(get-else $ ?p :edit/time 0) ?e]]") ?? []) as [string, string, number, number][];
        return rows.map(([uid, title, createTime, editTime]) => ({ uid, title, createTime, editTime }));
      } catch {
        const rows = (api().q("[:find ?u ?t :where [?p :node/title ?t] [?p :block/uid ?u]]") ?? []) as [string, string][];
        return rows.map(([uid, title]) => ({ uid, title, createTime: 0, editTime: 0 }));
      }
    },
    pageTitles() {
      return ((api().q("[:find ?t :where [_ :node/title ?t]]") ?? []) as [string][]).map(([title]) => title);
    },
    currentUserUid() {
      try {
        return api().user?.uid() ?? null;
      } catch {
        return null;
      }
    },
    async createBlock(parentUid, order, block) {
      const uid = block.uid ?? api().util.generateUID();
      await api().data.block.create({ location: { "parent-uid": parentUid, order }, block: { ...toWrite(block), uid } });
      return uid;
    },
    async updateBlock(uid, patch) {
      await api().data.block.update({ block: { uid, ...toWrite(patch) } });
    },
    async moveBlock(uid, parentUid, order) {
      await api().data.block.move({ location: { "parent-uid": parentUid, order }, block: { uid } });
    },
    async deleteBlock(uid) {
      await api().data.block.delete({ block: { uid } });
    },
    async createPage(title, uid) {
      const existing = graph.pageUidByTitle(title);
      if (existing) return existing;
      const pageUid = uid ?? api().util.generateUID();
      await api().data.page.create({ page: { title, uid: pageUid } });
      return pageUid;
    },
    async reorderChildren(parentUid, uids) {
      const reorder = api().data.block.reorderBlocks;
      if (reorder) {
        await reorder({ location: { "parent-uid": parentUid }, blocks: uids });
        return;
      }
      for (const [index, uid] of uids.entries()) await graph.moveBlock(uid, parentUid, index);
    },
    async fromMarkdown(parentUid, order, markdown) {
      const fromMarkdown = api().data.block.fromMarkdown;
      if (!fromMarkdown) throw new Error("data.block.fromMarkdown is not available in this Roam version");
      const result = await fromMarkdown({ location: { "parent-uid": parentUid, order }, "markdown-string": markdown });
      return result?.uids ?? [];
    },
  };
  return graph;
}

function toWrite(patch: BlockPatch): RoamBlockWrite {
  const out: RoamBlockWrite = {};
  if (patch.string !== undefined) out.string = patch.string;
  if (patch.heading !== undefined) out.heading = patch.heading;
  if (patch.open !== undefined) out.open = patch.open;
  if (patch.viewType !== undefined) out["children-view-type"] = patch.viewType;
  if (patch.textAlign !== undefined) out["text-align"] = patch.textAlign;
  return out;
}

/** Waits until `check` returns a value (Roam's writes become visible to pull a moment later). */
export async function waitForGraph<T>(check: () => T | null | undefined | false, timeoutMs = 3000, stepMs = 50): Promise<T | null> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const value = check();
    if (value) return value;
    if (Date.now() > end) return null;
    await sleep(stepMs);
  }
}
