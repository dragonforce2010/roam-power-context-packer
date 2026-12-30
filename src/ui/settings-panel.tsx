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
  | { kind: "textarea"; name: keyof S & string; label: string; placeholder?: string; description?: string; rows?: number; validate?: (value: string) => string | null }
  | { kind: "number"; name: keyof S & string; label: string; min: number; max: number; step?: number; description?: string }
  | { kind: "custom"; label: string; description?: string; render: () => React.ReactNode }
  | { kind: "heading"; label: string };

/** Re-renders the component whenever any setting changes. */
export function useStoreVersion<S extends Schema>(store: SettingsStore<S>): number {
  const [version, setVersion] = React.useState(0);
  React.useEffect(() => store.subscribe(() => setVersion((v) => v + 1)), [store]);
  return version;
}

function TextField({ value, placeholder, onCommit }: { value: string; placeholder?: string; onCommit: (value: string) => void }) {
  const [draft, setDraft] = React.useState(value);
  React.useEffect(() => setDraft(value), [value]);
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

/** Saves when it loses focus, when the dialog closes and on Cmd/Ctrl+Enter; `validate` messages show while typing. */
function TextAreaField({ value, label, placeholder, rows, validate, prefix, onCommit }: { value: string; label: string; placeholder?: string; rows?: number; validate?: (value: string) => string | null; prefix: string; onCommit: (value: string) => void }) {
  const [draft, setDraft] = React.useState(value);
  React.useEffect(() => setDraft(value), [value]);
  const commit = () => {
    if (draft !== value) onCommit(draft);
  };
  const latest = React.useRef(commit);
  latest.current = commit;
  React.useEffect(() => () => latest.current(), []); // React fires no blur when Roam closes the settings dialog
  const problem = validate?.(draft) ?? null;
  return (
    <>
      <TextArea
        value={draft}
        rows={rows ?? 3}
        fill
        placeholder={placeholder}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) commit();
        }}
        aria-label={label}
      />
      {problem && (
        <div className={`${prefix}-settings-error`} role="alert">
          {problem}
        </div>
      )}
    </>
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
              return <TextAreaField prefix={prefix} label={field.label} rows={field.rows} validate={field.validate} value={String(store.get(field.name))} placeholder={field.placeholder} onCommit={(value) => set(field.name, value)} />;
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
.${prefix}-settings-error { color: #ffb3a7; font-size: 12px; margin-top: 6px; padding: 5px 9px; border-left: 3px solid #e76a6e; border-radius: 4px; background: rgba(231,106,110,.14); white-space: pre-line; overflow-wrap: anywhere; }
.${prefix}-settings .bp3-control { color: #f5f8fa; margin-bottom: 0; }
.${prefix}-settings .bp3-input, .${prefix}-settings textarea { background: #30404d; color: #f5f8fa; box-shadow: inset 0 0 0 1px rgba(16,22,26,.6); }
.${prefix}-settings .bp3-html-select select { background: #394b59; color: #f5f8fa; }
.${prefix}-settings .bp3-button:not(.bp3-intent-primary):not(.bp3-intent-danger) { background: #394b59; color: #f5f8fa; box-shadow: none; }
`;
}
