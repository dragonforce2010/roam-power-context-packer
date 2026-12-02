/**
 * Every stylesheet lives in one named slot: `<style id="<prefix>-<name>" data-<prefix>-style>`.
 * Setting empty text removes the slot, so an unused feature adds no rule to the page.
 *
 * Synced from roam-plugin-lab/shared — edit there, then run `npm run sync-core`.
 */
export class StyleSlots {
  readonly attribute: string;

  constructor(private readonly prefix: string) {
    this.attribute = `data-${prefix}-style`;
  }

  id(name: string): string {
    return `${this.prefix}-${name}`;
  }

  set(name: string, css: string): void {
    const id = this.id(name);
    let style = document.getElementById(id);
    if (!css) {
      style?.remove();
      return;
    }
    if (!style) {
      style = document.createElement("style");
      style.id = id;
      style.setAttribute(this.attribute, "");
      document.head.appendChild(style);
    }
    if (style.textContent !== css) style.textContent = css;
  }

  remove(name: string): void {
    document.getElementById(this.id(name))?.remove();
  }

  removeAll(): void {
    document.querySelectorAll(`style[${this.attribute}]`).forEach((style) => style.remove());
  }

  names(): string[] {
    return [...document.querySelectorAll(`style[${this.attribute}]`)].map((style) => style.id.slice(this.prefix.length + 1));
  }
}
