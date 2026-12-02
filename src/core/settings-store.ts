/**
 * Typed access to Roam's extension settings with change notifications.
 *
 * Roam stores a value only after `settings.set` resolves, so a read right after a write
 * can return the old value: the store remembers what it wrote until Roam agrees.
 * Nothing is written on load — a default that was never stored keeps following
 * future default changes.
 *
 * Synced from roam-plugin-lab/shared — edit there, then run `npm run sync-core`.
 */
import type { ExtensionAPI } from "../types";

export interface SettingDef<T> {
  key: string;
  defaultValue: T;
  isValid: (value: unknown) => value is T;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Schema = Record<string, SettingDef<any>>;
export type ValueOf<D> = D extends SettingDef<infer T> ? T : never;

export const def = {
  bool: (key: string, defaultValue: boolean): SettingDef<boolean> => ({ key, defaultValue, isValid: (v): v is boolean => typeof v === "boolean" }),
  text: (key: string, defaultValue: string): SettingDef<string> => ({ key, defaultValue, isValid: (v): v is string => typeof v === "string" }),
  choice: <T extends string>(key: string, defaultValue: T, allowed: readonly T[]): SettingDef<T> => ({
    key,
    defaultValue,
    isValid: (v): v is T => typeof v === "string" && (allowed as readonly string[]).includes(v),
  }),
  number: (key: string, defaultValue: number, min: number, max: number): SettingDef<number> => ({
    key,
    defaultValue,
    isValid: (v): v is number => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max,
  }),
  json: <T>(key: string, defaultValue: T, guard: (v: unknown) => boolean): SettingDef<T> => ({ key, defaultValue, isValid: (v): v is T => guard(v) }),
};

export type Listener = (key: string) => void;

export class SettingsStore<S extends Schema> {
  private readonly pending = new Map<string, unknown>();
  private readonly listeners = new Set<Listener>();

  constructor(
    private readonly api: ExtensionAPI,
    readonly schema: S,
    private readonly label: string,
  ) {}

  /** Whether this user may write settings (false for non-admins of an admin-installed extension). */
  get canSet(): boolean {
    return this.api.settings.canSet !== false;
  }

  raw(key: string): unknown {
    const stored = this.api.settings.get(key) ?? null;
    if (!this.pending.has(key)) return stored;
    const written = this.pending.get(key);
    if (sameValue(stored, written)) this.pending.delete(key);
    return written;
  }

  get<N extends keyof S>(name: N): ValueOf<S[N]> {
    const setting = this.schema[name];
    const value = this.raw(setting.key);
    return (setting.isValid(value) ? value : setting.defaultValue) as ValueOf<S[N]>;
  }

  set<N extends keyof S>(name: N, value: ValueOf<S[N]> | null): void {
    this.setRaw(this.schema[name].key, value);
  }

  setRaw(key: string, value: unknown): void {
    const stored = value ?? null;
    this.pending.set(key, stored);
    void Promise.resolve(this.api.settings.set(key, stored)).catch((error) =>
      console.warn(`${this.label}: could not save setting "${key}": ${String(error)}`),
    );
    this.notify(key);
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify(key: string): void {
    for (const listener of [...this.listeners]) {
      try {
        listener(key);
      } catch (error) {
        console.warn(`${this.label}: settings listener failed for "${key}": ${String(error)}`);
      }
    }
  }
}

function sameValue(a: unknown, b: unknown): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}
