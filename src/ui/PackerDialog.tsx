import { Button, Callout, Classes, Dialog, HTMLSelect, InputGroup, Switch } from "@blueprintjs/core";
import React from "react";
import type { Graph } from "../core/graph";
import { fill } from "../core/i18n";
import type { SettingsStore } from "../core/settings-store";
import { invalidPatterns, pack, type Source } from "../pack";
import { FOLDS, FORMATS, optionsFrom, type Settings } from "../settings";
import type { Strings } from "../strings";
import { formatTokens } from "../tokens";
import { useStoreVersion } from "./settings-panel";

export interface DialogController {
  open(sources: Source[]): void;
}

const BUDGETS = [8000, 32000, 128000, 200000, 1000000];

function label(graph: Graph, uid: string): { title: string; kind: string } {
  const title = graph.pageTitle(uid);
  if (title !== null) return { title, kind: "page" };
  const block = graph.block(uid);
  return { title: (block?.string ?? uid).slice(0, 70), kind: block?.pageTitle ?? "block" };
}

function PageAdder({ graph, t, onAdd }: { graph: Graph; t: Strings; onAdd: (uid: string) => void }) {
  const [query, setQuery] = React.useState("");
  const pages = React.useMemo(() => graph.allPages(), [graph]);
  const q = query.trim().toLowerCase();
  const matches = q ? pages.filter((p) => p.title.toLowerCase().includes(q)).sort((a, b) => a.title.length - b.title.length).slice(0, 6) : [];
  return (
    <div className="acp-adder">
      <InputGroup small leftIcon="search" placeholder={t.addPage} value={query} onChange={(event) => setQuery(event.target.value)} aria-label={t.addPage} />
      {matches.length > 0 && (
        <ul className="acp-suggestions">
          {matches.map((page) => (
            <li
              key={page.uid}
              onClick={() => {
                onAdd(page.uid);
                setQuery("");
              }}
            >
              {page.title}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function PackerDialog({ graph, store, t, copy, register }: { graph: Graph; store: SettingsStore<Settings>; t: () => Strings; copy: (text: string, tokens: number, blocks: number, redacted: number) => void; register: (controller: DialogController) => void }) {
  useStoreVersion(store);
  const [isOpen, setOpen] = React.useState(false);
  const [sources, setSources] = React.useState<Source[]>([]);
  React.useEffect(() => {
    register({
      open: (initial) => {
        setSources(initial);
        setOpen(true);
      },
    });
  }, [register]);
  const s = t();
  const options = optionsFrom(store);
  const optionsKey = JSON.stringify(options);
  const result = React.useMemo(() => (isOpen ? pack(graph, sources, JSON.parse(optionsKey) as typeof options) : null), [isOpen, graph, sources, optionsKey]);
  const ratio = result ? Math.min(1, result.tokens / options.budget) : 0;
  const invalid = isOpen ? invalidPatterns(options.customRegex).length : 0;
  const over = result ? result.tokens > options.budget : false;
  const move = (index: number) => setSources((list) => (index <= 0 ? list : [...list.slice(0, index - 1), list[index], list[index - 1], ...list.slice(index + 1)]));

  return (
    <Dialog isOpen={isOpen} onClose={() => setOpen(false)} title={s.appName} icon="clipboard" className="acp-dialog" canOutsideClickClose>
      <div className={`${Classes.DIALOG_BODY} acp-body`}>
        <aside className="acp-side">
          <div className="acp-label">{s.sources}</div>
          {sources.length === 0 && <p className="acp-muted">{s.noSources}</p>}
          <ol className="acp-sources">
            {sources.map((source, index) => {
              const info = label(graph, source.uid);
              return (
                <li key={source.uid}>
                  <span className="acp-source-title" title={info.title}>
                    {info.title}
                  </span>
                  <span className="acp-source-kind">{info.kind}</span>
                  {index > 0 && <Button minimal small icon="arrow-up" aria-label={s.up} onClick={() => move(index)} />}
                  <Button minimal small icon="cross" aria-label={s.remove} onClick={() => setSources((list) => list.filter((x) => x.uid !== source.uid))} />
                </li>
              );
            })}
          </ol>
          <div className="acp-add-row">
            <Button
              small
              icon="document"
              text={s.addCurrent}
              onClick={() =>
                void window.roamAlphaAPI?.ui.mainWindow.getOpenPageOrBlockUid().then((uid) => {
                  if (uid) setSources((list) => (list.some((x) => x.uid === uid) ? list : [...list, { uid }]));
                })
              }
            />
          </div>
          <PageAdder graph={graph} t={s} onAdd={(uid) => setSources((list) => (list.some((x) => x.uid === uid) ? list : [...list, { uid }]))} />

          <div className="acp-options">
            <label className="acp-field">
              <span>{s.format}</span>
              <HTMLSelect value={options.format} onChange={(e) => store.set("format", e.target.value as (typeof FORMATS)[number])} options={FORMATS.map((f) => ({ value: f, label: f === "xml" ? "XML (Claude)" : f === "json" ? "JSON" : "Markdown" }))} aria-label={s.format} />
            </label>
            <label className="acp-field">
              <span>{s.folded}</span>
              <HTMLSelect value={store.get("fold")} onChange={(e) => store.set("fold", e.target.value as (typeof FOLDS)[number])} options={FOLDS.map((f) => ({ value: f, label: f === "placeholder" ? s.foldPlaceholder : f === "omit" ? s.foldOmit : s.foldAll }))} aria-label={s.folded} />
            </label>
            <label className="acp-field">
              <span>{s.backlinks}</span>
              <HTMLSelect value={String(options.backlinks)} onChange={(e) => store.set("backlinks", Number(e.target.value))} options={[0, 5, 10, 20, 50].map((n) => ({ value: String(n), label: String(n) }))} aria-label={s.backlinks} />
            </label>
            <label className="acp-field">
              <span>{s.budget}</span>
              <HTMLSelect value={String(options.budget)} onChange={(e) => store.set("budget", Number(e.target.value))} options={[...new Set([...BUDGETS, options.budget])].sort((a, b) => a - b).map((n) => ({ value: String(n), label: formatTokens(n) }))} aria-label={s.budget} />
            </label>
            <Switch checked={options.resolveRefs} label={s.resolveRefs} onChange={(e) => store.set("resolveRefs", e.target.checked)} />
            <Switch checked={options.keepLinks} label={s.keepLinks} onChange={(e) => store.set("keepLinks", e.target.checked)} />
            <Switch checked={options.includeUids} label={s.includeUids} onChange={(e) => store.set("includeUids", e.target.checked)} />
            <Switch checked={options.autoTrim} label={s.autoTrim} onChange={(e) => store.set("autoTrim", e.target.checked)} />
          </div>
        </aside>
        <section className="acp-main">
          <div className="acp-meter" aria-label={s.budget}>
            <div className={`acp-meter-bar${over ? " acp-meter-bar--over" : ratio > 0.8 ? " acp-meter-bar--warn" : ""}`} style={{ width: `${Math.max(2, ratio * 100)}%` }} />
          </div>
          <div className="acp-stats">
            {result && fill(s.stats, { tokens: formatTokens(result.tokens), blocks: result.blocks, redacted: result.redacted, folded: result.folded })}
            {over && <span className="acp-over"> · {s.overBudget}</span>}
            {invalid > 0 && <span className="acp-over"> · {fill(s.invalidIgnored, { n: invalid })}</span>}
            {result && result.trimmed.length > 0 && <span className="acp-muted"> · {result.trimmed.join("; ")}</span>}
          </div>
          <pre className="acp-preview" tabIndex={0}>
            {result?.text || s.emptyPack}
          </pre>
          <Callout className="acp-boundary" icon="info-sign">
            {s.boundary}
          </Callout>
        </section>
      </div>
      <div className={Classes.DIALOG_FOOTER}>
        <div className={Classes.DIALOG_FOOTER_ACTIONS}>
          <Button intent="primary" icon="duplicate" text={s.copy} disabled={!result?.text} onClick={() => result && copy(result.text, result.tokens, result.blocks, result.redacted)} />
        </div>
      </div>
    </Dialog>
  );
}
