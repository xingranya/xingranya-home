import React from 'react';
import { RefreshCw, Home } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  isChunkError: boolean;
}

function detectChunkError(error: unknown): boolean {
  const message = error instanceof Error ? `${error.name} ${error.message}` : String(error || '');
  return (
    message.includes('ChunkLoadError') ||
    message.includes('Loading chunk') ||
    message.includes('Failed to fetch dynamically imported module') ||
    message.includes('Importing a module script failed')
  );
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, isChunkError: false };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      isChunkError: detectChunkError(error),
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('页面渲染异常:', error, info.componentStack);
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  private handleGoHome = (): void => {
    this.setState({ hasError: false, isChunkError: false });
    window.location.assign('/');
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex-1 flex items-center justify-center px-4 py-16">
        <div
          role="alert"
          className="paper-card w-full max-w-md p-6 sm:p-8 text-center space-y-5 font-sans"
        >
          <div className="space-y-2">
            <h1 className="font-serif text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100">
              {this.state.isChunkError ? '页面资源已更新' : '页面暂时无法显示'}
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {this.state.isChunkError
                ? '站点刚发布了新版本，刷新即可加载最新内容。'
                : '渲染过程中遇到了一点问题，请刷新重试或返回首页。'}
            </p>
          </div>

          <div className="flex items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center gap-1.5 rounded-sm bg-sakura-700 hover:bg-sakura-800 dark:bg-sakura-300 dark:hover:bg-sakura-200 px-4 py-2 text-xs font-medium text-white dark:text-slate-950 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>刷新页面</span>
            </button>
            <button
              type="button"
              onClick={this.handleGoHome}
              className="inline-flex items-center justify-center gap-1.5 rounded-sm border border-slate-200/80 dark:border-[var(--border-paper)] bg-white/80 dark:bg-[#241b2a]/80 hover:bg-slate-50 dark:hover:bg-[#312235] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" aria-hidden="true" />
              <span>返回首页</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
