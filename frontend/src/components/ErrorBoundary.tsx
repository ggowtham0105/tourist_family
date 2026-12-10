import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button, Card } from './ui';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error?.message || 'Unexpected rendering error' };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto max-w-xl px-4 py-20">
          <Card className="p-8 text-center">
            <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
            <h1 className="mt-3 text-2xl font-extrabold text-[#101B35]">Something went wrong</h1>
            <p className="mt-2 text-sm text-slate-600">{this.state.errorMessage}</p>
            <div className="mt-5 flex justify-center gap-3">
              <Button onClick={() => window.location.reload()}>Reload Page</Button>
            </div>
          </Card>
        </div>
      );
    }
    return this.props.children;
  }
}
