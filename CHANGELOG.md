# Changelog

## 1.0.3 — 2026-12-30

- Fixed: blocks tagged as `**#private**`, `^^#private^^` or `notes,#private` were not redacted. The check now uses Roam's own references instead of the text alone.
- Fixed: keys, emails, phone numbers and custom patterns are now redacted in page titles too.
- Custom patterns are saved when you leave the field or close the settings. An invalid pattern is reported there and in the packer; before, it was ignored without a word.
- Fixed: `$$` in your notes became `$` when the prompt template contained `{{context}}`.
- Fixed: a stray `%` in an attachment link made the whole pack fail.

## 1.0.2 — 2026-12-27

- Fixed: “Copy selection as AI context” in the multi-select menu copied nothing, because Roam clears the selection before the command runs.

## 1.0.1 — 2026-12-25

- Fixed: a reference to, or embed of, a block on a redacted page (under `private/`, or with a redaction tag in its attributes) now shows `[redacted]`. This also applies to the `get_visible_outline` and `pack_context` AI tools.
- Fixed: a redacted linked reference no longer shows its breadcrumbs, which could contain the text of a `#private` parent block.
- Fixed: the preview text was unreadable in dark themes.

## 1.0.0 — 2026-12-01

First release.

- **Your folding is your framework.** Collapsed subtrees become `(n folded blocks)`, so the AI sees the structure you keep open.
- **References resolved — and redacted.** `((block refs))` and embeds are inlined; a public block quoting a `#private` one shows `[redacted]`, never the text.
- **Private by default.** Blocks tagged `#private` / `#confidential`, pages under `private/`, API keys and Roam attachment links (public download URLs) are masked.
- **Token budget.** A live ≈token count (calibrated against the o200k tokenizer) and automatic trimming that tells you what it trimmed.
- **For agents too.** `get_visible_outline` and `pack_context` AI tools give MCP/CLI agents the same folded, redacted view.
