/**
 * Every React tree the extension mounts — including components Roam renders inside its
 * own tree (main-window views) — is wrapped in this boundary. A render error then shows a
 * small notice instead of taking the whole Roam app down (seen in Roam: one missing
 * Blueprint component crashed the app).
 *
 * Synced from roam-plugin-lab/shared — edit there, then run `npm run sync-core`.
 */
import React from "react";

interface Props {
  name: string;
  children?: React.ReactNode;
}

export class ErrorBoundary extends React.Component<Props, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.warn(`${this.props.name}: a component failed to render: ${error.message}`);
  }

  render() {
    if (this.state.error)
      return (
        <div role="alert" style={{ padding: "8px 12px", margin: "8px 0", borderRadius: 6, background: "rgba(231,106,110,.12)", color: "inherit", fontSize: 13 }}>
          {this.props.name}: something went wrong ({this.state.error.message}). Reload Roam to try again.
        </div>
      );
    return this.props.children ?? null;
  }
}
