import React, { useMemo } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ExternalLink, X, ShieldAlert, Lock, Unlock } from 'lucide-react';

interface ExternalLinkModalProps {
  isOpen: boolean;
  url: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

export const ExternalLinkModal: React.FC<ExternalLinkModalProps> = ({
  isOpen,
  url,
  onClose,
  onConfirm,
}) => {
  const parsedUrl = useMemo(() => {
    if (!url) return null;
    try {
      const u = new URL(url);
      return {
        hostname: u.hostname,
        protocol: u.protocol.replace(':', ''),
        isHttps: u.protocol === 'https:',
        full: url,
      };
    } catch {
      return {
        hostname: url,
        protocol: 'unknown',
        isHttps: false,
        full: url,
      };
    }
  }, [url]);

  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="external-link-overlay fixed inset-0 bg-slate-900/40 dark:bg-black/60 backdrop-blur-sm z-[100]" />

        <Dialog.Content className="external-link-dialog fixed left-[50%] top-[50%] z-[100] w-[90%] max-w-[400px] translate-x-[-50%] translate-y-[-50%] rounded bg-white/95 dark:bg-[#17131e]/95 backdrop-blur-xl border border-slate-200/80 dark:border-[var(--border-paper)] shadow-[0_20px_50px_-10px_rgba(0,0,0,0.15),0_0_1px_rgba(0,0,0,0.1)] overflow-hidden font-sans outline-none">
          <div className="p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="shrink-0 w-8 h-8 rounded-sm bg-sakura-50 dark:bg-[#211a28] border border-sakura-200/60 dark:border-[var(--border-paper)] flex items-center justify-center text-amber-600 dark:text-amber-400">
                <ShieldAlert className="w-4 h-4" aria-hidden="true" />
              </div>

              <div className="flex-1 min-w-0">
                <Dialog.Title className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                  即将离开本站
                </Dialog.Title>

                <Dialog.Description className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  你正准备访问未受核验的第三方站点，请注意识别风险。
                </Dialog.Description>
              </div>
            </div>

            <div className="rounded-sm bg-slate-50 dark:bg-[#211a28]/80 border border-slate-200/60 dark:border-[var(--border-paper)] p-3 space-y-1">
              <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono text-slate-500 dark:text-slate-400">
                <span>目标域名</span>
                {parsedUrl && (
                  <span className="inline-flex items-center gap-1 font-mono text-[10px]">
                    {parsedUrl.isHttps ? (
                      <>
                        <Lock className="w-2.5 h-2.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                        <span className="text-slate-600 dark:text-slate-300">HTTPS</span>
                      </>
                    ) : (
                      <>
                        <Unlock className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                        <span className="text-amber-700 dark:text-amber-400">HTTP 非加密</span>
                      </>
                    )}
                  </span>
                )}
              </div>

              {parsedUrl && (
                <div className="text-xs sm:text-[13px] font-semibold font-mono text-slate-900 dark:text-slate-100 truncate">
                  {parsedUrl.hostname}
                </div>
              )}

              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate select-all">
                {url}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <Dialog.Close asChild>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex justify-center items-center rounded-sm px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#312235] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sakura-400"
                >
                  取消
                </button>
              </Dialog.Close>

              <button
                type="button"
                onClick={onConfirm}
                className="inline-flex justify-center items-center gap-1.5 rounded-sm px-3.5 py-1.5 text-xs font-medium transition-colors bg-sakura-700 hover:bg-sakura-800 dark:bg-sakura-300 dark:hover:bg-sakura-200 text-white dark:text-slate-950 shadow-2xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sakura-400 cursor-pointer"
              >
                <span>继续访问</span>
                <ExternalLink className="w-3 h-3 opacity-85" aria-hidden="true" />
              </button>
            </div>
          </div>

          <Dialog.Close asChild>
            <button
              type="button"
              onClick={onClose}
              className="absolute right-3 top-3 rounded-xs p-1 opacity-60 hover:opacity-100 transition-opacity text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sakura-400"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sr-only">关闭</span>
            </button>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
