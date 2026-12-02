# Changelog

## 1.0.0 — 2026-12-01

First release.

- **Your folding is your framework.** Collapsed subtrees become `(n folded blocks)`, so the AI sees the structure you keep open.
- **References resolved — and redacted.** `((block refs))` and embeds are inlined; a public block quoting a `#private` one shows `[redacted]`, never the text.
- **Private by default.** Blocks tagged `#private` / `#confidential`, pages under `private/`, API keys and Roam attachment links (public download URLs) are masked.
- **Token budget.** A live ≈token count (calibrated against the o200k tokenizer) and automatic trimming that tells you what it trimmed.
- **For agents too.** `get_visible_outline` and `pack_context` AI tools give MCP/CLI agents the same folded, redacted view.
