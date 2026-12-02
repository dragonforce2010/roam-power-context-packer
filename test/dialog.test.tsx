import React from "react";
import ReactDOM from "react-dom";
import { act } from "react-dom/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { SettingsStore } from "../src/core/settings-store";
import { SCHEMA } from "../src/settings";
import { STRINGS } from "../src/strings";
import { PackerDialog, type DialogController } from "../src/ui/PackerDialog";
import { FakeGraph } from "./shared/fake-graph";
import { fakeRoam, flush, resetDom } from "./shared/fake-roam";

afterEach(() => resetDom());

describe("packer dialog", () => {
  it("previews the pack with token stats, applies option changes and copies", async () => {
    const g = new FakeGraph();
    const p = g.page("Plan", ["Goal: launch", "Budget #private", ["numbers"]]);
    const store = new SettingsStore(fakeRoam().api, SCHEMA, "t");
    const copies: string[] = [];
    let controller: DialogController | null = null;
    const root = document.body.appendChild(document.createElement("div"));
    await act(async () => {
      ReactDOM.render(<PackerDialog graph={g} store={store} t={() => STRINGS.en} copy={(text) => copies.push(text)} register={(c) => (controller = c)} />, root);
    });
    await act(async () => {
      controller!.open([{ uid: p }]);
      await flush();
    });
    const preview = () => root.querySelector(".acp-preview")!.textContent;
    expect(preview()).toBe("# Plan\n\n- Goal: launch\n- [redacted]");
    expect(root.querySelector(".acp-stats")!.textContent).toContain("1 redacted");
    await act(async () => {
      store.set("format", "xml");
      await flush();
    });
    expect(preview()).toContain('<page title="Plan">');
    const copyButton = [...root.querySelectorAll("button")].find((b) => b.textContent === "Copy")!;
    await act(async () => copyButton.click());
    expect(copies.at(-1)).toContain('<page title="Plan">');
    ReactDOM.unmountComponentAtNode(root);
  });
});
