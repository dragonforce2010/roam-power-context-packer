/**
 * Every side effect of the extension (style slots, DOM mounts, listeners, observers,
 * commands, context-menu entries, globals) is tracked here and undone in reverse
 * order on dispose. A failing disposer never stops the others.
 *
 * Synced from roam-plugin-lab/shared — edit there, then run `npm run sync-core`.
 */
export type Disposer = () => void;

export class Lifecycle {
  private entries: { name: string; dispose: Disposer }[] = [];
  private disposed = false;

  constructor(private readonly label = "extension") {}

  track(name: string, dispose: Disposer): void {
    if (this.disposed) {
      runSafely(this.label, name, dispose);
      return;
    }
    this.entries.push({ name, dispose });
  }

  get isDisposed(): boolean {
    return this.disposed;
  }

  get size(): number {
    return this.entries.length;
  }

  /** Runs every disposer in reverse order and returns the errors it caught. */
  dispose(): Error[] {
    const errors: Error[] = [];
    this.disposed = true;
    for (const entry of this.entries.reverse()) {
      const error = runSafely(this.label, entry.name, entry.dispose);
      if (error) errors.push(error);
    }
    this.entries = [];
    return errors;
  }
}

function runSafely(label: string, name: string, dispose: Disposer): Error | null {
  try {
    dispose();
    return null;
  } catch (cause) {
    const error = new Error(`${label}: cleanup "${name}" failed: ${String(cause)}`);
    console.warn(error.message);
    return error;
  }
}

type InstanceHolder = Record<string, Lifecycle | undefined>;

/**
 * Roam loads an extension twice on startup (cache, then fresh). The previous
 * instance is found through a window key and disposed first, so the UI never mounts twice.
 */
export function startInstance(key: string, label = key): Lifecycle {
  const holder = window as unknown as InstanceHolder;
  holder[key]?.dispose();
  const lifecycle = new Lifecycle(label);
  holder[key] = lifecycle;
  return lifecycle;
}

export function stopInstance(key: string): Error[] {
  const holder = window as unknown as InstanceHolder;
  const lifecycle = holder[key];
  delete holder[key];
  return lifecycle?.dispose() ?? [];
}
