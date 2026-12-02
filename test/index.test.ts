import { afterEach, beforeEach, describe, expect, it } from "vitest";
import extension, { topLevelSelection } from "../src/index";
import { fakeRoam, flush, resetDom, roamShell } from "./shared/fake-roam";

beforeEach(() => {
  resetDom();
  roamShell();
});
afterEach(() => extension.onunload());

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
});
