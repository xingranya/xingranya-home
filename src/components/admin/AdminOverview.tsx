import React, { useEffect, useMemo, useState } from 'react';
import {
  FileText,
  BookOpen,
  Activity,
  Users,
  Clock,
  Layers,
  ChevronRight,
  Trash2,
  GitBranch,
  ArrowUpRight,
} from 'lucide-react';
import { useAdminStore } from '../../hooks/useAdminStore';
import type { AdminViewType } from './AdminLayout';
import type { PublishScope } from './AdminPublishDialog';

interface BlogSummaryItem {
  path: string;
  slug: string;
  title: string;
  date: string;
  category?: string;
  draft: boolean;
}

interface AdminOverviewProps {
  onNavigate: (view: AdminViewType) => void;
  onWriteBlogPost: (articlePath?: string) => void;
  onOpenPublish: (scope?: PublishScope) => void;
}

export const AdminOverview: React.FC<AdminOverviewProps> = ({
  onNavigate,
  onWriteBlogPost,
  onOpenPublish,
}) => {
  const { diaries, records, friends, logs, siteConfig, clearLogs } = useAdminStore();
  const [showAllLogs, setShowAllLogs] = useState(false);
  const [confirmClearLogsOpen, setConfirmClearLogsOpen] = useState(false);
  const [blogPosts, setBlogPosts] = useState<BlogSummaryItem[]>([]);
  const [blogDrafts, setBlogDrafts] = useState<BlogSummaryItem[]>([]);
  const [gitDirty, setGitDirty] = useState<{ blog: boolean; home: boolean }>({ blog: false, home: false });

  useEffect(() => {
    let active = true;
    void fetch('/admin/api/bootstrap')
      .then((res) => res.json())
      .then(
        (payload: {
          success?: boolean;
          data?: {
            workspace?: { blog?: { git?: { dirty?: boolean } }; home?: { git?: { dirty?: boolean } } };
            blog?: { posts?: BlogSummaryItem[]; drafts?: BlogSummaryItem[] };
          };
        }) => {
          if (!active || !payload.success || !payload.data) return;
          const posts = [...(payload.data.blog?.posts || [])].sort((a, b) =>
            String(b.date || '').localeCompare(String(a.date || '')),
          );
          setBlogPosts(posts);
          setBlogDrafts(payload.data.blog?.drafts || []);
          setGitDirty({
            blog: Boolean(payload.data.workspace?.blog?.git?.dirty),
            home: Boolean(payload.data.workspace?.home?.git?.dirty),
          });
        },
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const recentBlogArticles = useMemo(
    () => [...blogDrafts, ...blogPosts].slice(0, 6),
    [blogDrafts, blogPosts],
  );

  const blogCategories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of blogPosts) {
      const cat = item.category || '未分类';
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, count]) => ({ name, count }));
  }, [blogPosts]);

  const displayedLogs = useMemo(() => (showAllLogs ? logs.slice(0, 20) : logs.slice(0, 5)), [logs, showAllLogs]);
  const hasDirty = gitDirty.blog || gitDirty.home;

  return (
    <div className="admin-page-body space-y-6">
      {/* 极简问候区：只展示状态，不再重复堆放操作按钮 */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-2 border-b border-[var(--admin-border-subtle)]">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--admin-text-main)]">
            你好，{siteConfig.author.name}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--admin-text-muted)]">
            博客 {blogPosts.length} 篇正式文章{blogDrafts.length > 0 ? `（${blogDrafts.length} 篇草稿）` : ''} · 主页{' '}
            {diaries.length} 篇手记 · {records.length} 条说说
          </p>
        </div>

        <button
          type="button"
          onClick={() => (hasDirty ? onOpenPublish(gitDirty.blog ? 'blog' : 'home') : onNavigate('workspace'))}
          className={`inline-flex items-center gap-2 self-start sm:self-auto px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
            hasDirty
              ? 'border-amber-400/50 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/15'
              : 'border-[var(--admin-border)] bg-[var(--admin-surface)] text-[var(--admin-text-muted)] hover:text-[var(--admin-text-main)]'
          }`}
        >
          <GitBranch className="w-3.5 h-3.5" />
          <span>
            {gitDirty.blog && gitDirty.home
              ? '博客与主页有未发布修改'
              : gitDirty.blog
                ? '博客有未发布修改'
                : gitDirty.home
                  ? '主页有未发布修改'
                  : '双站与远程保持同步'}
          </span>
          <ArrowUpRight className="w-3.5 h-3.5 opacity-70" />
        </button>
      </div>

      {/* 4 枚精炼数据卡：点击直接进入对应模块 */}
      <div className="admin-metric-grid">
        <button type="button" onClick={() => onNavigate('blogPosts')} className="admin-stat-card text-left cursor-pointer">
          <div className="admin-stat-top">
            <div className="admin-stat-icon-wrap">
              <FileText className="w-4 h-4" />
            </div>
            {blogDrafts.length > 0 && (
              <span className="text-[11px] font-mono text-amber-600 dark:text-amber-400 px-2 py-0.5 rounded-full bg-amber-500/10">
                {blogDrafts.length} 草稿
              </span>
            )}
          </div>
          <div className="admin-stat-val">{blogPosts.length}</div>
          <div className="admin-stat-label">博客文章 · blog.xran.uk</div>
        </button>

        <button type="button" onClick={() => onNavigate('diaries')} className="admin-stat-card text-left cursor-pointer">
          <div className="admin-stat-top">
            <div className="admin-stat-icon-wrap">
              <BookOpen className="w-4 h-4" />
            </div>
          </div>
          <div className="admin-stat-val">{diaries.length}</div>
          <div className="admin-stat-label">主页手记</div>
        </button>

        <button type="button" onClick={() => onNavigate('records')} className="admin-stat-card text-left cursor-pointer">
          <div className="admin-stat-top">
            <div className="admin-stat-icon-wrap">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <div className="admin-stat-val">{records.length}</div>
          <div className="admin-stat-label">说说动态</div>
        </button>

        <button type="button" onClick={() => onNavigate('friends')} className="admin-stat-card text-left cursor-pointer">
          <div className="admin-stat-top">
            <div className="admin-stat-icon-wrap">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="admin-stat-val">{friends.length}</div>
          <div className="admin-stat-label">主页友链</div>
        </button>
      </div>

      {/* 主体双栏：最近博客文章 + 分类分布 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 admin-card">
          <div className="admin-card-header">
            <h3>
              <FileText className="w-4 h-4 text-sakura-500" />
              <span>最近博客文章</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('blogPosts')}
              className="text-xs text-[var(--admin-accent)] hover:underline flex items-center gap-0.5 font-medium"
            >
              <span>全部 {blogPosts.length + blogDrafts.length} 篇</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-[var(--admin-border-subtle)]">
            {recentBlogArticles.map((post) => (
              <div
                key={post.path}
                onClick={() => onWriteBlogPost(post.path)}
                className="px-4 py-3.5 hover:bg-[var(--admin-surface-subtle)] cursor-pointer flex items-center justify-between gap-4 transition-colors group"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="font-medium text-sm text-[var(--admin-text-main)] group-hover:text-[var(--admin-accent)] transition-colors truncate">
                    {post.title}
                  </div>
                  <div className="text-[11px] text-[var(--admin-text-faint)] font-mono flex items-center gap-2">
                    {post.category && (
                      <>
                        <span className="text-[var(--admin-accent)] font-sans">{post.category}</span>
                        <span>·</span>
                      </>
                    )}
                    <span>{post.date || '未设日期'}</span>
                  </div>
                </div>

                <span className={`admin-badge shrink-0 ${post.draft ? 'draft' : 'published'}`}>
                  {post.draft ? '草稿' : '已发布'}
                </span>
              </div>
            ))}
            {recentBlogArticles.length === 0 && (
              <div className="p-8 text-center text-xs text-[var(--admin-text-faint)]">暂无博客文章记录</div>
            )}
          </div>
        </div>

        <div className="admin-card flex flex-col">
          <div className="admin-card-header">
            <h3>
              <Layers className="w-4 h-4 text-sakura-500" />
              <span>博客分类分布</span>
            </h3>
          </div>

          <div className="admin-card-body flex-1 space-y-4">
            {blogCategories.map((cat) => {
              const percentage = Math.round((cat.count / (blogPosts.length || 1)) * 100);
              return (
                <div key={cat.name} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--admin-text-main)]">{cat.name}</span>
                    <span className="font-mono text-[var(--admin-text-faint)] tabular-nums">
                      {cat.count} 篇 · {percentage}%
                    </span>
                  </div>
                  <div className="w-full bg-[var(--admin-surface-subtle)] h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-[var(--admin-accent)] h-full rounded-full transition-all"
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 底部：轻量操作日志 */}
      {logs.length > 0 && (
        <div className="admin-card">
          <div className="admin-card-header">
            <h3>
              <Clock className="w-4 h-4 text-[var(--admin-text-muted)]" />
              <span>最近操作记录</span>
            </h3>
            <div className="flex items-center gap-2">
              {logs.length > 5 && (
                <button
                  type="button"
                  onClick={() => setShowAllLogs(!showAllLogs)}
                  className="text-xs text-[var(--admin-accent)] hover:underline"
                >
                  {showAllLogs ? '收起' : `查看全部 (${logs.length})`}
                </button>
              )}
              <button
                type="button"
                onClick={() => setConfirmClearLogsOpen(true)}
                className="p-1 rounded text-[var(--admin-text-faint)] hover:text-red-500 transition-colors"
                title="清空日志"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="divide-y divide-[var(--admin-border-subtle)] px-4">
            {displayedLogs.map((log) => (
              <div key={log.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--admin-accent)] shrink-0" />
                  <span className="font-medium text-[var(--admin-text-main)] shrink-0">{log.title}</span>
                  <span className="text-[var(--admin-text-faint)] truncate">{log.description}</span>
                </div>
                <span className="text-[11px] font-mono text-[var(--admin-text-faint)] shrink-0 tabular-nums">
                  {new Date(log.timestamp).toLocaleTimeString('zh-CN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {confirmClearLogsOpen && (
        <div className="admin-modal-overlay" onClick={() => setConfirmClearLogsOpen(false)}>
          <div className="admin-modal-dialog p-6 space-y-4 max-w-sm" onClick={(e) => e.stopPropagation()}>
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-[var(--admin-text-main)] flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-red-500" />
                <span>清空操作记录</span>
              </h3>
              <p className="text-xs text-[var(--admin-text-muted)] leading-relaxed">
                确定清空本地保存的 <strong>{logs.length}</strong> 条操作记录吗？
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button onClick={() => setConfirmClearLogsOpen(false)} className="admin-btn admin-btn-secondary admin-btn-sm">
                取消
              </button>
              <button
                onClick={() => {
                  clearLogs();
                  setConfirmClearLogsOpen(false);
                }}
                className="admin-btn admin-btn-danger admin-btn-sm"
              >
                确认清空
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
