import React from "react";
import ReactDOM from "react-dom";
import { act } from "react-dom/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SettingsStore } from "../src/core/settings-store";
import { SCHEMA } from "../src/settings";
import { STRINGS } from "../src/strings";
import { PackerDialog, type DialogController } from "../src/ui/PackerDialog";
import { SettingsTab } from "../src/ui/SettingsTab";
import { FakeGraph } from "./shared/fake-graph";
import { fakeRoam, flush, resetDom } from "./shared/fake-roam";

// Roam Depot PR #1577: custom patterns were only saved with Cmd/Ctrl+Enter, and invalid ones were ignored silently.
describe("custom patterns in the settings tab (#1577)", () => {
  let root: HTMLElement;
  let store: SettingsStore<typeof SCHEMA>;
  const area = () => root.querySelectorAll("textarea")[0];
  const warning = () => root.querySelector(".acp-settings-error")?.textContent ?? null;
  const type = (value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area(), value);
      area().dispatchEvent(new Event("input", { bubbles: true }));
      await flush();
    });

  beforeEach(async () => {
    store = new SettingsStore(fakeRoam().api, SCHEMA, "t");
    root = document.body.appendChild(document.createElement("div"));
    await act(async () => void ReactDOM.render(<SettingsTab store={store} t={() => STRINGS.en} />, root));
  });
  afterEach(() => {
    ReactDOM.unmountComponentAtNode(root);
    resetDom();
  });

  it("saves when the field loses focus", async () => {
    await type("ORD-\\d+");
    await act(async () => void area().dispatchEvent(new FocusEvent("focusout", { bubbles: true })));
    expect(store.get("customRegex")).toBe("ORD-\\d+");
  });

  it("saves when the settings dialog closes while typing", async () => {
    await type("ORD-\\d+");
    await act(async () => void ReactDOM.unmountComponentAtNode(root));
    expect(store.get("customRegex")).toBe("ORD-\\d+");
  });

  it("warns about an invalid line while typing and clears the warning when fixed", async () => {
    expect(warning()).toBeNull();
    await type("ORD-\\d+\n(oops");
    expect(warning()).toContain("Line 2");
    expect(warning()).toContain("(oops");
    await type("ORD-\\d+\n(oops)");
    expect(warning()).toBeNull();
  });

  it("the packer dialog says when a saved pattern is ignored", async () => {
    const g = new FakeGraph();
    const page = g.page("P", ["x"]);
    store.set("customRegex", "(oops");
    let controller: DialogController | null = null;
    const host = document.body.appendChild(document.createElement("div"));
    await act(async () => void ReactDOM.render(<PackerDialog graph={g} store={store} t={() => STRINGS.en} copy={() => undefined} register={(c) => (controller = c)} />, host));
    await act(async () => {
      controller!.open([{ uid: page }]);
      await flush();
    });
    expect(host.querySelector(".acp-stats")!.textContent).toContain("1 invalid custom pattern ignored");
    ReactDOM.unmountComponentAtNode(host);
  });
});
