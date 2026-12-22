import React, { Component, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    let message = error.message || 'An unexpected error occurred.';
    const lower = message.toLowerCase();
    if (
      lower.includes('dynamically imported module') ||
      lower.includes('loading chunk') ||
      lower.includes('network_timeout') ||
      lower.includes('failed to fetch')
    ) {
      return {
        hasError: true,
        message: 'कमजोर इन्टरनेट वा अपडेटको कारण पेज खुल्न ढिला भयो। कृपया पुनः प्रयास गर्नुहोस्। (Slow connection or new update detected — please tap Retry.)',
      };
    }
    try {
      const parsed = JSON.parse(message);
      if (parsed.error && parsed.operationType) {
        message = `Permission or database error (${parsed.operationType} on ${parsed.path ?? 'record'}): ${parsed.error}`;
      }
    } catch {
      // plain error message
    }
    return { hasError: true, message };
  }

  public componentDidCatch(error: Error) {
    console.error('Portal ErrorBoundary:', error);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8 text-center">
            <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 mb-2">
              Portal Encountered an Issue
            </h2>
            <p className="text-sm text-slate-600 mb-6 break-words">
              {this.state.message}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0f2744] text-white text-sm font-medium hover:bg-[#16365c] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Reload Portal
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
