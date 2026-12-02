/**
 * Registers palette, slash and context-menu commands and tracks their removal.
 * Roam removes palette/slash commands on unload by itself; context-menu entries added
 * through `roamAlphaAPI.ui.*ContextMenu` are not, so every entry is tracked.
 *
 * Synced from roam-plugin-lab/shared — edit there, then run `npm run sync-core`.
 */
import type { Lifecycle } from "./lifecycle";
import type { ExtensionAPI, SlashContext } from "../types";

export interface PaletteCommand {
  label: string;
  run: () => void | Promise<void>;
}

export interface SlashEntry {
  label: string;
  run: (context: SlashContext) => string | null | void;
}

export interface MenuEntry<C> {
  label: string;
  run: (context: C) => void | Promise<void>;
  when?: (context: C) => boolean;
}

function guarded<A extends unknown[]>(label: string, run: (...args: A) => unknown) {
  return (...args: A) => {
    try {
      const result = run(...args);
      if (result instanceof Promise) result.catch((error) => console.warn(`${label} failed: ${String(error)}`));
    } catch (error) {
      console.warn(`${label} failed: ${String(error)}`);
    }
  };
}

export function registerPalette(api: ExtensionAPI, lifecycle: Lifecycle, commands: PaletteCommand[]): void {
  const palette = api.ui?.commandPalette;
  if (!palette) return;
  for (const command of commands) {
    void palette.addCommand({ label: command.label, callback: guarded(command.label, command.run) });
    lifecycle.track(`command ${command.label}`, () => void palette.removeCommand({ label: command.label }));
  }
}

export function registerSlash(api: ExtensionAPI, lifecycle: Lifecycle, entries: SlashEntry[]): void {
  const slash = api.ui?.slashCommand;
  if (!slash) return;
  for (const entry of entries) {
    slash.addCommand({
      label: entry.label,
      callback: (context) => {
        try {
          return entry.run(context) ?? null;
        } catch (error) {
          console.warn(`${entry.label} failed: ${String(error)}`);
          return null;
        }
      },
    });
    lifecycle.track(`slash ${entry.label}`, () => void slash.removeCommand({ label: entry.label }));
  }
}

type MenuName = "blockContextMenu" | "msContextMenu" | "pageContextMenu";

function registerMenu<C>(name: MenuName, lifecycle: Lifecycle, entries: MenuEntry<C>[]): void {
  const menu = window.roamAlphaAPI?.ui?.[name] as RoamMenu<C> | undefined;
  if (!menu) return;
  for (const entry of entries) {
    menu.addCommand({
      label: entry.label,
      callback: guarded(entry.label, entry.run),
      ...(entry.when
        ? {
            "display-conditional": (context: C) => {
              try {
                return entry.when!(context);
              } catch {
                return false;
              }
            },
          }
        : {}),
    });
    lifecycle.track(`${name} ${entry.label}`, () => void menu.removeCommand({ label: entry.label }));
  }
}

export const registerBlockMenu = (lifecycle: Lifecycle, entries: MenuEntry<RoamBlockContext>[]) => registerMenu("blockContextMenu", lifecycle, entries);
export const registerMultiSelectMenu = (lifecycle: Lifecycle, entries: MenuEntry<Record<string, unknown>>[]) => registerMenu("msContextMenu", lifecycle, entries);
export const registerPageMenu = (lifecycle: Lifecycle, entries: MenuEntry<{ "page-uid": string; "page-title": string }>[]) => registerMenu("pageContextMenu", lifecycle, entries);

/** Registers AI tools through `extensionAPI.ai` (experimental); silently skipped when absent. */
export function registerAiTools(api: ExtensionAPI, lifecycle: Lifecycle, tools: Parameters<NonNullable<ExtensionAPI["ai"]>["addTool"]>[0][]): number {
  const ai = api.ai;
  if (!ai?.addTool) return 0;
  let added = 0;
  for (const tool of tools) {
    try {
      ai.addTool(tool);
      added++;
      lifecycle.track(`ai tool ${tool.name}`, () => void ai.removeTool({ name: tool.name }));
    } catch (error) {
      console.warn(`AI tool ${tool.name} not registered: ${String(error)}`);
    }
  }
  return added;
}
