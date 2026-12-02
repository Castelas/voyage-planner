import { cn } from "@/lib/utils";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Component, ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-paper p-8">
          <div className="flex w-full max-w-2xl flex-col items-start gap-6">
            <AlertTriangle size={32} className="shrink-0 text-error" aria-hidden="true" />
            <h1 className="text-2xl">Algo deu errado.</h1>
            <pre className="w-full overflow-auto bg-paper-2 p-4 text-sm whitespace-break-spaces text-ink-3">
              {this.state.error?.stack}
            </pre>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className={cn(
                "inline-flex h-10 items-center gap-2 rounded-pill bg-signal px-5 text-sm font-semibold text-signal-ink",
                "transition-colors duration-(--dur-short) hover:bg-ink"
              )}
            >
              <RotateCcw size={16} aria-hidden="true" />
              Recarregar
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
