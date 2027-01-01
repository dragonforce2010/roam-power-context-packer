# Roam Power AI Context Packer

**Give ChatGPT or Claude your notes, not your secrets. Folded blocks stay folded, block refs become text, and #private turns into [redacted]. No API key, nothing is uploaded.**

![Roam Power AI Context Packer](https://raw.githubusercontent.com/dragonforce2010/roam-power-context-packer/main/docs/media/market.gif)

- 📋 **Right-click, copy, paste into any AI.** `((refs))` arrive as readable text.
- 🕶️ **Private stays private.** `#private` blocks, pages under `private/` and API keys are masked.
- 🧮 **Fits the model.** A live token count, and a budget it trims to.

▶ **[Watch the demo on YouTube](https://youtu.be/eQvk4QpCmp0)** · [All 10 Roam Power plugins in 50 seconds](https://youtu.be/i9vgICCSAX0)

[简体中文说明](https://github.com/dragonforce2010/roam-power-context-packer/blob/main/README.zh-CN.md)

## The details

- **Your folding is your framework.** Collapsed subtrees become `(n folded blocks)`, so the AI sees the structure you keep open.
- **References resolved — and redacted.** `((block refs))` and embeds are inlined; a public block quoting a `#private` one, or one on a private page, shows `[redacted]`, never the text.
- **Private by default.** Blocks tagged `#private` / `#confidential`, pages under `private/`, API keys and Roam attachment links (public download URLs) are masked.
- **Token budget.** A live ≈token count (calibrated against the o200k tokenizer) and automatic trimming that tells you what it trimmed.
- **For agents too.** `get_visible_outline` and `pack_context` AI tools give MCP/CLI agents the same folded, redacted view.

## Install

1. In Roam, open **Roam Depot** from the left sidebar.
2. Search for **Roam Power AI Context Packer** and click **Install**.
3. Settings live under **Settings → Roam Power AI Context Packer**.

## Using it

1. Right-click a block bullet → Extensions → **AI Context Packer: Copy as AI context** — done, it is on your clipboard.
2. Or run **AI Context Packer: Open packer** to combine pages, choose Markdown / XML (Claude) / JSON, linked references and a budget, and preview before copying.
3. Select several blocks and use the multi-select menu **Copy selection as AI context**.

![Roam Power AI Context Packer](https://raw.githubusercontent.com/dragonforce2010/roam-power-context-packer/main/docs/media/hero.png)

## Commands

- AI Context Packer: Open packer
- AI Context Packer: Copy current page as AI context
- AI Context Packer: Copy selected blocks as AI context
- Block, multi-select and page-title menus

## Settings

- Redaction tags (default `private, confidential`)
- Redacted namespaces (default `private/`)
- Redact API keys / emails / phone numbers / custom patterns
- Mask Roam attachment links
- Format, folded blocks, max depth, resolve refs, keep [[links]], include uids
- Prompt template with `{{context}}`
- Language

## Privacy and data

Nothing leaves your browser: no model calls, no keys. Redaction applies to what this extension produces and its AI tools — Roam's own MCP tools can still read tagged blocks; use Cipher Blocks to truly hide them.

## Known limitations

- Folding follows the main outline's stored state; temporary folds in the sidebar are not stored by Roam.
- Token counts are estimates (±15%).

## Quality

Built with Roam's own React and Blueprint (no bundled UI framework), English and 简体中文 interface, light and dark themes. Everything it adds is removed when you disable it. Tested with unit tests and an end-to-end suite in a real Roam graph.

## License

MIT © 2026 Michael Zhang (dragonforce2010)
