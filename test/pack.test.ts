import { beforeEach, describe, expect, it } from "vitest";
import { attachmentName, DEFAULT_OPTIONS, invalidPatterns, pack, type PackOptions } from "../src/pack";
import { estimateTokens } from "../src/tokens";
import { parseRefs } from "../src/core/roam-syntax";
import { FakeGraph } from "./shared/fake-graph";
import samples from "./token-samples.json";

let g: FakeGraph;
const opts = (o: Partial<PackOptions> = {}): PackOptions => ({ ...DEFAULT_OPTIONS, ...o });

beforeEach(() => {
  g = new FakeGraph();
});

describe("fold-aware outlines (AC-1)", () => {
  it("omits folded subtrees with a placeholder and keeps expanded ones", () => {
    const p = g.page("Framework", ["Principles", ["Be curious", "Ship small"], "Archive", ["old 1", "old 2", ["older"]]]);
    g.set(g.children(p)[1].uid, { open: false });
    const out = pack(g, [{ uid: p }], opts()).text;
    expect(out).toBe("# Framework\n\n- Principles\n  - Be curious\n  - Ship small\n- Archive\n  - (3 folded blocks)");
    expect(pack(g, [{ uid: p }], opts({ foldMode: "omit" })).text).not.toContain("folded");
    expect(pack(g, [{ uid: p }], opts({ foldAware: false })).text).toContain("older");
  });

  it("always includes a block source's own children even when it is folded", () => {
    const p = g.page("P", ["root", ["kid"]]);
    const root = g.children(p)[0].uid;
    g.set(root, { open: false });
    expect(pack(g, [{ uid: root }], opts()).text).toBe("# Block from P\n\n- root\n  - kid");
  });
});

describe("references and cleaning (AC-2, AC-8)", () => {
  it("resolves ((refs)) and embeds, guarding cycles", () => {
    const p = g.page("P", ["definition of done", "see this"]);
    const [a, b] = g.children(p).map((x) => x.uid);
    g.set(b, { string: `see ((${a})) and {{embed: ((${a}))}}` });
    g.set(a, { string: `definition of done ((${a}))` });
    const out = pack(g, [{ uid: b }], opts()).text;
    expect(out).toContain("see “definition of done […]” and “definition of done […]”");
  });

  it("never leaks a private block through a reference", () => {
    const p = g.page("P", ["salary is 123k #private", "public note"]);
    const [secret, note] = g.children(p).map((x) => x.uid);
    g.set(note, { string: `public note quoting ((${secret}))` });
    const result = pack(g, [{ uid: note }], opts());
    expect(result.text).toContain("public note quoting [redacted]");
    expect(result.text).not.toContain("123k");
  });

  // Regression, Depot PR #1577: only the block and its parents were checked, not its page.
  it("never leaks a block from a redacted page through a reference or embed", () => {
    const secret = g.children(g.page("private/Health", ["bp 120/80"]))[0].uid;
    const client = g.children(g.page("Client Acme", ["Tags:: #private", "contract value"]))[1].uid;
    const p = g.page("P", [`note ((${secret}))`, `embed {{[[embed]]: ((${client}))}}`]);
    const result = pack(g, [{ uid: p }], opts());
    expect(result.text).toBe("# P\n\n- note [redacted]\n- embed [redacted]");
    expect(result.redacted).toBe(2);
  });

  it("cleans Roam syntax into plain markdown", () => {
    const p = g.page("P", ["{{[[TODO]]}} write ^^plan^^ for [[Project X]] __today__", "{{[[DONE]]}} call #[[Ann Lee]]", "Status:: active", "{{[[query]]: {and: [[a]]}}}", "{{youtube: https://youtu.be/x}}"]);
    const out = pack(g, [{ uid: p }], opts()).text;
    expect(out).toContain("- [ ] write plan for Project X *today*");
    expect(out).toContain("- [x] call Ann Lee");
    expect(out).toContain("- Status: active");
    expect(out).toContain("- [query]");
    expect(out).toContain("- [video: https://youtu.be/x]");
    expect(pack(g, [{ uid: p }], opts({ keepLinks: true })).text).toContain("[[Project X]]");
  });

  it("masks Roam attachment links (AC-10) and encrypted blocks", () => {
    const p = g.page("P", ["![scan](https://firebasestorage.googleapis.com/v0/b/x/o/imgs%2Fapp%2Fg%2FAbc123xyz.png?alt=media&token=secret)", "file https://firebasestorage.googleapis.com/v0/b/x/o/imgs%2Fapp%2Fg%2Freport.pdf?alt=media&token=t", "`cipher:v1:aaa:bbb:ccc`"]);
    const out = pack(g, [{ uid: p }], opts()).text;
    expect(out).toContain("[attachment: scan]");
    expect(out).toContain("file [attachment: report.pdf]");
    expect(out).toContain("[encrypted]");
    expect(out).not.toContain("token=");
  });
});

describe("redaction (AC-3, AC-9)", () => {
  it("redacts tagged blocks with their subtree", () => {
    const p = g.page("Journal", ["Morning walk", "Therapy notes #private", ["deep stuff"], "Lunch"]);
    const result = pack(g, [{ uid: p }], opts());
    expect(result.text).toBe("# Journal\n\n- Morning walk\n- [redacted]\n- Lunch");
    expect(result.redacted).toBe(1);
  });

  it("redacts whole pages by namespace or Tags:: attribute", () => {
    const a = g.page("private/Health", ["bp 120/80"]);
    const b = g.page("Client Acme", ["Tags:: #confidential", "contract value"]);
    const out = pack(g, [{ uid: a }, { uid: b }], opts()).text;
    expect(out).toBe("# private/Health\n\n[redacted page]\n\n# Client Acme\n\n[redacted page]");
  });

  it("redacts keys by default and emails/phones/custom patterns on request", () => {
    const p = g.page("P", ["key sk-abcdefghijklmnop1234 mail ann@example.com phone +1 (415) 555-0100 code ORD-12345"]);
    expect(pack(g, [{ uid: p }], opts()).text).toContain("key [redacted key] mail ann@example.com");
    const strict = pack(g, [{ uid: p }], opts({ redactEmails: true, redactPhones: true, customRegex: ["ORD-\\d+", "("] })).text;
    expect(strict).toContain("mail [redacted email] phone [redacted phone] code [redacted]");
  });
});

describe("formats (AC-4) and dedupe (AC-11)", () => {
  it("renders XML with escaping and JSON with structure", () => {
    const p = g.page("A <b> & c", ["x < y", ["child"]]);
    const xml = pack(g, [{ uid: p }], opts({ format: "xml" })).text;
    expect(xml).toBe('<roam_context>\n<page title="A &lt;b&gt; &amp; c">\n- x &lt; y\n  - child\n</page>\n</roam_context>');
    const json = JSON.parse(pack(g, [{ uid: p }], opts({ format: "json", includeUids: true })).text) as { sources: { title: string; uid: string; blocks: { text: string; children: unknown[] }[] }[] };
    expect(json.sources[0].title).toBe("A <b> & c");
    expect(json.sources[0].uid).toBe(p);
    expect(json.sources[0].blocks[0].text).toBe("x < y");
    expect(json.sources[0].blocks[0].children).toHaveLength(1);
  });

  it("outputs a block once even when it arrives through two sources", () => {
    const p = g.page("P", ["only once", ["kid"]]);
    const block = g.children(p)[0].uid;
    const out = pack(g, [{ uid: p }, { uid: block }, { uid: p }], opts()).text;
    expect(out.match(/only once/g)).toHaveLength(1);
  });

  it("adds headings, uids and a prompt", () => {
    const p = g.page("P", ["Title"]);
    g.set(g.children(p)[0].uid, { heading: 1 });
    const out = pack(g, [{ uid: p }], opts({ includeUids: true, prompt: "Summarize:\n{{context}}\nThanks" })).text;
    expect(out).toBe(`Summarize:\n# P\n\n- ### Title (uid:${g.children(p)[0].uid})\nThanks`);
  });
});

describe("linked references and budget (FR-4, FR-8)", () => {
  it("includes the most recently edited references with breadcrumbs", () => {
    const target = g.page("Topic");
    g.now = 1;
    g.page("Old", ["old mention [[Topic]]"]);
    g.now = 5;
    g.page("New", ["Meeting", ["new mention [[Topic]]"]]);
    g.page("Secret", ["Tags:: #private", "hidden [[Topic]]"]);
    const out = pack(g, [{ uid: target }], opts({ backlinks: 1 })).text;
    expect(out).toContain("# Linked references to Topic\n\n- New › Meeting: new mention Topic");
    expect(out).not.toContain("old mention");
    expect(out).not.toContain("hidden");
  });

  // Regression, Depot PR #1577: breadcrumbs showed the text of a #private parent block.
  it("leaves the breadcrumbs out when a linked reference is redacted", () => {
    const target = g.page("Topic");
    g.page("Journal", ["Therapy with Dr X #private", ["about [[Topic]]"]]);
    const result = pack(g, [{ uid: target }], opts({ backlinks: 5 }));
    expect(result.text).toBe("# Topic\n\n\n\n# Linked references to Topic\n\n- [redacted]");
    expect(result.redacted).toBe(1);
  });

  it("trims linked references, then depth, and says so", () => {
    const target = g.page("Big", Array.from({ length: 30 }, (_, i) => `point ${i} with quite a lot of words to make this block long enough to count`));
    for (let i = 0; i < 20; i++) g.page(`Ref ${i}`, [`mentions [[Big]] with plenty of additional explanatory words number ${i}`]);
    const result = pack(g, [{ uid: target }], opts({ backlinks: 16, budget: 700 }));
    expect(result.trimmed[0]).toBe("linked references 16 → 8");
    expect(result.text).toMatch(/\(Trimmed to fit ~700 tokens: linked references 16 → 8; .*\)$/);
    expect(pack(g, [{ uid: target }], opts({ backlinks: 16, budget: 700, autoTrim: false })).trimmed).toEqual([]);
  });

  it("truncates to maxChars for AI tools (AC-12)", () => {
    const p = g.page("P", ["x".repeat(500)]);
    const result = pack(g, [{ uid: p }], opts(), 100);
    expect(result.truncated).toBe(true);
    expect(result.text).toMatch(/…\(truncated at 100 characters\)$/);
  });
});

describe("token estimate (AC-5)", () => {
  it("is within 15% of the o200k tokenizer on English, Chinese, mixed and code samples", () => {
    for (const [name, text] of Object.entries(samples.samples)) {
      const expected = samples.tokens[name as keyof typeof samples.tokens];
      const estimate = estimateTokens(text);
      expect(Math.abs(estimate - expected) / expected, `${name}: ${estimate} vs ${expected}`).toBeLessThanOrEqual(0.15);
    }
  });
});

// Roam Depot PR #1577, follow-up after the first release.
describe("follow-up fixes (#1577)", () => {
  /** The references Roam really stores for these spellings; reading the text alone misses them. */
  const roamRefs = (text: string) => [...[...text.matchAll(/[*^,]#(private[*.]*)/g)].map((m) => m[1]), ...parseRefs(text).pages];
  const likeRoam = () => {
    g.page("private");
    g.page("private**"); // what Roam creates for **#private** (seen in Roam)
    g.referencingBlocks = (uid) => g.allBlocks().filter((b) => roamRefs(b.string).includes(g.pageTitle(uid) ?? "")).map((b) => b.uid);
  };

  it("redacts every block Roam links to a redaction tag, however the tag is written", () => {
    likeRoam();
    const p = g.page("Journal", ["salary **#private**", ["raise"], "scan ^^#private^^", "notes,#private", "lunch"]);
    const result = pack(g, [{ uid: p }], opts());
    expect(result.text).toBe("# Journal\n\n- [redacted]\n- [redacted]\n- [redacted]\n- lunch");
    expect(result.redacted).toBe(3);
  });

  it("applies the same check to references, children of tagged blocks and page attributes", () => {
    likeRoam();
    const secret = g.children(g.page("Journal", ["salary 123k **#private**", ["raise 5k"]]))[0];
    const client = g.children(g.page("Client Acme", ["Tags:: **#private**", "contract value"]))[1].uid;
    const p = g.page("P", [`a ((${secret.uid}))`, `b ((${secret.childUids[0]}))`, `c ((${client}))`]);
    expect(pack(g, [{ uid: p }], opts()).text).toBe("# P\n\n- a [redacted]\n- b [redacted]\n- c [redacted]");
  });

  it("an attribute that is only named like a tag does not redact its whole page", () => {
    const p = g.page("P", ["private:: no", "visible"]);
    expect(pack(g, [{ uid: p }], opts()).text).toContain("visible");
  });

  it("redacts emails, phones, keys and custom patterns in page titles", () => {
    const strict = opts({ redactEmails: true, redactPhones: true, customRegex: ["ORD-\\d+"], backlinks: 5, includeUids: false });
    const p = g.page("ann@example.com ORD-12345", ["hello"]);
    g.page("Call +1 (415) 555-0100 sk-abcdefghijklmnop1234", ["about [[ann@example.com ORD-12345]]"]);
    const block = g.children(p)[0].uid;
    for (const format of ["markdown", "xml", "json"] as const)
      for (const uid of [p, block]) {
        const out = pack(g, [{ uid }], { ...strict, format }).text;
        expect(out).toContain("[redacted email] [redacted]");
        expect(out).not.toMatch(/ann@|ORD-|555-0100|sk-abc/);
      }
    const page = g.page("private/bob@example.com", ["x"]);
    expect(pack(g, [{ uid: page }], strict).text).toMatch(/^# .*\[redacted email\]\n\n\[redacted page\]$/);
    expect(pack(g, [{ uid: page }], strict).text).not.toContain("bob@");
  });

  it("keeps $ sequences from the notes when a prompt template is used", () => {
    const p = g.page("P", ["costs $$5 $& $1 $`"]);
    expect(pack(g, [{ uid: p }], opts({ prompt: "Read: {{context}}" })).text).toBe("Read: # P\n\n- costs $$5 $& $1 $`");
  });

  it("a stray % in an attachment URL does not break the pack", () => {
    const base = "https://firebasestorage.googleapis.com/v0/b/x/o/imgs%2Fapp%2F";
    expect(attachmentName(`${base}100% done.pdf?alt=media`)).toBe("100% done.pdf");
    const p = g.page("P", [`file ${base}rate%zz.pdf?alt=media&token=t`, "after"]);
    expect(pack(g, [{ uid: p }], opts()).text).toBe("# P\n\n- file [attachment: rate%zz.pdf]\n- after");
  });

  it("names the custom patterns that are not valid", () => {
    expect(invalidPatterns(["ORD-\\d+", "(", "[a-"]).map((x) => x.source)).toEqual(["(", "[a-"]);
  });
});
