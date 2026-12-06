import { Component, ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly = 'Der opstod en uventet fejl i appen.';
    if (error.message.includes('Missing or insufficient permissions')) {
      friendly = 'Du mangler rettigheder til denne handling i databasen. Prøv at logge ind igen.';
    } else if (error.message.includes('Quota exceeded')) {
      friendly = 'Den daglige databasekvote er nået. Prøv igen i morgen.';
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F6F2] text-[#181715] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E4E0D8] rounded-2xl p-8 space-y-4 text-center">
            <h1 className="font-editorial text-2xl font-semibold text-[#181715]">
              Noget gik galt
            </h1>
            <p className="text-sm text-[#57524B] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-5 rounded-xl bg-[#B45309] text-white text-sm font-medium hover:bg-[#92400E] transition-colors"
            >
              Genindlæs Humlelog
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
