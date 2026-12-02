/**
 * DOM helpers: React mounts, observers, listeners and the top-bar slot, each tracked
 * on the lifecycle so unload leaves nothing behind.
 *
 * Synced from roam-plugin-lab/shared — edit there, then run `npm run sync-core`.
 */
import React from "react";
import ReactDOM from "react-dom";
import type { Lifecycle } from "./lifecycle";
import { ErrorBoundary } from "../ui/error-boundary";

/** Renders `element` into `container` and unmounts + removes the container on dispose. */
export function mountReact(lifecycle: Lifecycle, name: string, container: HTMLElement, element: React.ReactElement, rootAttribute: string): () => void {
  container.setAttribute(rootAttribute, name);
  ReactDOM.render(React.createElement(ErrorBoundary, { name }, element), container);
  let unmounted = false;
  const unmount = () => {
    if (unmounted) return;
    unmounted = true;
    ReactDOM.unmountComponentAtNode(container);
    container.remove();
  };
  lifecycle.track(`mount ${name}`, unmount);
  return unmount;
}

export function listen<K extends keyof WindowEventMap>(lifecycle: Lifecycle, target: Window, type: K, handler: (event: WindowEventMap[K]) => void, options?: AddEventListenerOptions): void;
export function listen<K extends keyof DocumentEventMap>(lifecycle: Lifecycle, target: Document, type: K, handler: (event: DocumentEventMap[K]) => void, options?: AddEventListenerOptions): void;
export function listen(lifecycle: Lifecycle, target: EventTarget, type: string, handler: (event: Event) => void, options?: AddEventListenerOptions): void {
  target.addEventListener(type, handler, options);
  lifecycle.track(`listener ${type}`, () => target.removeEventListener(type, handler, options));
}

export function observe(lifecycle: Lifecycle, target: Node, options: MutationObserverInit, callback: (records: MutationRecord[]) => void): MutationObserver {
  const observer = new MutationObserver(callback);
  observer.observe(target, options);
  lifecycle.track("mutation observer", () => observer.disconnect());
  return observer;
}

export function interval(lifecycle: Lifecycle, ms: number, callback: () => void): void {
  const id = window.setInterval(callback, ms);
  lifecycle.track("interval", () => window.clearInterval(id));
}

/** Calls `callback` (debounced) whenever Roam's main view may have changed: route changes and DOM updates. */
export function onViewChange(lifecycle: Lifecycle, callback: () => void, debounceMs = 120): () => void {
  let timer = 0;
  const schedule = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(callback, debounceMs);
  };
  listen(lifecycle, window, "hashchange", schedule);
  lifecycle.track("view-change timer", () => window.clearTimeout(timer));
  return schedule;
}

/**
 * Keeps one container in Roam's top bar: Roam re-renders the bar now and then, so the
 * container is re-inserted when it disappears. Returns the (stable) container element.
 */
export function topbarSlot(lifecycle: Lifecycle, className: string, order: number, mount: (container: HTMLElement) => void): void {
  const container = document.createElement("div");
  container.className = `${className}`;
  container.style.display = "inline-flex";
  container.style.alignItems = "center";
  container.dataset.order = String(order);
  let mounted = false;
  const place = () => {
    const bar = document.querySelector(".rm-topbar");
    if (!bar) return;
    if (container.parentElement === bar) return;
    const sync = bar.querySelector(".rm-topbar__sync");
    const anchor = bar.querySelector(".rm-find-or-create-wrapper");
    if (anchor?.parentElement === bar) anchor.insertAdjacentElement("afterend", container);
    else if (sync?.parentElement === bar) bar.insertBefore(container, sync);
    else bar.appendChild(container);
    if (!mounted) {
      mounted = true;
      mount(container);
    }
  };
  place();
  observe(lifecycle, document.body, { childList: true, subtree: true }, () => {
    if (!container.isConnected) place();
  });
  lifecycle.track("topbar slot", () => container.remove());
}

/** True when Roam currently shows a dark UI (Blueprint dark class or a dark page background). */
export function isDarkUi(): boolean {
  const html = document.documentElement;
  if (html.classList.contains("bp3-dark") || document.body.classList.contains("bp3-dark")) return true;
  const surface = document.querySelector(".roam-body .roam-app") ?? document.querySelector(".roam-body") ?? document.body;
  const color = getComputedStyle(surface).backgroundColor;
  const match = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/.exec(color);
  if (!match || match[4] === "0") return false;
  const [r, g, b] = [Number(match[1]), Number(match[2]), Number(match[3])];
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.45;
}

/** True while the user is typing somewhere: inputs, Roam's block editor, IME composition. */
export function isTypingTarget(event: KeyboardEvent): boolean {
  if (event.isComposing || event.keyCode === 229) return true;
  const target = (event.target as HTMLElement | null) ?? document.activeElement;
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

/**
 * Opens a page or block in the main window from inside a registered main-window component. Roam
 * changes the route but keeps rendering the open component (seen in Roam), so close it first;
 * closeComponent is a no-op when no component is open.
 */
export async function openInMainWindow(target: { page: { uid?: string; title?: string } } | { block: { uid: string } }): Promise<void> {
  const main = window.roamAlphaAPI?.ui.mainWindow;
  if (!main) return;
  main.closeComponent?.();
  await ("block" in target ? main.openBlock(target) : main.openPage(target));
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok: boolean;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}
