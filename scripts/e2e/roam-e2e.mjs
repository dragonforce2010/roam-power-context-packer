// Real-Roam E2E for AI Context Packer (run: scripts/e2e/run.sh context-packer). TEST graph only.
const SLUG = "context-packer";
const PREFIX = "acp";
const API = "roamContextPacker";

export async function run({ page, c, H, mediaDir }) {
  await H.openGraph(page);
  await H.lifecycleChecks(page, c, { slug: SLUG, prefix: PREFIX, apiName: API, expectedRoots: 1 });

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
      "Scan ![whiteboard](https://firebasestorage.googleapis.com/v0/b/demo/o/imgs%2Fapp%2Fdemo%2Fwhiteboard.png?alt=media&token=fictional-token)",
    ],
  });
  const u = demo.uids;
  await page.evaluate(
    async ([archive, quote, secret]) => {
      await window.roamAlphaAPI.data.block.update({ block: { uid: archive, open: false } });
      await window.roamAlphaAPI.data.block.update({ block: { uid: quote, string: `Summary quoting ((${secret}))` } });
    },
    [u["Archive of old ideas"], u["Summary quoting ((PRIVATE))"], u["Salary bands for the team #private"]],
  );
  await page.waitForTimeout(1200);

  const result = await page.evaluate(([api, uid]) => window[api].pack([uid]), [API, demo.uid]);
  const text = result.text;
  c.check("folded block shows '(3 folded blocks)' instead of its children", text.includes("- Archive of old ideas\n  - (3 folded blocks)") && !text.includes("idea two"), text.slice(0, 400));
  c.check("expanded nesting is kept, attributes and TODOs cleaned", text.includes("  - Goal: ship the beta to 200 testers") && text.includes("  - [ ] write the onboarding email") && text.includes("    - sync conflicts on slow networks"));
  c.check("#private block and its children are redacted", text.includes("- [redacted]") && !text.includes("confidential numbers") && !text.includes("Salary bands"));
  c.check("a ((ref)) to the private block is redacted too", text.includes("Summary quoting [redacted]"));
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
        return { ok: true, out: JSON.stringify(out).slice(0, 600) };
      } catch (e) {
        return { ok: false, error: String(e?.message ?? e).slice(0, 300) };
      }
    },
    [toolName, demo.uid],
  );
  c.check("calling get_visible_outline through Roam's agent bridge returns the redacted outline", call.ok && call.out.includes("folded blocks") && call.out.includes("[redacted]") && !call.out.includes("confidential numbers"), call);

  await page.evaluate(([api, uid]) => window[api].open([uid]), [API, demo.uid]);
  const dialog = await H.waitFor(page, () => !!document.querySelector(".acp-dialog .acp-preview"), undefined, 8000);
  const preview = await page.evaluate(() => document.querySelector(".acp-preview")?.textContent ?? "");
  c.check("packer dialog opens with the live preview", dialog && preview.startsWith("# Context Packer Demo"), preview.slice(0, 120));
  if (mediaDir) await page.screenshot({ path: `${mediaDir}/e2e-dialog.png` });
  // A real click gives the page user activation, so clipboard.writeText needs no permission prompt
  // (a scripted .click() made Chrome ask for clipboard access).
  await H.clickStable(page, ".acp-dialog .bp3-dialog-footer .bp3-intent-primary", "click Copy");
  const toast = await H.waitFor(page, () => /Copied|已复制/.test(document.querySelector(".acp-toast")?.textContent ?? ""), undefined, 5000);
  c.check("Copy puts the pack on the clipboard and confirms with token count", toast, await page.evaluate(() => document.querySelector(".acp-toast")?.textContent ?? "no toast"));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);

  await H.teardownChecks(page, c, { slug: SLUG, prefix: PREFIX, apiName: API, expectedRoots: 1 });
}
