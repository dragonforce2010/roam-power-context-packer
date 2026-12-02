/**
 * The subset of Roam's extension API the lab extensions use.
 *
 * Synced from roam-plugin-lab/shared — edit there, then run `npm run sync-core`.
 */
export interface CommandPaletteCommand {
  label: string;
  callback: () => void;
  "disable-hotkey"?: boolean;
}

export interface SlashContext {
  "block-uid": string;
  "window-id": string;
  indexes?: [number, number];
}

export interface SlashCommand {
  label: string;
  callback: (context: SlashContext) => string | null | void;
  "display-conditional"?: (context: SlashContext) => boolean;
}

export interface PanelSetting {
  id: string;
  name: string;
  description?: string;
  action: { type: "reactComponent"; component: () => unknown };
}

export interface PanelConfig {
  tabTitle: string;
  settings: PanelSetting[];
}

export interface AiTool {
  name: string;
  description: string;
  scope?: "read" | "append" | "edit";
  inputSchema?: Record<string, unknown>;
  handler: (args: Record<string, unknown>, context?: { tokenUserUid?: string }) => unknown;
}

export interface ExtensionAPI {
  settings: {
    get: (key: string) => unknown;
    set: (key: string, value: unknown) => Promise<void> | void;
    canSet?: boolean;
    panel?: { create: (config: PanelConfig) => Promise<unknown> | void };
  };
  ui?: {
    commandPalette?: {
      addCommand: (command: CommandPaletteCommand) => Promise<unknown> | void;
      removeCommand: (command: { label: string }) => Promise<unknown> | void;
    };
    slashCommand?: {
      addCommand: (command: SlashCommand) => unknown;
      removeCommand: (command: { label: string }) => unknown;
    };
  };
  ai?: {
    addTool: (tool: AiTool) => unknown;
    removeTool: (tool: { name: string }) => unknown;
  };
}

export interface OnloadArgs {
  extensionAPI: ExtensionAPI;
  extension?: { version?: string };
}
