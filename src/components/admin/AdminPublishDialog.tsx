import React, { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { AlertTriangle, CheckCircle2, GitBranch, Loader2, Rocket, X } from 'lucide-react';
import { AdminStore, getAdminPostHeaders, setAdminCsrfToken } from '../../lib/admin-store';

export type PublishScope = 'blog' | 'home' | 'both';

export interface PublishStep {
  name: string;
  result?: { success: boolean; output: string };
}

export interface PublishResult {
  success: boolean;
  partial?: boolean;
  mode?: string;
  scope?: PublishScope;
  error?: string;
  steps?: PublishStep[];
}

interface GitState {
  available: boolean;
  branch: string;
  status: string;
  dirty: boolean;
}

interface WorkspaceSummary {
  home: { git: GitState };
  blog: { exists: boolean; git: GitState };
}

interface AdminPublishDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultScope?: PublishScope;
  defaultMessage?: string;
  onPublished?: (result: PublishResult) => void;
}

const SCOPE_OPTIONS: Array<{ value: PublishScope; label: string; desc: string }> = [
  { value: 'blog', label: '仅发布博客', desc: 'blog.xran.uk · 校验、构建并推送博客仓库' },
  { value: 'home', label: '仅发布主页', desc: 'xran.uk · 构建并推送个人主页仓库' },
  { value: 'both', label: '双站同步发布', desc: '同时校验、构建并推送两个仓库' },
];

export const AdminPublishDialog: React.FC<AdminPublishDialogProps> = ({
  open,
  onOpenChange,
  defaultScope = 'blog',
  defaultMessage = '',
  onPublished,
}) => {
  const [scope, setScope] = useState<PublishScope>(defaultScope);
  const [message, setMessage] = useState(defaultMessage);
  const [workspace, setWorkspace] = useState<WorkspaceSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PublishResult | null>(null);
  const [errorText, setErrorText] = useState('');

  useEffect(() => {
    if (!open) return;
    setScope(defaultScope);
    if (defaultMessage) setMessage(defaultMessage);
    setResult(null);
    setErrorText('');
    let active = true;
    void fetch('/admin/api/workspace')
      .then((res) => {
        const token = res.headers.get('X-Admin-Token');
        if (token) setAdminCsrfToken(token);
        return res.json();
      })
      .then((payload: { success?: boolean; data?: WorkspaceSummary }) => {
        if (!active || !payload.success || !payload.data) return;
        setWorkspace(payload.data);
        if (!defaultScope) {
          const blogDirty = payload.data.blog.git.dirty;
          const homeDirty = payload.data.home.git.dirty;
          if (blogDirty && !homeDirty) setScope('blog');
          else if (homeDirty && !blogDirty) setScope('home');
          else setScope('both');
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, defaultScope, defaultMessage]);

  async function runAction(checkOnly: boolean) {
    if (busy) return;
    setBusy(true);
    setErrorText('');
    setResult(null);
    try {
      await AdminStore.flushServerSaves();
      const response = await fetch(checkOnly ? '/admin/api/check' : '/admin/api/publish', {
        method: 'POST',
        headers: getAdminPostHeaders(),
        body: JSON.stringify({ message: message.trim(), scope }),
      });
      const payload = (await response.json()) as { success: boolean; data?: PublishResult; error?: string };
      if (!response.ok || !payload.success || !payload.data) {
        throw new Error(payload.error || `请求失败（${response.status}）`);
      }
      setResult(payload.data);
      onPublished?.(payload.data);
      const wsRes = await fetch('/admin/api/workspace');
      const wsPayload = (await wsRes.json()) as { success?: boolean; data?: WorkspaceSummary };
      if (wsPayload.success && wsPayload.data) setWorkspace(wsPayload.data);
    } catch (error) {
      setErrorText(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!busy) onOpenChange(next);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="admin-modal-overlay" />
        <Dialog.Content className="admin-workspace-dialog p-6 space-y-4 max-w-xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Rocket className="w-4 h-4 text-sakura-500" />
                <span>发布上线中心</span>
              </Dialog.Title>
              <Dialog.Description className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                按需选择单站或双站发布：自动校验文章规范、构建静态产物并推送到 GitHub，触发 EdgeOne Pages 部署。
              </Dialog.Description>
            </div>
            <Dialog.Close
              disabled={busy}
              aria-label="关闭发布弹窗"
              className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </Dialog.Close>
          </div>

          {/* 仓库变更概览 */}
          {workspace && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="p-2.5 rounded border border-[var(--admin-border)] bg-[var(--admin-surface-subtle)] flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-medium text-[var(--admin-text-main)]">
                  <GitBranch className="w-3.5 h-3.5 text-[var(--admin-accent)]" />
                  博客 ({workspace.blog.git.branch || '未知'})
                </span>
                <span className={`admin-badge ${workspace.blog.git.dirty ? 'draft' : 'published'}`}>
                  {workspace.blog.git.dirty ? '有待发布变更' : '已同步'}
                </span>
              </div>
              <div className="p-2.5 rounded border border-[var(--admin-border)] bg-[var(--admin-surface-subtle)] flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-medium text-[var(--admin-text-main)]">
                  <GitBranch className="w-3.5 h-3.5 text-[var(--admin-accent)]" />
                  主页 ({workspace.home.git.branch || '未知'})
                </span>
                <span className={`admin-badge ${workspace.home.git.dirty ? 'draft' : 'published'}`}>
                  {workspace.home.git.dirty ? '有待发布变更' : '已同步'}
                </span>
              </div>
            </div>
          )}

          {/* 发布范围选择 */}
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-[var(--admin-text-main)]">选择发布范围</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {SCOPE_OPTIONS.map((option) => {
                const active = scope === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    disabled={busy}
                    onClick={() => setScope(option.value)}
                    className={`p-2.5 rounded border text-left transition-colors ${
                      active
                        ? 'border-[var(--admin-accent)] bg-[var(--admin-accent-soft)] text-[var(--admin-accent)]'
                        : 'border-[var(--admin-border)] hover:border-[var(--admin-accent)] text-[var(--admin-text-main)]'
                    }`}
                  >
                    <div className="text-xs font-semibold">{option.label}</div>
                    <div className="text-[11px] opacity-75 mt-0.5 leading-snug">{option.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <label className="block text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300">本次发布说明（可选，留空自动生成）</span>
            <input
              className="admin-input mt-1.5"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="例如：feat(post): 发布新文章《xxx》"
              disabled={busy}
            />
          </label>

          {busy && (
            <div className="admin-workspace-notice info" role="status">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>正在执行校验与构建，请稍候（博客构建约需 10–30 秒）…</span>
            </div>
          )}

          {errorText && (
            <div className="admin-workspace-notice error" role="alert">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="flex-1 break-words">{errorText}</span>
            </div>
          )}

          {result && (
            <div className="space-y-2 max-h-56 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-md p-3">
              <div
                className={`text-xs font-medium flex items-center gap-1.5 ${
                  result.success ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'
                }`}
              >
                {result.success ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                <span>
                  {result.success
                    ? result.mode === 'check'
                      ? '预检与构建全部通过（未推送）。'
                      : '已推送至 GitHub！线上结果请在 EdgeOne Pages 确认。'
                    : result.error || '发布未完成。'}
                </span>
              </div>
              {result.steps?.map((step) => (
                <details key={step.name} className="text-xs">
                  <summary className="flex items-center gap-1.5 cursor-pointer py-0.5">
                    {step.result?.success ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 text-red-500" />
                    )}
                    <span>{step.name}</span>
                  </summary>
                  {step.result?.output && (
                    <pre className="admin-workspace-status mt-1 max-h-32 overflow-auto">{step.result.output}</pre>
                  )}
                </details>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <Dialog.Close className="admin-btn admin-btn-secondary admin-btn-sm" disabled={busy}>
              关闭
            </Dialog.Close>
            <button
              type="button"
              className="admin-btn admin-btn-secondary admin-btn-sm"
              disabled={busy}
              onClick={() => void runAction(true)}
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>仅校验构建</span>
            </button>
            <button
              type="button"
              className="admin-btn admin-btn-primary admin-btn-sm"
              disabled={busy}
              onClick={() => void runAction(false)}
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Rocket className="w-3.5 h-3.5" />}
              <span>确认构建并推送上线</span>
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
