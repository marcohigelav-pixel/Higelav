import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error) {
    console.error('App ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen app-canvas flex items-center justify-center p-6">
          <div className="app-surface rounded-3xl p-6 max-w-md w-full space-y-3 text-center">
            <h1 className="text-xl font-bold title-cyan">Algo deu errado</h1>
            <p className="text-sm text-subtle">
              Ocorreu um erro inesperado ao comunicar com o servidor. Recarregue a página para tentar novamente.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[46px] px-6 rounded-2xl bg-[#02AAFE] text-white font-bold text-sm"
            >
              Recarregar
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
