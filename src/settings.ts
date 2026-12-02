import { LANGUAGE_SETTINGS } from "./core/i18n";
import { def, type SettingsStore } from "./core/settings-store";
import { DEFAULT_OPTIONS, type PackOptions } from "./pack";

export const FORMATS = ["markdown", "xml", "json"] as const;
export const FOLDS = ["placeholder", "omit", "all"] as const;

const list = (value: string) =>
  value
    .split(/[,\n]/)
    .map((x) => x.trim().replace(/^#/, ""))
    .filter(Boolean);

export const SCHEMA = {
  format: def.choice("acp-format", "markdown", FORMATS),
  fold: def.choice("acp-fold", "placeholder", FOLDS),
  maxDepth: def.number("acp-max-depth", DEFAULT_OPTIONS.maxDepth, 1, 50),
  resolveRefs: def.bool("acp-resolve-refs", true),
  backlinks: def.number("acp-backlinks", 0, 0, 50),
  includeUids: def.bool("acp-include-uids", false),
  keepLinks: def.bool("acp-keep-links", false),
  redactTags: def.text("acp-redact-tags", "private, confidential"),
  redactNamespaces: def.text("acp-redact-namespaces", "private/"),
  redactEmails: def.bool("acp-redact-emails", false),
  redactPhones: def.bool("acp-redact-phones", false),
  redactKeys: def.bool("acp-redact-keys", true),
  customRegex: def.text("acp-custom-regex", ""),
  maskAttachments: def.bool("acp-mask-attachments", true),
  budget: def.number("acp-budget", DEFAULT_OPTIONS.budget, 500, 2_000_000),
  autoTrim: def.bool("acp-auto-trim", true),
  prompt: def.text("acp-prompt", ""),
  language: def.choice("acp-language", "auto", LANGUAGE_SETTINGS),
};

export type Settings = typeof SCHEMA;

export function optionsFrom(store: SettingsStore<Settings>): PackOptions {
  const fold = store.get("fold");
  return {
    foldAware: fold !== "all",
    foldMode: fold === "omit" ? "omit" : "placeholder",
    maxDepth: store.get("maxDepth"),
    resolveRefs: store.get("resolveRefs"),
    backlinks: store.get("backlinks"),
    format: store.get("format"),
    includeUids: store.get("includeUids"),
    keepLinks: store.get("keepLinks"),
    redactTags: list(store.get("redactTags")),
    redactNamespaces: store
      .get("redactNamespaces")
      .split(/[,\n]/)
      .map((x) => x.trim())
      .filter(Boolean),
    redactEmails: store.get("redactEmails"),
    redactPhones: store.get("redactPhones"),
    redactKeys: store.get("redactKeys"),
    customRegex: store
      .get("customRegex")
      .split("\n")
      .map((x) => x.trim())
      .filter(Boolean),
    maskAttachments: store.get("maskAttachments"),
    budget: store.get("budget"),
    autoTrim: store.get("autoTrim"),
    prompt: store.get("prompt"),
  };
}
