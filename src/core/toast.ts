/**
 * A small toast with optional action buttons (Undo, …), bottom-centre, one at a time.
 * Plain DOM so it works before React mounts; styled by `toastCss(prefix)`.
 *
 * Synced from roam-plugin-lab/shared — edit there, then run `npm run sync-core`.
 */
import type { Lifecycle } from "./lifecycle";

export interface ToastAction {
  label: string;
  run: () => void | Promise<void>;
}

export interface ToastOptions {
  message: string;
  actions?: ToastAction[];
  timeoutMs?: number;
  intent?: "info" | "success" | "warning" | "danger";
}

export class Toaster {
  private element: HTMLElement | null = null;
  private timer = 0;

  constructor(
    private readonly prefix: string,
    lifecycle: Lifecycle,
  ) {
    lifecycle.track("toaster", () => this.hide());
  }

  show({ message, actions = [], timeoutMs = 5000, intent = "info" }: ToastOptions): void {
    this.hide();
    const toast = document.createElement("div");
    toast.className = `${this.prefix}-toast ${this.prefix}-toast--${intent}`;
    toast.setAttribute("role", "status");
    toast.setAttribute("aria-live", "polite");
    const text = document.createElement("span");
    text.textContent = message;
    toast.appendChild(text);
    for (const action of actions) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `${this.prefix}-toast-action`;
      button.textContent = action.label;
      button.addEventListener("click", () => {
        this.hide();
        void Promise.resolve(action.run()).catch((error) => console.warn(`${action.label} failed: ${String(error)}`));
      });
      toast.appendChild(button);
    }
    document.body.appendChild(toast);
    this.element = toast;
    if (timeoutMs > 0) this.timer = window.setTimeout(() => this.hide(), timeoutMs);
  }

  hide(): void {
    window.clearTimeout(this.timer);
    this.element?.remove();
    this.element = null;
  }

  get visible(): HTMLElement | null {
    return this.element;
  }
}

export function toastCss(prefix: string): string {
  return `
.${prefix}-toast { position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%); z-index: 30; display: flex; align-items: center; gap: 10px; max-width: min(640px, calc(100vw - 32px)); padding: 9px 14px; border-radius: 8px; background: #1c2127; color: #f6f7f9; font-size: 13px; line-height: 1.4; box-shadow: 0 6px 24px rgba(0,0,0,.28); }
.${prefix}-toast--success { border-left: 3px solid #32a467; }
.${prefix}-toast--warning { border-left: 3px solid #ec9a3c; }
.${prefix}-toast--danger { border-left: 3px solid #e76a6e; }
.${prefix}-toast-action { border: 0; background: rgba(255,255,255,.14); color: #fff; border-radius: 5px; padding: 3px 9px; font-size: 12px; font-weight: 600; cursor: pointer; }
.${prefix}-toast-action:hover { background: rgba(255,255,255,.24); }
`;
}
