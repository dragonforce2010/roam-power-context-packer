/**
 * A declarative settings tab rendered inside Roam's (always dark) Settings dialog.
 * Rows read and write through the typed SettingsStore, so defaults that were never
 * stored are shown correctly (native switch rows would show them as "off").
 *
 * Synced from roam-plugin-lab/shared — edit there, then run `npm run sync-core`.
 */
import { HTMLSelect, InputGroup, Switch, TextArea } from "@blueprintjs/core";
import React from "react";
import type { Schema, SettingsStore } from "../core/settings-store";

export type FieldSpec<S extends Schema> =
  | { kind: "switch"; name: keyof S & string; label: string; description?: string }
  | { kind: "select"; name: keyof S & string; label: string; options: { value: string; label: string }[]; description?: string }
  | { kind: "text"; name: keyof S & string; label: string; placeholder?: string; description?: string }
  | { kind: "textarea"; name: keyof S & string; label: string; placeholder?: string; description?: string; rows?: number }
  | { kind: "number"; name: keyof S & string; label: string; min: number; max: number; step?: number; description?: string }
  | { kind: "custom"; label: string; description?: string; render: () => React.ReactNode }
  | { kind: "heading"; label: string };

/** Re-renders the component whenever any setting changes. */
export function useStoreVersion<S extends Schema>(store: SettingsStore<S>): number {
  const [version, setVersion] = React.useState(0);
  React.useEffect(() => store.subscribe(() => setVersion((v) => v + 1)), [store]);
  return version;
}

function TextField({ value, placeholder, rows, onCommit, multiline }: { value: string; placeholder?: string; rows?: number; multiline?: boolean; onCommit: (value: string) => void }) {
  const [draft, setDraft] = React.useState(value);
  React.useEffect(() => setDraft(value), [value]);
  if (multiline)
    return (
      <TextArea
        value={draft}
        rows={rows ?? 3}
        fill
        placeholder={placeholder}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) onCommit(draft);
        }}
        aria-label={placeholder}
      />
    );
  return (
    <InputGroup
      value={draft}
      placeholder={placeholder}
      small
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => onCommit(draft)}
      onKeyDown={(event) => {
        if (event.key === "Enter") onCommit(draft);
      }}
    />
  );
}

export function SettingsPanel<S extends Schema>({ store, prefix, intro, fields }: { store: SettingsStore<S>; prefix: string; intro?: React.ReactNode; fields: () => FieldSpec<S>[] }) {
  useStoreVersion(store);
  const set = (name: keyof S & string, value: unknown) => store.set(name, value as never);
  return (
    <div className={`${prefix}-settings`}>
      {intro && <p className={`${prefix}-settings-intro`}>{intro}</p>}
      {fields().map((field, index) => {
        if (field.kind === "heading")
          return (
            <h4 key={index} className={`${prefix}-settings-heading`}>
              {field.label}
            </h4>
          );
        const control = (() => {
          switch (field.kind) {
            case "switch":
              return <Switch checked={Boolean(store.get(field.name))} label={field.label} onChange={(event) => set(field.name, event.target.checked)} />;
            case "select":
              return <HTMLSelect value={String(store.get(field.name))} options={field.options} onChange={(event) => set(field.name, event.target.value)} aria-label={field.label} />;
            case "text":
              return <TextField value={String(store.get(field.name))} placeholder={field.placeholder} onCommit={(value) => set(field.name, value)} />;
            case "textarea":
              return <TextField multiline rows={field.rows} value={String(store.get(field.name))} placeholder={field.placeholder} onCommit={(value) => set(field.name, value)} />;
            case "number":
              return (
                <InputGroup
                  type="number"
                  small
                  value={String(store.get(field.name))}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    if (Number.isFinite(value) && value >= field.min && value <= field.max) set(field.name, value);
                  }}
                />
              );
            case "custom":
              return field.render();
          }
        })();
        return (
          <div key={index} className={`${prefix}-settings-row`}>
            {field.kind !== "switch" && <div className={`${prefix}-settings-label`}>{field.label}</div>}
            <div className={`${prefix}-settings-control`}>{control}</div>
            {field.description && <div className={`${prefix}-settings-help`}>{field.description}</div>}
          </div>
        );
      })}
    </div>
  );
}

/** Styles for the settings tab; Roam's Settings dialog is always dark (#202b33 / #e1e8ed). */
export function settingsCss(prefix: string): string {
  return `
.${prefix}-settings { color: #e1e8ed; font-size: 13px; line-height: 1.45; padding: 4px 2px 12px; max-width: 640px; }
.${prefix}-settings-intro { color: #a7b6c2; margin: 0 0 14px; }
.${prefix}-settings-heading { color: #f5f8fa; font-size: 13px; font-weight: 600; margin: 18px 0 8px; text-transform: uppercase; letter-spacing: .04em; }
.${prefix}-settings-row { margin: 0 0 12px; }
.${prefix}-settings-label { color: #f5f8fa; font-weight: 600; margin-bottom: 4px; }
.${prefix}-settings-help { color: #a7b6c2; font-size: 12px; margin-top: 3px; }
.${prefix}-settings .bp3-control { color: #f5f8fa; margin-bottom: 0; }
.${prefix}-settings .bp3-input, .${prefix}-settings textarea { background: #30404d; color: #f5f8fa; box-shadow: inset 0 0 0 1px rgba(16,22,26,.6); }
.${prefix}-settings .bp3-html-select select { background: #394b59; color: #f5f8fa; }
.${prefix}-settings .bp3-button:not(.bp3-intent-primary):not(.bp3-intent-danger) { background: #394b59; color: #f5f8fa; box-shadow: none; }
`;
}
