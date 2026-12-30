/**
 * Builds a context pack from Roam pages and blocks: fold-aware, block references
 * resolved (and redacted like everything else), Roam syntax cleaned, attachments masked,
 * private content redacted, then trimmed to a token budget.
 */
import type { Graph, TreeNode } from "./core/graph";
import { parseRefs } from "./core/roam-syntax";
import { estimateTokens } from "./tokens";

export type Format = "markdown" | "xml" | "json";

export interface PackOptions {
  foldAware: boolean;
  foldMode: "placeholder" | "omit";
  maxDepth: number;
  resolveRefs: boolean;
  backlinks: number;
  format: Format;
  includeUids: boolean;
  keepLinks: boolean;
  redactTags: string[];
  redactNamespaces: string[];
  redactEmails: boolean;
  redactPhones: boolean;
  redactKeys: boolean;
  customRegex: string[];
  maskAttachments: boolean;
  budget: number;
  autoTrim: boolean;
  prompt: string;
}

export const DEFAULT_OPTIONS: PackOptions = {
  foldAware: true,
  foldMode: "placeholder",
  maxDepth: 12,
  resolveRefs: true,
  backlinks: 0,
  format: "markdown",
  includeUids: false,
  keepLinks: false,
  redactTags: ["private", "confidential"],
  redactNamespaces: ["private/"],
  redactEmails: false,
  redactPhones: false,
  redactKeys: true,
  customRegex: [],
  maskAttachments: true,
  budget: 32000,
  autoTrim: true,
  prompt: "",
};

export interface Source {
  uid: string;
}

export interface PackResult {
  text: string;
  tokens: number;
  blocks: number;
  redacted: number;
  folded: number;
  trimmed: string[];
  truncated: boolean;
}

interface OutNode {
  text: string;
  uid: string;
  heading: number | null;
  children: OutNode[];
}

interface OutSection {
  title: string;
  uid: string;
  kind: "page" | "block" | "backlinks";
  redacted: boolean;
  nodes: OutNode[];
}

const REF_DEPTH = 3;
const KEY_PATTERN = /\b(sk-[A-Za-z0-9_-]{16,}|sk-ant-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{35})\b/g;
const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE_PATTERN = /(?<![\w-])\+?\d[\d\s().-]{7,}\d(?![\w-])/g;
const ATTACHMENT = /https:\/\/firebasestorage\.googleapis\.com\/[^\s)}\]]+/g;
const CIPHER = /`cipher:v\d+:[^`]*`/g;

/** Decodes the valid escapes and leaves the rest: a stray `%` makes `decodeURIComponent` throw. */
const decodeUrl = (url: string) =>
  url.replace(/(?:%[0-9a-f]{2})+/gi, (escapes) => {
    try {
      return decodeURIComponent(escapes);
    } catch {
      return escapes;
    }
  });

/** Roam reads `**#private**` as a reference to the page `private**` and `#private.` as `private.` (seen in Roam). */
const tagOf = (title: string) => title.replace(/[*_~^.,:;!?'"’”]+$/, "");

/** The custom patterns that are not regular expressions; they redact nothing. */
export function invalidPatterns(sources: string[]): { source: string; index: number; error: string }[] {
  return sources.flatMap((source, index) => {
    try {
      new RegExp(source, "g");
      return [];
    } catch (error) {
      return [{ source, index, error: error instanceof Error ? error.message : String(error) }];
    }
  });
}

export function attachmentName(url: string): string {
  const path = decodeUrl(url.split("?")[0]).split("/").pop() ?? "file";
  return path.replace(/^-?[\w-]{8,}\./, "file.");
}

export class Packer {
  private emitted = new Set<string>();
  private stats = { blocks: 0, redacted: 0, folded: 0 };
  private regexes: RegExp[];
  private redactedPages = new Map<string, boolean>();
  /** Blocks whose `:block/refs` contain a redaction tag. */
  private taggedBlocks: Set<string>;

  constructor(
    private readonly graph: Graph,
    private readonly options: PackOptions,
  ) {
    const invalid = new Set(invalidPatterns(options.customRegex).map((x) => x.source));
    this.regexes = options.customRegex.filter((source) => source.trim() && !invalid.has(source)).map((source) => new RegExp(source, "g"));
    const pages = options.redactTags.length ? graph.pageTitles().filter((title) => options.redactTags.includes(tagOf(title))) : [];
    this.taggedBlocks = new Set(pages.flatMap((title) => graph.referencingBlocks(graph.pageUidByTitle(title) ?? "")));
  }

  /** True when the block itself, or one of its ancestors, carries a redaction tag. */
  isRedacted(uid: string): boolean {
    const chain = [...this.graph.ancestors(uid), uid];
    return chain.some((id) => this.hasRedactTag(id, this.graph.block(id)?.string ?? ""));
  }

  /** Roam's own references decide (`^^#private^^` and `notes,#private` are tags too); the text covers a block Roam has not indexed yet. */
  private hasRedactTag(uid: string, text: string): boolean {
    return this.taggedBlocks.has(uid) || this.mentionsRedactTag(text);
  }

  private mentionsRedactTag(text: string): boolean {
    if (!this.options.redactTags.length) return false;
    const pages = parseRefs(text.replace(CIPHER, "")).pages;
    return pages.some((p) => this.options.redactTags.includes(p));
  }

  /** Remembered per pack: a page full of block references asks for the same few pages. */
  isPageRedacted(pageUid: string): boolean {
    let redacted = this.redactedPages.get(pageUid);
    if (redacted === undefined) this.redactedPages.set(pageUid, (redacted = this.checkPage(pageUid)));
    return redacted;
  }

  private checkPage(pageUid: string): boolean {
    const title = this.graph.pageTitle(pageUid) ?? "";
    if (this.options.redactNamespaces.some((ns) => ns && title.toLowerCase().startsWith(ns.toLowerCase()))) return true;
    return this.graph.children(pageUid).some((b) => {
      const attribute = /^([^:\n`]+)::/.exec(b.string);
      if (!attribute) return false;
      // `private:: no` references the page "private" through its name, which is not a tag on this page.
      const named = this.options.redactTags.includes(attribute[1].replace(/^\*\*|\*\*$/g, "").trim());
      return (!named && this.taggedBlocks.has(b.uid)) || this.mentionsRedactTag(b.string.slice(attribute[0].length));
    });
  }

  /** Keys, emails, phone numbers and custom patterns, for any text that ends up in the pack. */
  private redactText(text: string): string {
    let s = text;
    if (this.options.redactKeys) s = s.replace(KEY_PATTERN, "[redacted key]");
    if (this.options.redactEmails) s = s.replace(EMAIL_PATTERN, "[redacted email]");
    if (this.options.redactPhones) s = s.replace(PHONE_PATTERN, "[redacted phone]");
    for (const regex of this.regexes) s = s.replace(regex, "[redacted]");
    return s;
  }

  /** Cleans Roam markup, resolves refs and applies text-level redaction. */
  clean(text: string, depth = 0, seen = new Set<string>()): string {
    let s = text.replace(CIPHER, "[encrypted]");
    if (this.options.resolveRefs && depth < REF_DEPTH) {
      s = s.replace(/\{\{\[?\[?embed\]?\]?:\s*\(\(([\w-]+)\)\)\s*\}\}/g, (_, uid: string) => `((${uid}))`);
      s = s.replace(/\(\(([\w-]{6,24})\)\)/g, (match, uid: string) => {
        if (seen.has(uid)) return "[…]";
        const block = this.graph.block(uid);
        if (!block) return match;
        if (this.isRedacted(uid) || (block.pageUid && this.isPageRedacted(block.pageUid))) {
          this.stats.redacted++;
          return "[redacted]";
        }
        return `“${this.clean(block.string, depth + 1, new Set([...seen, uid]))}”`;
      });
    }
    s = s
      .replace(/^\{\{\[\[TODO\]\]\}\}\s*|^\{\{TODO\}\}\s*/, "[ ] ")
      .replace(/^\{\{\[\[DONE\]\]\}\}\s*|^\{\{DONE\}\}\s*/, "[x] ")
      .replace(/^([^:\n`]+)::\s*/, "$1: ")
      .replace(/\^\^(.+?)\^\^/g, "$1")
      .replace(/__(.+?)__/g, "*$1*")
      .replace(/\{\{\[?\[?(?:youtube|video)\]?\]?:\s*([^}]+)\}\}/g, "[video: $1]")
      .replace(/\{\{\[?\[?table\]?\]?\}\}/g, "Table:")
      .replace(/\{\{\[?\[?query\]?\]?:[^}]*\}\}/g, "[query]")
      .replace(/\{\{[^{}]*\}\}/g, "");
    if (this.options.maskAttachments) {
      s = s.replace(/!\[([^\]]*)\]\((https:\/\/firebasestorage[^)]+)\)/g, (_, alt: string, url: string) => `[attachment: ${alt || attachmentName(url)}]`);
      s = s.replace(ATTACHMENT, (url) => `[attachment: ${attachmentName(url)}]`);
    }
    if (!this.options.keepLinks) s = s.replace(/#?\[\[([^[\]]+)\]\]/g, "$1");
    return this.redactText(s).trim();
  }

  private countDescendants(node: TreeNode): number {
    return node.children.reduce((n, child) => n + 1 + this.countDescendants(child), 0);
  }

  private walk(node: TreeNode, depth: number, maxDepth: number): OutNode | null {
    if (this.emitted.has(node.uid)) return null;
    this.emitted.add(node.uid);
    this.stats.blocks++;
    if (this.hasRedactTag(node.uid, node.string)) {
      this.stats.redacted++;
      return { text: "[redacted]", uid: node.uid, heading: null, children: [] };
    }
    const out: OutNode = { text: this.clean(node.string), uid: node.uid, heading: node.heading, children: [] };
    if (!node.children.length) return out;
    const hidden = this.countDescendants(node);
    if ((this.options.foldAware && !node.open && depth > 0) || depth >= maxDepth) {
      this.stats.folded += hidden;
      if (this.options.foldMode === "placeholder") out.children.push({ text: `(${hidden} ${node.open ? "more" : "folded"} block${hidden === 1 ? "" : "s"})`, uid: "", heading: null, children: [] });
      return out;
    }
    for (const child of node.children) {
      const result = this.walk(child, depth + 1, maxDepth);
      if (result) out.children.push(result);
    }
    return out;
  }

  private section(uid: string, maxDepth: number, backlinks: number): OutSection[] {
    const sections: OutSection[] = [];
    if (this.graph.isPage(uid)) {
      const title = this.redactText(this.graph.pageTitle(uid) ?? "");
      if (this.isPageRedacted(uid)) {
        this.stats.redacted++;
        return [{ title, uid, kind: "page", redacted: true, nodes: [] }];
      }
      const tree = this.graph.tree(uid);
      const nodes = (tree?.children ?? []).map((child) => this.walk(child, 1, maxDepth)).filter((n): n is OutNode => n !== null);
      sections.push({ title, uid, kind: "page", redacted: false, nodes });
      if (backlinks > 0) {
        const refs = this.graph
          .referencingBlocks(uid)
          .map((id) => this.graph.block(id))
          .filter((b): b is NonNullable<typeof b> => b !== null && !this.emitted.has(b.uid))
          .sort((a, b) => b.editTime - a.editTime)
          .slice(0, backlinks);
        const refNodes: OutNode[] = [];
        for (const ref of refs) {
          if (ref.pageUid && this.isPageRedacted(ref.pageUid)) continue;
          // No breadcrumbs here: a private parent block's text is in them.
          if (this.isRedacted(ref.uid)) {
            this.stats.redacted++;
            refNodes.push({ text: "[redacted]", uid: ref.uid, heading: null, children: [] });
            continue;
          }
          const tree = this.graph.tree(ref.uid, 1);
          const node = tree ? this.walk(tree, 1, 2) : null;
          if (!node) continue;
          const crumbs = [this.redactText(ref.pageTitle ?? ""), ...this.graph.ancestors(ref.uid).map((a) => this.clean(this.graph.block(a)?.string ?? "").slice(0, 40))].filter(Boolean).join(" › ");
          refNodes.push({ text: `${crumbs}: ${node.text}`, uid: node.uid, heading: null, children: node.children });
        }
        if (refNodes.length) sections.push({ title: `Linked references to ${title}`, uid, kind: "backlinks", redacted: false, nodes: refNodes });
      }
      return sections;
    }
    const block = this.graph.block(uid);
    if (!block) return sections;
    const title = this.redactText(block.pageTitle ?? "");
    if (block.pageUid && this.isPageRedacted(block.pageUid)) {
      this.stats.redacted++;
      return [{ title, uid, kind: "block", redacted: true, nodes: [] }];
    }
    if (this.isRedacted(uid)) {
      this.stats.redacted++;
      this.emitted.add(uid);
      return [{ title, uid, kind: "block", redacted: false, nodes: [{ text: "[redacted]", uid, heading: null, children: [] }] }];
    }
    const tree = this.graph.tree(uid);
    const node = tree ? this.walk({ ...tree, open: true }, 0, maxDepth) : null;
    if (node) sections.push({ title, uid, kind: "block", redacted: false, nodes: [node] });
    return sections;
  }

  build(sources: Source[], maxDepth = this.options.maxDepth, backlinks = this.options.backlinks): { sections: OutSection[]; stats: { blocks: number; redacted: number; folded: number } } {
    this.emitted = new Set();
    this.stats = { blocks: 0, redacted: 0, folded: 0 };
    const unique = [...new Map(sources.map((s) => [s.uid, s])).values()];
    const sections = unique.flatMap((source) => this.section(source.uid, maxDepth, backlinks));
    return { sections, stats: { ...this.stats } };
  }
}

const xmlEscape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function bullets(nodes: OutNode[], includeUids: boolean, indent = 0): string[] {
  const lines: string[] = [];
  for (const node of nodes) {
    const prefix = node.heading ? `${"#".repeat(Math.min(node.heading + 2, 6))} ` : "";
    const textLines = node.text.split("\n");
    const uid = includeUids && node.uid ? ` (uid:${node.uid})` : "";
    lines.push(`${"  ".repeat(indent)}- ${prefix}${textLines[0]}${uid}`);
    for (const extra of textLines.slice(1)) lines.push(`${"  ".repeat(indent + 1)}${extra}`);
    lines.push(...bullets(node.children, includeUids, indent + 1));
  }
  return lines;
}

function jsonNodes(nodes: OutNode[], includeUids: boolean): unknown[] {
  return nodes.map((n) => ({ text: n.text, ...(includeUids && n.uid ? { uid: n.uid } : {}), ...(n.children.length ? { children: jsonNodes(n.children, includeUids) } : {}) }));
}

export function render(sections: OutSection[], options: PackOptions): string {
  if (options.format === "json") {
    return JSON.stringify(
      {
        sources: sections.map((s) => ({
          kind: s.kind,
          title: s.title,
          ...(options.includeUids ? { uid: s.uid } : {}),
          ...(s.redacted ? { redacted: true } : { blocks: jsonNodes(s.nodes, options.includeUids) }),
        })),
      },
      null,
      2,
    );
  }
  const parts: string[] = [];
  for (const s of sections) {
    const heading = s.kind === "block" ? `Block from ${s.title}` : s.title;
    const body = s.redacted ? ["[redacted page]"] : bullets(s.nodes, options.includeUids);
    if (options.format === "xml") {
      const tag = s.kind === "backlinks" ? "linked_references" : s.kind;
      parts.push(`<${tag} title="${xmlEscape(s.title)}"${options.includeUids ? ` uid="${xmlEscape(s.uid)}"` : ""}>\n${xmlEscape(body.join("\n"))}\n</${tag}>`);
    } else parts.push(`# ${heading}\n\n${body.join("\n")}`);
  }
  return options.format === "xml" ? `<roam_context>\n${parts.join("\n")}\n</roam_context>` : parts.join("\n\n");
}

/** Builds, renders and — when over budget and allowed — trims (fewer linked refs, then less depth). */
export function pack(graph: Graph, sources: Source[], options: PackOptions, maxChars = Infinity): PackResult {
  const packer = new Packer(graph, options);
  let backlinks = options.backlinks;
  let depth = options.maxDepth;
  const trimmed: string[] = [];
  const attempt = () => {
    const { sections, stats } = packer.build(sources, depth, backlinks);
    const result = render(sections, options);
    let text = result;
    if (options.prompt.trim()) text = options.prompt.includes("{{context}}") ? options.prompt.replace("{{context}}", () => result) : `${options.prompt.trim()}\n\n${text}`;
    return { text, stats };
  };
  let result = attempt();
  while (options.autoTrim && estimateTokens(result.text) > options.budget) {
    if (backlinks > 0) {
      const next = Math.floor(backlinks / 2);
      trimmed.push(`linked references ${backlinks} → ${next}`);
      backlinks = next;
    } else if (depth > 1) {
      const next = Math.max(1, Math.min(depth, 12) - 1);
      if (!trimmed.some((t) => t.startsWith("depth"))) trimmed.push(`depth ${depth} → ${next}`);
      else trimmed[trimmed.length - 1] = trimmed[trimmed.length - 1].replace(/→ \d+$/, `→ ${next}`);
      depth = next;
    } else break;
    result = attempt();
  }
  let text = result.text;
  if (trimmed.length && options.format !== "json") text += `\n\n(Trimmed to fit ~${options.budget} tokens: ${trimmed.join("; ")}.)`;
  let truncated = false;
  if (text.length > maxChars) {
    text = `${text.slice(0, maxChars)}\n…(truncated at ${maxChars} characters)`;
    truncated = true;
  }
  return { text, tokens: estimateTokens(text), ...result.stats, trimmed, truncated };
}
