// Real-Roam E2E for AI Context Packer (run: scripts/e2e/run.sh context-packer). TEST graph only.
const SLUG = "context-packer";
const PREFIX = "acp";
const API = "roamContextPacker";

export async function run({ page, c, H, mediaDir }) {
  await H.openGraph(page);
  await H.lifecycleChecks(page, c, { slug: SLUG, prefix: PREFIX, apiName: API, expectedRoots: 1 });

  // Depot PR #1577: a block on a private page, referenced from a public one.
  const privatePage = await H.demoPage(page, { title: "private/Packer Demo", plugin: "AI Context Packer", demo: "a page redacted by namespace", blocks: ["Fictional blood pressure 120/80"] });
  await H.demoPage(page, { title: "Context Packer Journal", plugin: "AI Context Packer", demo: "linked reference under a private block", blocks: ["Fictional talk with Dr X #private", ["about [[Context Packer Demo]]"]] });

  const demo = await H.demoPage(page, {
    title: "Context Packer Demo",
    plugin: "AI Context Packer",
    demo: "fold-aware, redacted AI context",
    blocks: [
      "Launch plan for Nimbus Notes",
      ["Goal:: ship the beta to 200 testers", "{{[[TODO]]}} write the onboarding email", "Risks", ["sync conflicts on slow networks", "pricing page not final"]],
      "Archive of old ideas",
      ["idea one", "idea two", "idea three"],
      "Salary bands for the team #private",
      ["L4: confidential numbers"],
      "Summary quoting ((PRIVATE))",
      "Health note quoting ((PAGE))",
      "Scan ![whiteboard](https://firebasestorage.googleapis.com/v0/b/demo/o/imgs%2Fapp%2Fdemo%2Fwhiteboard.png?alt=media&token=fictional-token)",
    ],
  });
  const u = demo.uids;
  await page.evaluate(
    async ([archive, quote, secret, health, healthSecret]) => {
      await window.roamAlphaAPI.data.block.update({ block: { uid: health, string: `Health note quoting ((${healthSecret}))` } });
      await window.roamAlphaAPI.data.block.update({ block: { uid: archive, open: false } });
      await window.roamAlphaAPI.data.block.update({ block: { uid: quote, string: `Summary quoting ((${secret}))` } });
    },
    [u["Archive of old ideas"], u["Summary quoting ((PRIVATE))"], u["Salary bands for the team #private"], u["Health note quoting ((PAGE))"], privatePage.uids["Fictional blood pressure 120/80"]],
  );
  await page.waitForTimeout(1200);

  const result = await page.evaluate(([api, uid]) => window[api].pack([uid]), [API, demo.uid]);
  const text = result.text;
  c.check("folded block shows '(3 folded blocks)' instead of its children", text.includes("- Archive of old ideas\n  - (3 folded blocks)") && !text.includes("idea two"), text.slice(0, 400));
  c.check("expanded nesting is kept, attributes and TODOs cleaned", text.includes("  - Goal: ship the beta to 200 testers") && text.includes("  - [ ] write the onboarding email") && text.includes("    - sync conflicts on slow networks"));
  c.check("#private block and its children are redacted", text.includes("- [redacted]") && !text.includes("confidential numbers") && !text.includes("Salary bands"));
  c.check("a ((ref)) to the private block is redacted too", text.includes("Summary quoting [redacted]"));
  c.check("a ((ref)) to a block on a private/ page is redacted (Depot PR #1577)", text.includes("Health note quoting [redacted]") && !text.includes("120/80"), text);
  const linked = await page.evaluate(([api, uid]) => window[api].pack([uid], { backlinks: 10 }).text, [API, demo.uid]);
  c.check("a redacted linked reference shows no breadcrumbs (Depot PR #1577)", linked.includes("# Linked references to Context Packer Demo") && /^- \[redacted\]$/m.test(linked.split("# Linked references")[1]) && !linked.includes("Dr X"), linked);
  c.check("Roam attachment link is masked", text.includes("Scan [attachment: whiteboard]") && !text.includes("fictional-token"));
  c.check("token estimate and stats are reported", result.tokens > 20 && result.redacted >= 2 && result.folded === 3, { tokens: result.tokens, redacted: result.redacted, folded: result.folded });

  const guidelines = await page.evaluate(async () => {
    try {
      return JSON.stringify(await window.roamAlphaAPI.data.ai.getGraphGuidelines());
    } catch (e) {
      return `error ${e}`;
    }
  });
  c.check("AI tools get_visible_outline and pack_context are advertised to agents", guidelines.includes("get_visible_outline") && guidelines.includes("pack_context"), guidelines.slice(0, 200));
  // Roam namespaces extension tools as "<extension id>/<tool>" (seen in Roam).
  const toolName = `${H.devId(SLUG)}/get_visible_outline`;
  const call = await page.evaluate(
    async ([tool, uid]) => {
      try {
        const out = await window.roamAlphaAPI.data.ai.callExtensionTool({ tool, args: { uid } });
        return { ok: true, out: JSON.stringify(out).slice(0, 1500) };
      } catch (e) {
        return { ok: false, error: String(e?.message ?? e).slice(0, 300) };
      }
    },
    [toolName, demo.uid],
  );
  c.check("calling get_visible_outline through Roam's agent bridge returns the redacted outline", call.ok && call.out.includes("folded blocks") && call.out.includes("[redacted]") && !call.out.includes("confidential numbers") && !call.out.includes("120/80"), call);

  await page.evaluate(([api, uid]) => window[api].open([uid]), [API, demo.uid]);
  const dialog = await H.waitFor(page, () => !!document.querySelector(".acp-dialog .acp-preview"), undefined, 8000);
  const preview = await page.evaluate(() => document.querySelector(".acp-preview")?.textContent ?? "");
  c.check("packer dialog opens with the live preview", dialog && preview.startsWith("# Context Packer Demo"), preview.slice(0, 120));
  await page.waitForTimeout(500); // the dialog fades in
  const colors = await page.evaluate(() => [".acp-preview", ".acp-dialog"].map((s) => getComputedStyle(document.querySelector(s)).color));
  c.check("the preview uses the dialog's text colour (unreadable in dark themes before)", colors[0] === colors[1], colors);
  if (mediaDir) await H.lightAndDark(page, `${mediaDir}/e2e-dialog`);
  // A real click gives the page user activation, so clipboard.writeText needs no permission prompt
  // (a scripted .click() made Chrome ask for clipboard access).
  await H.clickStable(page, ".acp-dialog .bp3-dialog-footer .bp3-intent-primary", "click Copy");
  const toast = await H.waitFor(page, () => /Copied|已复制/.test(document.querySelector(".acp-toast")?.textContent ?? ""), undefined, 5000);
  c.check("Copy puts the pack on the clipboard and confirms with token count", toast, await page.evaluate(() => document.querySelector(".acp-toast")?.textContent ?? "no toast"));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);

  // "Copy selection as AI context" through Roam's own multi-select menu: Roam clears the selection
  // before the callback runs, so only a click on the real entry proves it works (Depot PR #1577).
  const picked = [u["Launch plan for Nimbus Notes"], u["Archive of old ideas"]];
  await page.evaluate((uid) => window.roamAlphaAPI.ui.mainWindow.openPage({ page: { uid } }), demo.uid);
  await H.waitFor(page, (uid) => !!document.querySelector(`[id$="${uid}"]`), picked[1], 10000);
  await H.waitFor(page, () => !document.querySelector(".acp-toast"), undefined, 10000);
  await page.evaluate((uid) => document.querySelector(`[id$="${uid}"]`).scrollIntoView({ block: "center" }), picked[1]);
  await page.waitForTimeout(500);
  const [first, last] = await page.evaluate((uids) => uids.map((uid) => {
    const row = document.querySelector(`[id$="${uid}"]`).closest(".rm-block-main");
    const r = row.getBoundingClientRect();
    const b = row.querySelector(".rm-bullet").getBoundingClientRect();
    return { x: r.left + 60, y: r.top + r.height / 2, bx: b.left + b.width / 2, by: b.top + b.height / 2 };
  }), picked);
  await page.mouse.move(last.x, last.y);
  await page.mouse.down();
  await page.mouse.move(last.x, (first.y + last.y) / 2, { steps: 8 });
  await page.mouse.move(first.x, first.y, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  const selected = await page.evaluate(() => window.roamAlphaAPI.ui.multiselect.getSelected().map((s) => s["block-uid"]));
  await page.mouse.click(first.bx, first.by, { button: "right" });
  await H.waitFor(page, () => [...document.querySelectorAll(".bp3-menu li .bp3-menu-item")].some((e) => /^(Plugins|Extensions)/.test(e.textContent)), undefined, 5000);
  await page.waitForTimeout(300);
  const item = (label) => page.evaluate((label) => {
    const e = [...document.querySelectorAll(".bp3-menu li .bp3-menu-item")].find((x) => x.textContent.startsWith(label));
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, label);
  const plugins = (await item("Plugins")) ?? (await item("Extensions"));
  await page.mouse.move(plugins.x, plugins.y, { steps: 4 });
  await page.waitForTimeout(600);
  const entry = await item("AI Context Packer: Copy selection as AI context");
  c.check("Copy selection as AI context is in the multi-select menu", !!entry);
  // Records what the extension writes; the write itself still goes to the clipboard.
  await page.evaluate(() => {
    const write = navigator.clipboard.writeText.bind(navigator.clipboard);
    window.__acpCopied = [];
    navigator.clipboard.writeText = (text) => (window.__acpCopied.push(text), write(text));
  });
  await page.mouse.move(entry.x, plugins.y, { steps: 6 });
  await page.mouse.move(entry.x, entry.y, { steps: 6 });
  await page.mouse.click(entry.x, entry.y);
  await H.waitFor(page, () => !!document.querySelector(".acp-toast"), undefined, 8000);
  const menuToast = await page.evaluate(() => document.querySelector(".acp-toast")?.textContent ?? "no toast");
  const menuCopy = await page.evaluate(() => {
    delete navigator.clipboard.writeText;
    return window.__acpCopied.join("\n");
  });
  if (mediaDir) await H.lightAndDark(page, `${mediaDir}/e2e-copy-selection`);
  c.check(
    "the real multi-select menu entry copies every selected block (Depot PR #1577)",
    selected.length >= 2 && /Copied|已复制/.test(menuToast) && ["Launch plan for Nimbus Notes", "write the onboarding email", "Archive of old ideas"].every((x) => menuCopy.includes(x)) && !menuCopy.includes("confidential numbers"),
    { selected: selected.length, menuToast, menuCopy: menuCopy.slice(0, 300) },
  );

  // Depot PR #1577, follow-up ------------------------------------------------------------------
  const spelled = await H.demoPage(page, {
    title: "Context Packer ann@example.com",
    plugin: "AI Context Packer",
    demo: "tags in other spellings, an email in the title",
    blocks: ["Fictional salary 111 **#private**", "Fictional salary 222 ^^#private^^", "Fictional notes 333,#private", "Costs $$5 and code ORD-12345", "File https://firebasestorage.googleapis.com/v0/b/demo/o/imgs%2Fapp%2Fdemo%2Frate%zz.pdf?alt=media&token=fictional-token"],
  });
  await page.waitForTimeout(1200);
  const odd = await page.evaluate(([api, uid]) => {
    try {
      return window[api].pack([uid], { redactEmails: true, prompt: "Read this: {{context}}" }).text;
    } catch (e) {
      return `error ${e}`;
    }
  }, [API, spelled.uid]);
  c.check("**#private**, ^^#private^^ and notes,#private are redacted (#1577)", !/111|222|333/.test(odd) && (odd.match(/^- \[redacted\]$/gm) ?? []).length === 3, odd);
  c.check("an email in the page title is redacted (#1577)", odd.includes("# Context Packer [redacted email]") && !odd.includes("ann@"), odd);
  c.check("$$ survives a prompt template and a stray % does not break the pack (#1577)", odd.startsWith("Read this: #") && odd.includes("Costs $$5") && odd.includes("[attachment: rate%zz.pdf]"), odd);

  const patterns = '.rm-modal-dialog--settings textarea[aria-label^="Custom patterns"], .rm-modal-dialog--settings textarea[aria-label^="自定义规则"]';
  const openPatterns = async () => {
    await page.evaluate((id) => window.roamAlphaAPI.depot.openSettings({ id }), H.devId(SLUG));
    await page.waitForFunction((sel) => !!document.querySelector(sel), patterns, { timeout: 10000 });
    await page.evaluate((sel) => document.querySelector(sel).scrollIntoView({ block: "center" }), patterns);
    await H.clickStable(page, patterns, "custom patterns");
    await page.evaluate((sel) => document.querySelector(sel).select(), patterns);
  };
  const closeSettings = async () => {
    // Not Escape: in a text field the test browser's Vimium takes it to leave the field.
    await H.clickStable(page, ".rm-modal-dialog--settings .bp3-icon-cross", "close settings");
    await page.waitForFunction(() => !document.querySelector(".rm-modal-dialog--settings"), undefined, { timeout: 10000 });
    await page.waitForTimeout(400);
  };
  await openPatterns();
  await page.keyboard.type("ORD-\\d+");
  await page.keyboard.press("Enter");
  await page.keyboard.type("(unclosed");
  await page.waitForTimeout(300);
  const warning = await page.evaluate(() => document.querySelector(".acp-settings-error")?.textContent ?? "");
  c.check("an invalid custom pattern is reported while typing (#1577)", /Line 2|第 2 行/.test(warning) && warning.includes("(unclosed"), warning);
  if (mediaDir) await page.screenshot({ path: `${mediaDir}/e2e-settings-pattern.png` });
  await closeSettings();
  const saved = await page.evaluate(([api, uid]) => window[api].pack([uid]).text, [API, spelled.uid]);
  c.check("custom patterns are saved by closing the settings (#1577)", saved.includes("code [redacted]") && !saved.includes("ORD-12345"), saved);
  await page.evaluate(([api, uid]) => window[api].open([uid]), [API, spelled.uid]);
  await H.waitFor(page, () => !!document.querySelector(".acp-stats"), undefined, 8000);
  await page.waitForTimeout(600);
  const stats = await page.evaluate(() => document.querySelector(".acp-stats")?.textContent ?? "");
  c.check("the packer says that an invalid pattern is ignored (#1577)", /1 invalid custom pattern ignored|已忽略 1 条/.test(stats), stats);
  if (mediaDir) await H.lightAndDark(page, `${mediaDir}/e2e-invalid-pattern`);
  await page.keyboard.press("Escape");
  await H.waitFor(page, () => !document.querySelector(".acp-dialog"), undefined, 5000);
  await openPatterns();
  await page.keyboard.press("Backspace");
  await closeSettings();

  await H.teardownChecks(page, c, { slug: SLUG, prefix: PREFIX, apiName: API, expectedRoots: 1 });
}
