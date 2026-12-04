import { Component, type ReactNode } from "react";
import { Button } from "./ui";

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.error("UI error", e); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="grid h-full place-items-center p-6 text-center">
        <div className="max-w-sm space-y-3"><div className="text-4xl">🪔</div><h1 className="text-xl font-bold">Something went wrong</h1>
          <p className="text-sm text-muted">Guruji ran into a problem showing this page. Your chats are safe.</p>
          <Button onClick={() => window.location.assign("/chat")}>Reload Guruji</Button></div>
      </div>
    );
  }
}
