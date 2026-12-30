/**
 * AI Context Packer — Roam Depot entry point.
 */
import React from "react";
import { registerAiTools, registerBlockMenu, registerMultiSelectMenu, registerPageMenu, registerPalette } from "./core/commands";
import { copyText, mountReact } from "./core/dom";
import { roamGraph } from "./core/graph";
import { fill, resolveLanguage } from "./core/i18n";
import { startInstance, stopInstance } from "./core/lifecycle";
import { SettingsStore } from "./core/settings-store";
import { StyleSlots } from "./core/style-slots";
import { Toaster, toastCss } from "./core/toast";
import { pack, type Format, type Source } from "./pack";
import { optionsFrom, SCHEMA } from "./settings";
import { STRINGS } from "./strings";
import { formatTokens } from "./tokens";
import type { OnloadArgs } from "./types";
import { PackerDialog, type DialogController } from "./ui/PackerDialog";
import { settingsCss } from "./ui/settings-panel";
import { SettingsTab } from "./ui/SettingsTab";
import css from "./ui/styles.css";

export const VERSION = "1.0.3";
const INSTANCE = "__roamContextPacker";
const API_NAME = "roamContextPacker";
const TOOL_MAX_CHARS = 40_000;

/** Selected blocks without the ones whose ancestor is also selected (the subtree comes along). */
export function topLevelSelection(uids: string[], ancestors: (uid: string) => string[]): string[] {
  const set = new Set(uids);
  return uids.filter((uid) => !ancestors(uid).some((a) => set.has(a)));
}

function onload({ extensionAPI }: OnloadArgs) {
  const lifecycle = startInstance(INSTANCE, "AI Context Packer");
  const slots = new StyleSlots("acp");
  lifecycle.track("style slots", () => slots.removeAll());
  slots.set("ui", css + toastCss("acp") + settingsCss("acp"));

  const store = new SettingsStore(extensionAPI, SCHEMA, "AI Context Packer");
  const graph = roamGraph();
  const toaster = new Toaster("acp", lifecycle);
  const t = () => STRINGS[resolveLanguage(store.get("language"))];

  const copy = async (text: string, tokens: number, blocks: number, redacted: number) => {
    const s = t();
    if (!text.trim()) {
      toaster.show({ message: s.emptyPack, intent: "warning" });
      return false;
    }
    const ok = await copyText(text);
    toaster.show(
      ok
        ? { message: fill(s.copied, { tokens: formatTokens(tokens), blocks, redacted: redacted ? fill(s.redactedNote, { n: redacted }) : "" }), intent: "success" }
        : { message: s.copyFailed, intent: "danger" },
    );
    return ok;
  };
  const quickCopy = async (sources: Source[]) => {
    if (!sources.length) {
      toaster.show({ message: t().nothingFocused, intent: "warning" });
      return null;
    }
    const result = pack(graph, sources, optionsFrom(store));
    await copy(result.text, result.tokens, result.blocks, result.redacted);
    return result;
  };
  const selection = (context?: Record<string, unknown>): Source[] => {
    const ui = window.roamAlphaAPI?.ui;
    // Roam clears the selection when a multi-select menu entry is clicked and passes the blocks in the context instead (seen in Roam).
    const passed = Array.isArray(context?.blocks) ? (context.blocks as { "block-uid": string }[]) : [];
    const uids = [...(passed.length ? passed : (ui?.multiselect?.getSelected() ?? [])).map((s) => s["block-uid"]), ...(ui?.individualMultiselect?.getSelectedUids() ?? [])];
    return topLevelSelection([...new Set(uids)], (uid) => graph.ancestors(uid)).map((uid) => ({ uid }));
  };
  const currentView = async (): Promise<Source[]> => {
    const uid = await window.roamAlphaAPI?.ui.mainWindow.getOpenPageOrBlockUid();
    return uid ? [{ uid }] : [];
  };

  let dialog: DialogController | null = null;
  const host = document.body.appendChild(document.createElement("div"));
  mountReact(
    lifecycle,
    "dialog",
    host,
    React.createElement(PackerDialog, { graph, store, t, copy: (text, tokens, blocks, redacted) => void copy(text, tokens, blocks, redacted), register: (controller) => (dialog = controller) }),
    "data-acp-root",
  );
  const openDialog = async (sources?: Source[]) => dialog?.open(sources ?? [...selection(), ...(await currentView())]);

  registerPalette(extensionAPI, lifecycle, [
    { label: "AI Context Packer: Open packer", run: () => openDialog() },
    { label: "AI Context Packer: Copy current page as AI context", run: async () => void (await quickCopy(await currentView())) },
    { label: "AI Context Packer: Copy selected blocks as AI context", run: async () => void (await quickCopy(selection())) },
  ]);
  registerBlockMenu(lifecycle, [
    { label: "AI Context Packer: Copy as AI context", run: async (context) => void (await quickCopy([{ uid: context["block-uid"] }])) },
    { label: "AI Context Packer: Open in packer", run: (context) => openDialog([{ uid: context["block-uid"] }]) },
  ]);
  registerMultiSelectMenu(lifecycle, [{ label: "AI Context Packer: Copy selection as AI context", run: async (context) => void (await quickCopy(selection(context))) }]);
  registerPageMenu(lifecycle, [{ label: "AI Context Packer: Copy page as AI context", run: async (context) => void (await quickCopy([{ uid: context["page-uid"] }])) }]);

  const resolveUid = (args: Record<string, unknown>): string | null => {
    if (typeof args.uid === "string" && args.uid) return args.uid;
    if (typeof args.title === "string" && args.title) return graph.pageUidByTitle(args.title);
    return null;
  };
  const toolOptions = (args: Record<string, unknown>) => ({
    ...optionsFrom(store),
    format: (["markdown", "xml", "json"].includes(String(args.format)) ? args.format : "markdown") as Format,
    maxDepth: typeof args.maxDepth === "number" ? Math.max(1, Math.min(50, args.maxDepth)) : optionsFrom(store).maxDepth,
    backlinks: 0,
    prompt: "",
    autoTrim: false,
  });
  registerAiTools(extensionAPI, lifecycle, [
    {
      name: "get_visible_outline",
      description:
        "Returns a Roam page or block as an outline that respects the user's folding: collapsed subtrees are summarised as '(n folded blocks)', so you see the structure the user keeps open. Block references are resolved. Blocks the user marked private are redacted. Pass `uid` or a page `title`.",
      scope: "read",
      inputSchema: {
        type: "object",
        properties: { uid: { type: "string" }, title: { type: "string" }, maxDepth: { type: "number" }, format: { type: "string", enum: ["markdown", "xml", "json"] } },
      },
      handler: (args) => {
        const uid = resolveUid(args);
        if (!uid) throw new Error("Pass the uid of a block or page, or the title of an existing page.");
        const result = pack(graph, [{ uid }], toolOptions(args), TOOL_MAX_CHARS);
        return { outline: result.text, tokens: result.tokens, folded: result.folded, redacted: result.redacted, truncated: result.truncated };
      },
    },
    {
      name: "pack_context",
      description: "Packs several Roam pages/blocks (by uid) into one clean context document with the same folding and redaction rules as get_visible_outline. Each block appears once.",
      scope: "read",
      inputSchema: { type: "object", properties: { uids: { type: "array", items: { type: "string" } }, format: { type: "string", enum: ["markdown", "xml", "json"] } }, required: ["uids"] },
      handler: (args) => {
        const uids = Array.isArray(args.uids) ? args.uids.filter((x): x is string => typeof x === "string").slice(0, 50) : [];
        if (!uids.length) throw new Error("Pass at least one uid.");
        const result = pack(graph, uids.map((uid) => ({ uid })), toolOptions(args), TOOL_MAX_CHARS);
        return { context: result.text, tokens: result.tokens, folded: result.folded, redacted: result.redacted, truncated: result.truncated };
      },
    },
  ]);

  void extensionAPI.settings.panel?.create({
    tabTitle: "Roam Power AI Context Packer",
    settings: [{ id: "acp-panel", name: "Roam Power AI Context Packer", action: { type: "reactComponent", component: () => React.createElement(SettingsTab, { store, t }) } }],
  });

  const publicApi = {
    version: VERSION,
    pack: (uids: string[], overrides: Record<string, unknown> = {}) => pack(graph, uids.map((uid) => ({ uid })), { ...optionsFrom(store), ...overrides }),
    open: (uids?: string[]) => openDialog(uids?.map((uid) => ({ uid }))),
    copy: (uids: string[]) => quickCopy(uids.map((uid) => ({ uid }))),
  };
  (window as unknown as Record<string, unknown>)[API_NAME] = publicApi;
  lifecycle.track("public api", () => delete (window as unknown as Record<string, unknown>)[API_NAME]);
}

function onunload() {
  stopInstance(INSTANCE);
}

export default { onload, onunload };
