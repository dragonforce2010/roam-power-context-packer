/**
 * Small, dependency-free helpers for Roam's block markup.
 *
 * Synced from roam-plugin-lab/shared — edit there, then run `npm run sync-core`.
 */

/** Characters that end a bare `#tag` (Roam stops a hashtag at whitespace and these). */
const TAG_STOP = /[\s,.;:!?()[\]{}"'`^*~=<>|\\]/;

export interface ParsedRefs {
  pages: string[];
  blocks: string[];
}

/** Ranges of inline code and code blocks; Roam creates no references inside them. */
export function codeRanges(text: string): [number, number][] {
  const ranges: [number, number][] = [];
  const fence = /```[\s\S]*?```/g;
  let match: RegExpExecArray | null;
  while ((match = fence.exec(text))) ranges.push([match.index, match.index + match[0].length]);
  const inline = /`[^`\n]*`/g;
  while ((match = inline.exec(text))) {
    const start = match.index;
    if (!ranges.some(([a, b]) => start >= a && start < b)) ranges.push([start, start + match[0].length]);
  }
  return ranges;
}

const inRanges = (index: number, ranges: [number, number][]) => ranges.some(([a, b]) => index >= a && index < b);

/** Reads the `[[...]]` starting at `open` (index of the first `[`), honouring nesting. */
function readBracketed(text: string, open: number): { title: string; end: number } | null {
  let depth = 0;
  for (let i = open; i < text.length - 1; i++) {
    if (text[i] === "[" && text[i + 1] === "[") {
      depth++;
      i++;
    } else if (text[i] === "]" && text[i + 1] === "]") {
      depth--;
      i++;
      if (depth === 0) return { title: text.slice(open + 2, i - 1), end: i + 1 };
    }
  }
  return null;
}

/** Page and block references in a block string, in order of appearance, without duplicates. */
export function parseRefs(text: string): ParsedRefs {
  const pages: string[] = [];
  const blocks: string[] = [];
  const code = codeRanges(text);
  const addPage = (title: string) => {
    const clean = title.trim();
    if (clean && !pages.includes(clean)) pages.push(clean);
  };
  let i = 0;
  while (i < text.length) {
    if (inRanges(i, code)) {
      i++;
      continue;
    }
    if (text.startsWith("#[[", i)) {
      const read = readBracketed(text, i + 1);
      if (read) {
        addPage(read.title);
        i = read.end;
        continue;
      }
    }
    if (text.startsWith("[[", i)) {
      const read = readBracketed(text, i);
      if (read) {
        addPage(read.title);
        // nested refs inside the title also count as refs in Roam
        for (const inner of parseRefs(read.title).pages) addPage(inner);
        i = read.end;
        continue;
      }
    }
    if (text[i] === "#" && (i === 0 || /[\s([{]/.test(text[i - 1])) && i + 1 < text.length && !TAG_STOP.test(text[i + 1]) && text[i + 1] !== "#") {
      let j = i + 1;
      while (j < text.length && !TAG_STOP.test(text[j])) j++;
      addPage(text.slice(i + 1, j));
      i = j;
      continue;
    }
    if (text.startsWith("((", i)) {
      const close = text.indexOf("))", i + 2);
      if (close > i) {
        const uid = text.slice(i + 2, close);
        if (/^[\w-]{6,24}$/.test(uid) && !blocks.includes(uid)) blocks.push(uid);
        i = close + 2;
        continue;
      }
    }
    i++;
  }
  const attribute = /^([^:\n`]+?)::/.exec(text);
  if (attribute && !inRanges(0, code)) addPage(attribute[1].replace(/^\*\*|\*\*$/g, ""));
  return { pages, blocks };
}

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Joins the text before and after a removed reference: one space where there were two, no space at
 * a line edge or before punctuation, no empty `()`. Only characters next to the reference change.
 */
function closeGap(before: string, after: string): [string, string] {
  let left = before.replace(/[ \t]+$/, "");
  let right = after.replace(/^[ \t]+/, "");
  let spaceLeft = left.length < before.length;
  let spaceRight = right.length < after.length;
  if (left.endsWith("(") && right.startsWith(")")) {
    const outerLeft = left.slice(0, -1);
    const outerRight = right.slice(1);
    left = outerLeft.replace(/[ \t]+$/, "");
    right = outerRight.replace(/^[ \t]+/, "");
    spaceLeft = left.length < outerLeft.length;
    spaceRight = right.length < outerRight.length;
  }
  if (!left.trim()) return ["", right.replace(/^\s+/, "")];
  if (!right.trim()) return [left.trimEnd(), ""];
  if (right.startsWith("\n")) return [left, right];
  if (left.endsWith("\n")) return [left + (/[ \t]*$/.exec(before)?.[0] ?? ""), right]; // keep the line's indentation
  if (/[([{]$/.test(left) || /^[)\]},.;:!?]/.test(right)) return [left, right];
  return [spaceLeft || spaceRight ? `${left} ` : left, right];
}

/** Ranges of `{{[[query]]: ...}}` components; an unclosed one runs to the end of the text. */
function queryRanges(text: string): [number, number][] {
  const ranges: [number, number][] = [];
  const open = /\{\{\s*(?:\[\[query\]\]|query)\s*:/gi;
  let match: RegExpExecArray | null;
  while ((match = open.exec(text))) {
    let depth = 0;
    let end = match.index;
    do {
      if (text[end] === "{") depth++;
      else if (text[end] === "}") depth--;
      end++;
    } while (depth > 0 && end < text.length);
    ranges.push([match.index, end]);
    open.lastIndex = end;
  }
  return ranges;
}

/** Ranges of outermost `[[links]]` to other pages than `title`; a reference inside one is part of that page's name. */
function otherLinkRanges(text: string, title: string): [number, number][] {
  const ranges: [number, number][] = [];
  for (let i = text.indexOf("[["); i >= 0; i = text.indexOf("[[", i)) {
    const read = readBracketed(text, i);
    if (read && read.title !== title) ranges.push([i, read.end]);
    i = read ? read.end : i + 1;
  }
  return ranges;
}

/**
 * Removes every reference to `title` (`#title`, `#[[title]]`, `[[title]]`) outside code, queries
 * and links to other pages, and closes the gap each one leaves. All other text is untouched.
 */
export function removePageRef(text: string, title: string): string {
  const skip = [...codeRanges(text), ...queryRanges(text), ...otherLinkRanges(text, title)];
  const t = escapeRegExp(title);
  const pattern = new RegExp(`#\\[\\[${t}\\]\\]|\\[\\[${t}\\]\\]|#${t}(?![^\\s,.;:!?()\\[\\]{}"'\`^*~=<>|\\\\])`, "g");
  let result = "";
  let last = 0;
  let match: RegExpExecArray | null;
  const gaps: [number, number][] = [];
  while ((match = pattern.exec(text))) {
    if (inRanges(match.index, skip)) continue;
    if (match[0].startsWith("#") && !match[0].startsWith("#[[") && match.index > 0 && !/[\s([{]/.test(text[match.index - 1])) continue;
    gaps.push([match.index, match.index + match[0].length]);
  }
  for (const [start, end] of gaps) {
    const [left, right] = closeGap(result + text.slice(last, start), text.slice(end));
    result = left;
    last = text.length - right.length;
  }
  result += text.slice(last);
  return result.trim() ? result : "";
}

export const TODO_MARKER = "{{[[TODO]]}}";
export const DONE_MARKER = "{{[[DONE]]}}";

export type TaskState = "todo" | "done" | null;

export function taskState(text: string): TaskState {
  const s = text.trimStart();
  if (/^\{\{\[\[TODO\]\]\}\}|^\{\{TODO\}\}|^#TODO\b|^\[\[TODO\]\]/.test(s)) return "todo";
  if (/^\{\{\[\[DONE\]\]\}\}|^\{\{DONE\}\}|^#DONE\b|^\[\[DONE\]\]/.test(s)) return "done";
  return null;
}

/** Returns the text as a TODO; an existing TODO is returned unchanged; DONE becomes TODO. */
export function asTodo(text: string): string {
  const s = text.trimStart();
  const state = taskState(s);
  if (state === "todo") return text;
  const body = state === "done" ? s.replace(/^\{\{\[\[DONE\]\]\}\}|^\{\{DONE\}\}|^#DONE\b|^\[\[DONE\]\]/, "").trimStart() : s;
  return `${TODO_MARKER} ${body}`.trimEnd();
}

/** Text without leading task markers and inline formatting, for sorting and display. */
export function visibleText(text: string): string {
  return text
    .replace(/^\s*(\{\{\[\[(TODO|DONE)\]\]\}\}|\{\{(TODO|DONE)\}\})\s*/, "")
    .replace(/#\[\[([^\]]+)\]\]/g, "$1")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/(^|\s)#([^\s#]+)/g, "$1$2")
    .replace(/\*\*|__|\^\^|~~/g, "")
    .trim();
}
