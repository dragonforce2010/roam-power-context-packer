import React from "react";
import { fill, LANGUAGE_SETTINGS } from "../core/i18n";
import type { SettingsStore } from "../core/settings-store";
import { invalidPatterns } from "../pack";
import { FOLDS, FORMATS, type Settings } from "../settings";
import type { Strings } from "../strings";
import { ErrorBoundary } from "./error-boundary";
import { SettingsPanel } from "./settings-panel";

/** One line per custom pattern that will not work, or null. */
function patternProblems(value: string, s: Strings): string | null {
  const lines = value.split("\n").map((line) => line.trim());
  const problems = invalidPatterns(lines).map(({ source, index }) => fill(s.customRegexInvalid, { line: index + 1, source }));
  return problems.length ? problems.join("\n") : null;
}

export function SettingsTab({ store, t }: { store: SettingsStore<Settings>; t: () => Strings }) {
  return (
    <ErrorBoundary name="AI Context Packer settings">
      <SettingsPanel
        store={store}
        prefix="acp"
        intro={t().settingsIntro}
        fields={() => {
          const s = t();
          return [
            { kind: "heading", label: s.hRedaction },
            { kind: "text", name: "redactTags", label: s.redactTags, description: s.redactTagsHelp },
            { kind: "text", name: "redactNamespaces", label: s.redactNamespaces, description: s.redactNamespacesHelp },
            { kind: "switch", name: "redactKeys", label: s.redactKeys },
            { kind: "switch", name: "redactEmails", label: s.redactEmails },
            { kind: "switch", name: "redactPhones", label: s.redactPhones },
            { kind: "switch", name: "maskAttachments", label: s.maskAttachments },
            { kind: "textarea", name: "customRegex", label: s.customRegex, description: s.customRegexHelp, rows: 3, validate: (value) => patternProblems(value, s) },
            { kind: "heading", label: s.hOutput },
            { kind: "select", name: "format", label: s.format, options: FORMATS.map((f) => ({ value: f, label: f })) },
            { kind: "select", name: "fold", label: s.folded, options: FOLDS.map((f) => ({ value: f, label: f === "placeholder" ? s.foldPlaceholder : f === "omit" ? s.foldOmit : s.foldAll })) },
            { kind: "number", name: "maxDepth", label: s.maxDepth, min: 1, max: 50 },
            { kind: "switch", name: "resolveRefs", label: s.resolveRefs },
            { kind: "switch", name: "keepLinks", label: s.keepLinks },
            { kind: "switch", name: "includeUids", label: s.includeUids },
            { kind: "textarea", name: "prompt", label: s.prompt, description: s.promptHelp, rows: 3 },
            { kind: "select", name: "language", label: s.language, options: LANGUAGE_SETTINGS.map((v) => ({ value: v, label: v === "auto" ? s.langAuto : v === "en" ? "English" : "简体中文" })) },
          ];
        }}
      />
    </ErrorBoundary>
  );
}
