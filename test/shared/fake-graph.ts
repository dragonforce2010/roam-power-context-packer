/**
 * In-memory graph with the same contract as `roamGraph()`: pages, ordered blocks,
 * references parsed from block text, create/edit times and users.
 * Synced from roam-plugin-lab/shared — edit there, then run `npm run sync-core`.
 */
import type { BlockInfo, BlockPatch, Graph, Order, PageInfo, TreeNode } from "../../src/core/graph";
import { parseRefs } from "../../src/core/roam-syntax";

interface Node {
  uid: string;
  title?: string;
  string: string;
  parentUid: string | null;
  children: string[];
  open: boolean;
  heading: number | null;
  viewType: string | null;
  textAlign: string | null;
  createTime: number;
  editTime: number;
  createUser: string | null;
}

/** `["text", ["child", ["grandchild"]], "sibling"]` — a string is a block, a following array its children. */
export type Spec = (string | Spec)[];

export class FakeGraph implements Graph {
  readonly nodes = new Map<string, Node>();
  private seq = 0;
  now = Date.UTC(2026, 11, 1, 9, 0, 0);
  user: string | null = "user-me";
  /** Every write, in order, for assertions. */
  readonly writes: string[] = [];

  uid(): string {
    return `u${(++this.seq).toString().padStart(8, "0")}`;
  }

  /** Adds a page (or returns the existing one) and appends blocks from `spec`. */
  page(title: string, spec: Spec = [], uid?: string): string {
    let pageUid = this.pageUidByTitle(title);
    if (!pageUid) {
      pageUid = uid ?? this.uid();
      this.nodes.set(pageUid, { uid: pageUid, title, string: title, parentUid: null, children: [], open: true, heading: null, viewType: null, textAlign: null, createTime: this.now, editTime: this.now, createUser: this.user });
    }
    this.addSpec(pageUid, spec);
    return pageUid;
  }

  addSpec(parentUid: string, spec: Spec): string[] {
    const created: string[] = [];
    let last: string | null = null;
    for (const item of spec) {
      if (typeof item === "string") {
        last = this.add(parentUid, item);
        created.push(last);
      } else if (last) this.addSpec(last, item);
    }
    return created;
  }

  /** Adds one block synchronously (test setup). */
  add(parentUid: string, text: string, extra: Partial<Node> = {}): string {
    const uid = extra.uid ?? this.uid();
    const parent = this.nodes.get(parentUid);
    if (!parent) throw new Error(`no parent ${parentUid}`);
    this.nodes.set(uid, { uid, string: text, parentUid, children: [], open: true, heading: null, viewType: null, textAlign: null, createTime: this.now, editTime: this.now, createUser: this.user, ...extra });
    parent.children.push(uid);
    this.ensurePagesFor(text);
    return uid;
  }

  set(uid: string, patch: Partial<Node>): void {
    Object.assign(this.nodes.get(uid)!, patch);
  }

  pageOf(uid: string): Node | null {
    let node = this.nodes.get(uid);
    while (node && node.parentUid) node = this.nodes.get(node.parentUid);
    return node && node.title !== undefined ? node : null;
  }

  textOf(uid: string): string | undefined {
    return this.nodes.get(uid)?.string;
  }

  childTexts(uid: string): string[] {
    return (this.nodes.get(uid)?.children ?? []).map((c) => this.nodes.get(c)!.string);
  }

  pageUidByTitle(title: string): string | null {
    for (const node of this.nodes.values()) if (node.title === title) return node.uid;
    return null;
  }

  pageTitle(uid: string): string | null {
    return this.nodes.get(uid)?.title ?? null;
  }

  isPage(uid: string): boolean {
    return this.nodes.get(uid)?.title !== undefined;
  }

  block(uid: string): BlockInfo | null {
    const node = this.nodes.get(uid);
    if (!node || node.title !== undefined) return null;
    const page = this.pageOf(uid);
    const parent = node.parentUid ? this.nodes.get(node.parentUid) : null;
    return {
      uid,
      string: node.string,
      order: parent ? parent.children.indexOf(uid) : 0,
      open: node.open,
      heading: node.heading,
      viewType: node.viewType,
      textAlign: node.textAlign,
      parentUid: node.parentUid,
      pageUid: page?.uid ?? null,
      pageTitle: page?.title ?? null,
      childUids: [...node.children],
      createTime: node.createTime,
      editTime: node.editTime,
      createUserUid: node.createUser,
    };
  }

  children(uid: string): BlockInfo[] {
    return (this.nodes.get(uid)?.children ?? []).map((c) => this.block(c)!).filter(Boolean);
  }

  tree(uid: string, maxDepth = Infinity, depth = 0): TreeNode | null {
    const node = this.nodes.get(uid);
    if (!node) return null;
    const parent = node.parentUid ? this.nodes.get(node.parentUid) : null;
    return {
      uid,
      string: node.title ?? node.string,
      order: parent ? parent.children.indexOf(uid) : 0,
      open: node.open,
      heading: node.heading,
      viewType: node.viewType,
      textAlign: node.textAlign,
      children: depth >= maxDepth ? [] : node.children.map((c) => this.tree(c, maxDepth, depth + 1)!),
    };
  }

  ancestors(uid: string): string[] {
    const out: string[] = [];
    let node = this.nodes.get(uid);
    while (node?.parentUid) {
      const parent = this.nodes.get(node.parentUid);
      if (!parent || parent.title !== undefined) break;
      out.unshift(parent.uid);
      node = parent;
    }
    return out;
  }

  referencingBlocks(uid: string): string[] {
    const target = this.nodes.get(uid);
    if (!target) return [];
    const out: string[] = [];
    for (const node of this.nodes.values()) {
      if (node.title !== undefined) continue;
      const refs = parseRefs(node.string);
      if (target.title !== undefined ? refs.pages.includes(target.title) : refs.blocks.includes(uid)) out.push(node.uid);
    }
    return out;
  }

  allPages(): PageInfo[] {
    return [...this.nodes.values()].filter((n) => n.title !== undefined).map((n) => ({ uid: n.uid, title: n.title!, createTime: n.createTime, editTime: n.editTime }));
  }

  pageTitles(): string[] {
    return this.allPages().map((page) => page.title);
  }

  allBlocks(): BlockInfo[] {
    return [...this.nodes.values()].filter((n) => n.title === undefined).map((n) => this.block(n.uid)!);
  }

  currentUserUid(): string | null {
    return this.user;
  }

  private insert(parentUid: string, order: Order, uid: string): void {
    const parent = this.nodes.get(parentUid);
    if (!parent) throw new Error(`no parent ${parentUid}`);
    const index = order === "first" ? 0 : order === "last" ? parent.children.length : Math.min(order, parent.children.length);
    parent.children.splice(index, 0, uid);
  }

  private detach(uid: string): void {
    const node = this.nodes.get(uid)!;
    const parent = node.parentUid ? this.nodes.get(node.parentUid) : null;
    if (parent) parent.children = parent.children.filter((c) => c !== uid);
  }

  private ensurePagesFor(text: string): void {
    for (const title of parseRefs(text).pages) if (!this.pageUidByTitle(title)) this.page(title);
  }

  async createBlock(parentUid: string, order: Order, block: BlockPatch & { string: string; uid?: string }): Promise<string> {
    const uid = block.uid ?? this.uid();
    if (this.nodes.has(uid)) throw new Error(`uid ${uid} exists`);
    this.nodes.set(uid, { uid, string: block.string, parentUid, children: [], open: block.open ?? true, heading: block.heading ?? null, viewType: block.viewType ?? null, textAlign: block.textAlign ?? null, createTime: this.now, editTime: this.now, createUser: this.user });
    this.insert(parentUid, order, uid);
    this.ensurePagesFor(block.string);
    this.writes.push(`create ${uid}`);
    return uid;
  }

  async updateBlock(uid: string, patch: BlockPatch): Promise<void> {
    const node = this.nodes.get(uid);
    if (!node) throw new Error(`no block ${uid}`);
    if (patch.string !== undefined) node.string = patch.string;
    if (patch.heading !== undefined) node.heading = patch.heading || null;
    if (patch.open !== undefined) node.open = patch.open;
    if (patch.viewType !== undefined) node.viewType = patch.viewType;
    if (patch.textAlign !== undefined) node.textAlign = patch.textAlign;
    node.editTime = this.now;
    if (patch.string !== undefined) this.ensurePagesFor(patch.string);
    this.writes.push(`update ${uid}`);
  }

  async moveBlock(uid: string, parentUid: string, order: Order): Promise<void> {
    if (!this.nodes.has(uid)) throw new Error(`no block ${uid}`);
    this.detach(uid);
    this.nodes.get(uid)!.parentUid = parentUid;
    this.insert(parentUid, order, uid);
    this.writes.push(`move ${uid}`);
  }

  async deleteBlock(uid: string): Promise<void> {
    const node = this.nodes.get(uid);
    if (!node) throw new Error(`no block ${uid}`);
    this.detach(uid);
    const drop = (id: string) => {
      for (const child of this.nodes.get(id)?.children ?? []) drop(child);
      this.nodes.delete(id);
    };
    drop(uid);
    this.writes.push(`delete ${uid}`);
  }

  async createPage(title: string, uid?: string): Promise<string> {
    const existing = this.pageUidByTitle(title);
    if (existing) return existing;
    const pageUid = this.page(title, [], uid);
    this.writes.push(`page ${title}`);
    return pageUid;
  }

  async reorderChildren(parentUid: string, uids: string[]): Promise<void> {
    const parent = this.nodes.get(parentUid);
    if (!parent) throw new Error(`no parent ${parentUid}`);
    const same = uids.length === parent.children.length && uids.every((u) => parent.children.includes(u));
    if (!same) throw new Error("reorderBlocks: blocks must list every current child exactly once");
    parent.children = [...uids];
    this.writes.push(`reorder ${parentUid}`);
  }

  /** Minimal markdown parser: `- ` bullets with 2-space nesting, `#` headings, plain lines. */
  async fromMarkdown(parentUid: string, order: Order, markdown: string): Promise<string[]> {
    const lines = markdown.split("\n").filter((l) => l.trim());
    const top: string[] = [];
    const stack: { indent: number; uid: string }[] = [];
    let position = order === "first" ? 0 : order === "last" ? (this.nodes.get(parentUid)?.children.length ?? 0) : order;
    for (const line of lines) {
      const indent = line.length - line.trimStart().length;
      let text = line.trim().replace(/^[-*] /, "");
      let heading: number | undefined;
      const h = /^(#{1,3}) (.*)$/.exec(text);
      if (h) {
        heading = h[1].length;
        text = h[2];
      }
      while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
      const parent = stack.length ? stack[stack.length - 1].uid : parentUid;
      const uid = await this.createBlock(parent, stack.length ? "last" : position++, { string: text, heading });
      if (!stack.length) top.push(uid);
      stack.push({ indent, uid });
    }
    return top;
  }
}
