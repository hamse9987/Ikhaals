import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { SCHOOL_LOGO_PATH, SCHOOL_NAME } from '../types';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      let parsedMsg = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string; path?: string };
        if (parsed.error) {
          parsedMsg = `${parsed.error}${parsed.path ? ` (${parsed.operationType || 'op'} on ${parsed.path})` : ''}`;
        }
      } catch {
        // Keep plain string message
      }

      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
            <div className="flex items-center gap-3">
              <img
                src={SCHOOL_LOGO_PATH}
                alt={SCHOOL_NAME}
                className="h-12 w-12 rounded-full border border-slate-200 object-cover"
              />
              <div>
                <h1 className="text-lg font-bold text-[#092D56]">{SCHOOL_NAME}</h1>
                <p className="text-xs text-slate-500">System Safeguard Notice</p>
              </div>
            </div>
            <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#F7941D]" />
              <div className="min-w-0 break-words">
                <p className="font-semibold">Operation Could Not Complete</p>
                <p className="mt-1 text-xs text-amber-800">{parsedMsg}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#092D56] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0F3E73]"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Reload Application</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
