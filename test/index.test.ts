import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import extension, { topLevelSelection } from "../src/index";
import { fakeRoam, flush, resetDom, roamShell } from "./shared/fake-roam";

beforeEach(() => {
  resetDom();
  roamShell();
});
afterEach(() => {
  extension.onunload();
  vi.unstubAllGlobals();
});

describe("lifecycle", () => {
  it("registers commands, menus and AI tools once even when loaded twice", async () => {
    const roam = fakeRoam();
    extension.onload(roam.args);
    extension.onload(roam.args);
    await flush();
    expect(document.querySelectorAll("[data-acp-root]")).toHaveLength(1);
    expect([...roam.commands.keys()]).toEqual(["AI Context Packer: Open packer", "AI Context Packer: Copy current page as AI context", "AI Context Packer: Copy selected blocks as AI context"]);
    expect(roam.menus.blockContextMenu.size).toBe(2);
    expect(roam.menus.msContextMenu.size).toBe(1);
    expect(roam.menus.pageContextMenu.size).toBe(1);
    expect([...roam.tools.keys()]).toEqual(["get_visible_outline", "pack_context"]);
    expect(roam.stored.size).toBe(0);
  });

  it("leaves nothing behind on unload", async () => {
    const roam = fakeRoam();
    extension.onload(roam.args);
    await flush();
    extension.onunload();
    expect(document.querySelectorAll("[data-acp-root], style[data-acp-style], .acp-toast")).toHaveLength(0);
    expect(roam.commands.size + roam.menus.blockContextMenu.size + roam.menus.msContextMenu.size + roam.menus.pageContextMenu.size + roam.tools.size).toBe(0);
    expect((window as unknown as Record<string, unknown>).roamContextPacker).toBeUndefined();
  });

  it("AI tools refuse calls without a target and never accept an unredacted option", async () => {
    const roam = fakeRoam();
    extension.onload(roam.args);
    const tool = roam.tools.get("get_visible_outline")!;
    expect(() => tool.handler({})).toThrow("Pass the uid");
    const schema = JSON.stringify(tool.inputSchema);
    expect(schema).not.toMatch(/redact/i);
  });
});

describe("selection", () => {
  it("keeps only top-level selected blocks", () => {
    const parents: Record<string, string[]> = { a: [], b: ["a"], c: [], d: ["c", "x"] };
    expect(topLevelSelection(["a", "b", "c", "d"], (uid) => parents[uid])).toEqual(["a", "c"]);
  });

  /** Loads the extension on a graph of top-level blocks and records what it copies. */
  const loadWithClipboard = async (selected: string[]) => {
    const roam = fakeRoam();
    const api = (window as unknown as { roamAlphaAPI: { pull: unknown } }).roamAlphaAPI;
    api.pull = (_: string, [, uid]: [string, string]) => ({ ":block/uid": uid, ":block/string": `text of ${uid}` });
    roam.selected = selected;
    const copied: string[] = [];
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: async (text: string) => void copied.push(text) } });
    extension.onload(roam.args);
    await flush();
    const entry = roam.menus.msContextMenu.get("AI Context Packer: Copy selection as AI context") as unknown as { callback: (c?: unknown) => void };
    return { roam, copied, entry };
  };

  it("'Copy selection as AI context' uses the blocks Roam passes, because the selection is already cleared (Depot #1577)", async () => {
    // Seen in Roam: clicking a multi-select menu entry clears the selection before the callback runs,
    // so the real menu entry copied nothing.
    const { copied, entry } = await loadWithClipboard([]);
    entry.callback({ blocks: [{ "block-uid": "aaaaaaaaa" }, { "block-uid": "bbbbbbbbb" }] });
    await flush();
    expect(copied).toHaveLength(1);
    expect(copied[0]).toContain("text of aaaaaaaaa");
    expect(copied[0]).toContain("text of bbbbbbbbb");
  });

  it("still reads the live selection when Roam passes no blocks", async () => {
    const { roam, copied, entry } = await loadWithClipboard(["aaaaaaaaa"]);
    entry.callback();
    roam.commands.get("AI Context Packer: Copy selected blocks as AI context")!();
    await flush();
    expect(copied).toHaveLength(2);
    for (const text of copied) expect(text).toContain("text of aaaaaaaaa");
  });

  it("copies nothing and says so when nothing is selected", async () => {
    const { copied, entry } = await loadWithClipboard([]);
    entry.callback({ blocks: [] });
    await flush();
    expect(copied).toHaveLength(0);
    expect(document.querySelector(".acp-toast")!.textContent).toContain("select blocks first");
  });
});
