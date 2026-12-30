/**
 * Tests for the shared core (synced into every extension so each copy is verified).
 * Synced from roam-plugin-lab/shared — edit there, then run `npm run sync-core`.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { addDays, dnpTitle, dnpUid, formatDate, isoWeek, parseDnpTitle, startOfWeek } from "../../src/core/dates";
import { fill, resolveLanguage } from "../../src/core/i18n";
import { Lifecycle, startInstance, stopInstance } from "../../src/core/lifecycle";
import { asTodo, parseRefs, removePageRef, taskState, visibleText } from "../../src/core/roam-syntax";
import { def, SettingsStore } from "../../src/core/settings-store";
import { StyleSlots } from "../../src/core/style-slots";
import { FakeGraph } from "./fake-graph";
import { fakeRoam, flush, resetDom } from "./fake-roam";

afterEach(() => resetDom());

describe("lifecycle", () => {
  it("disposes in reverse order and survives a throwing disposer", () => {
    const order: string[] = [];
    const life = new Lifecycle("t");
    life.track("a", () => order.push("a"));
    life.track("boom", () => {
      throw new Error("x");
    });
    life.track("c", () => order.push("c"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const errors = life.dispose();
    warn.mockRestore();
    expect(order).toEqual(["c", "a"]);
    expect(errors).toHaveLength(1);
  });

  it("a second startInstance disposes the first (Roam loads extensions twice)", () => {
    const first = startInstance("__test_instance");
    let disposed = false;
    first.track("x", () => (disposed = true));
    startInstance("__test_instance");
    expect(disposed).toBe(true);
    stopInstance("__test_instance");
  });
});

describe("style slots", () => {
  it("creates, replaces and removes prefixed slots", () => {
    const slots = new StyleSlots("zz");
    slots.set("a", "x{}");
    slots.set("a", "y{}");
    slots.set("b", "z{}");
    expect(document.querySelectorAll("style[data-zz-style]")).toHaveLength(2);
    expect(document.getElementById("zz-a")?.textContent).toBe("y{}");
    slots.set("a", "");
    expect(slots.names()).toEqual(["b"]);
    slots.removeAll();
    expect(document.querySelectorAll("style[data-zz-style]")).toHaveLength(0);
  });
});

describe("settings store", () => {
  const schema = { on: def.bool("zz-on", true), mode: def.choice("zz-mode", "a", ["a", "b"] as const), n: def.number("zz-n", 5, 1, 10) };

  it("returns defaults without writing, reads its own pending writes, rejects invalid values", async () => {
    const roam = fakeRoam({ "zz-n": 99 });
    const store = new SettingsStore(roam.api, schema, "t");
    expect(store.get("on")).toBe(true);
    expect(store.get("n")).toBe(5);
    expect(roam.stored.has("zz-on")).toBe(false);
    store.set("mode", "b");
    expect(store.get("mode")).toBe("b");
    await flush();
    expect(roam.stored.get("zz-mode")).toBe("b");
  });

  it("notifies subscribers", () => {
    const store = new SettingsStore(fakeRoam().api, schema, "t");
    const seen: string[] = [];
    store.subscribe((key) => seen.push(key));
    store.set("on", false);
    expect(seen).toEqual(["zz-on"]);
  });
});

describe("i18n", () => {
  it("resolves auto from the browser language and fills placeholders", () => {
    expect(resolveLanguage("auto", "zh-CN")).toBe("zh");
    expect(resolveLanguage("auto", "en-US")).toBe("en");
    expect(resolveLanguage("zh", "en-US")).toBe("zh");
    expect(fill("{n} left, {x}", { n: 3 })).toBe("3 left, {x}");
    // "{n|block|blocks}" picks the noun by count, so English never says "1 tables" (seen in Roam).
    expect(fill("Cleaned: {n|table|tables}, {m|tag|tags}", { n: 1, m: 2 })).toBe("Cleaned: 1 table, 2 tags");
  });
});

describe("roam syntax", () => {
  it("parses page refs, tags, attributes and block refs, ignoring code", () => {
    const refs = parseRefs("Met:: [[Ann Lee]] about #project and #[[Big Idea]] ((abcdefghi)) `#notatag` [[outer [[inner]]]]");
    expect(refs.pages).toEqual(["Ann Lee", "project", "Big Idea", "outer [[inner]]", "inner", "Met"]);
    expect(refs.blocks).toEqual(["abcdefghi"]);
  });

  it("does not treat a # inside a word or a heading marker as a tag", () => {
    expect(parseRefs("C# is fine, issue#3").pages).toEqual([]);
    expect(parseRefs("## Heading").pages).toEqual([]);
  });

  it("removes a page ref in every spelling and tidies whitespace", () => {
    expect(removePageRef("Buy milk #inbox", "inbox")).toBe("Buy milk");
    expect(removePageRef("#[[inbox]] call Ann", "inbox")).toBe("call Ann");
    expect(removePageRef("idea [[inbox]] for later #inbox", "inbox")).toBe("idea for later");
    expect(removePageRef("keep #inboxes and `#inbox`", "inbox")).toBe("keep #inboxes and `#inbox`");
    expect(removePageRef("#inbox", "inbox")).toBe("");
  });

  // Roam Depot PR #1576: the clean-up after removing a reference ran on the whole block.
  it("removePageRef only tidies around the removed reference (#1576)", () => {
    const code = "```python\ndef f():\n    if x:\n        return g()\n```";
    expect(removePageRef(`fix bug #inbox\n${code}`, "inbox")).toBe(`fix bug\n${code}`);
    expect(removePageRef(`#inbox\n${code}`, "inbox")).toBe(code);
    expect(removePageRef("call init() #inbox", "inbox")).toBe("call init()");
    expect(removePageRef("a  b `x  ()` #inbox c  d", "inbox")).toBe("a  b `x  ()` c  d");
    expect(removePageRef("  untouched  text () ", "inbox")).toBe("  untouched  text () ");
    expect(removePageRef("list\n    indented #inbox\n    #inbox next", "inbox")).toBe("list\n    indented\n    next");
  });

  it("removePageRef leaves no debris next to the removed reference (#1576)", () => {
    expect(removePageRef("call Ann (#inbox) today", "inbox")).toBe("call Ann today");
    expect(removePageRef("call Ann ( #inbox #inbox )", "inbox")).toBe("call Ann");
    expect(removePageRef("call Ann #inbox, then Bob", "inbox")).toBe("call Ann, then Bob");
    expect(removePageRef("(#inbox maybe)", "inbox")).toBe("(maybe)");
    expect(removePageRef(" #inbox  #[[inbox]] ", "inbox")).toBe("");
  });

  // Roam Depot PR #1576 (follow-up): references inside queries and nested links were edited too.
  it("removePageRef leaves queries and nested links alone (#1576)", () => {
    const query = "{{[[query]]: {and: [[inbox]] {not: #done}}}}";
    expect(removePageRef(`${query} #inbox`, "inbox")).toBe(query);
    expect(removePageRef("{{query: {or: #inbox [[later]]}}} call Ann #inbox", "inbox")).toBe("{{query: {or: #inbox [[later]]}}} call Ann");
    expect(removePageRef("read [[Project [[inbox]]]] #inbox", "inbox")).toBe("read [[Project [[inbox]]]]");
    expect(removePageRef("read #[[Project [[inbox]]]] and [[Plan #inbox]]", "inbox")).toBe("read #[[Project [[inbox]]]] and [[Plan #inbox]]");
    expect(removePageRef("{{[[TODO]]}} call Ann #inbox", "inbox")).toBe("{{[[TODO]]}} call Ann");
    expect(removePageRef("#[[a [[b]]]] x", "a [[b]]")).toBe("x");
  });

  it("detects and converts task markers", () => {
    expect(taskState("{{[[TODO]]}} a")).toBe("todo");
    expect(taskState("{{[[DONE]]}} a")).toBe("done");
    expect(taskState("plain")).toBeNull();
    expect(asTodo("call Ann")).toBe("{{[[TODO]]}} call Ann");
    expect(asTodo("{{[[TODO]]}} call Ann")).toBe("{{[[TODO]]}} call Ann");
    expect(asTodo("{{[[DONE]]}} call Ann")).toBe("{{[[TODO]]}} call Ann");
    expect(visibleText("{{[[TODO]]}} **Read** [[Dune]] #book")).toBe("Read Dune book");
  });
});

describe("dates", () => {
  it("formats daily-note titles and uids like Roam", () => {
    expect(dnpTitle(new Date(2026, 11, 1))).toBe("December 1st, 2026");
    expect(dnpTitle(new Date(2026, 10, 22))).toBe("November 22nd, 2026");
    expect(dnpTitle(new Date(2026, 10, 13))).toBe("November 13th, 2026");
    expect(dnpTitle(new Date(2026, 0, 23))).toBe("January 23rd, 2026");
    expect(dnpUid(new Date(2026, 11, 1))).toBe("12-01-2026");
    expect(parseDnpTitle("December 1st, 2026")?.getDate()).toBe(1);
    expect(parseDnpTitle("Project")).toBeNull();
  });

  it("computes week starts, ISO weeks and formats", () => {
    const tue = new Date(2026, 11, 1); // Tuesday
    expect(startOfWeek(tue, 1).getDate()).toBe(30);
    expect(startOfWeek(tue, 0).getDate()).toBe(29);
    expect(isoWeek(tue)).toEqual({ year: 2026, week: 49 });
    expect(isoWeek(new Date(2027, 0, 1))).toEqual({ year: 2026, week: 53 });
    expect(addDays(tue, 31).getMonth()).toBe(0);
    expect(formatDate(new Date(2026, 11, 1, 9, 5), "YYYY-MM-DD ddd HH:mm")).toBe("2026-12-01 Tue 09:05");
  });
});

describe("fake graph", () => {
  it("keeps order, refs and moves consistent", async () => {
    const g = new FakeGraph();
    const p = g.page("P", ["a #inbox", ["a1"], "b"]);
    const [a, b] = g.children(p).map((x) => x.uid);
    const inbox = g.pageUidByTitle("inbox")!;
    expect(g.referencingBlocks(inbox)).toEqual([a]);
    await g.createBlock(p, "last", { string: "c [[Q]]" });
    expect(g.pageUidByTitle("Q")).not.toBeNull();
    await g.moveBlock(b, a, 0);
    expect(g.childTexts(a)).toEqual(["b", "a1"]);
    await g.reorderChildren(a, [g.children(a)[1].uid, g.children(a)[0].uid]);
    expect(g.childTexts(a)).toEqual(["a1", "b"]);
    await expect(g.reorderChildren(a, [b])).rejects.toThrow();
  });
});
