import React, { useState, useEffect } from 'react';
import {
  LayoutDashboard,
  FileText,
  BookOpen,
  Activity,
  Link2,
  Tag,
  Settings2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Menu,
  X,
  Search,
  ExternalLink,
  Sun,
  Moon,
  Database,
  FileCode2,
  Trash2,
  RotateCcw,
  ShieldCheck,
  PenSquare,
  Rocket,
  FolderCog,
} from 'lucide-react';
import { useAdminStore } from '../../hooks/useAdminStore';
import { AdminStore } from '../../lib/admin-store';
import { AdminCommandPalette } from './AdminCommandPalette';
import type { PublishScope } from './AdminPublishDialog';

export type AdminViewType =
  | 'overview'
  | 'diaries'
  | 'records'
  | 'friends'
  | 'taxonomy'
  | 'settings'
  | 'fileEditor'
  | 'workspace'
  | 'blogPosts'
  | 'blogPages'
  | 'media'
  | 'homeProjects'
  | 'homeWallpapers'
  | 'blogLinks'
  | 'blogMasonry'
  | 'editor';

interface AdminLayoutProps {
  currentView: AdminViewType;
  isEditorActive?: boolean;
  onNavigate: (view: AdminViewType) => void;
  onOpenEditor: (type: 'post' | 'diary', slug?: string) => void;
  onWriteBlogPost: () => void;
  onOpenPublish: (scope?: PublishScope) => void;
  children: React.ReactNode;
}

const DATA_VIEWS: AdminViewType[] = [
  'blogPages',
  'media',
  'taxonomy',
  'homeProjects',
  'homeWallpapers',
  'blogLinks',
  'blogMasonry',
  'fileEditor',
];

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  currentView,
  isEditorActive = false,
  onNavigate,
  onOpenEditor,
  onWriteBlogPost,
  onOpenPublish,
  children,
}) => {
  const {
    diaries,
    records,
    friends,
    siteConfig,
    preferences,
    savePreferences,
    trash,
    restoreTrash,
    deletePermanently,
    clearTrash,
    serverSync,
    retryServerSaves,
    discardPendingSourceChanges,
  } = useAdminStore();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(preferences.sidebarCollapsed || false);
  const [dataGroupOpen, setDataGroupOpen] = useState(() => DATA_VIEWS.includes(currentView));
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [trashDrawerOpen, setTrashDrawerOpen] = useState(false);
  const [confirmClearTrashOpen, setConfirmClearTrashOpen] = useState(false);
  const [permanentDeleteTarget, setPermanentDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const [isDark, setIsDark] = useState(false);
  const [pendingGitRepos, setPendingGitRepos] = useState<{ blog: boolean; home: boolean }>({ blog: false, home: false });

  useEffect(() => {
    if (DATA_VIEWS.includes(currentView)) setDataGroupOpen(true);
  }, [currentView]);

  useEffect(() => {
    let active = true;
    const checkWorkspace = () => {
      void fetch('/admin/api/workspace')
        .then((res) => res.json())
        .then((payload: { success?: boolean; data?: { blog?: { git?: { dirty?: boolean } }; home?: { git?: { dirty?: boolean } } } }) => {
          if (!active || !payload.success || !payload.data) return;
          setPendingGitRepos({
            blog: Boolean(payload.data.blog?.git?.dirty),
            home: Boolean(payload.data.home?.git?.dirty),
          });
        })
        .catch(() => {});
    };
    checkWorkspace();
    const timer = window.setInterval(checkWorkspace, 15000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [currentView, serverSync.savedAt]);

  useEffect(() => {
    if (!serverSync.pending && !serverSync.error) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      const current = AdminStore.getServerSync();
      if (current.pending || current.error) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [serverSync.pending, serverSync.error]);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
  }, []);

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    if (nextDark) {
      document.documentElement.classList.add('dark');
      savePreferences({ theme: 'dark' });
    } else {
      document.documentElement.classList.remove('dark');
      savePreferences({ theme: 'light' });
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const primaryGroups = [
    {
      title: '创作',
      items: [
        { id: 'overview' as const, label: '总览', icon: LayoutDashboard, badge: null },
        { id: 'blogPosts' as const, label: '博客文章', icon: FileText, badge: null },
        { id: 'diaries' as const, label: '主页手记', icon: BookOpen, badge: diaries.length },
        { id: 'records' as const, label: '说说动态', icon: Activity, badge: records.length },
      ],
    },
    {
      title: '站点',
      items: [
        { id: 'friends' as const, label: '友情链接', icon: Link2, badge: friends.length },
        { id: 'settings' as const, label: '全站配置', icon: Settings2, badge: null },
        { id: 'workspace' as const, label: '发布与 Git', icon: ShieldCheck, badge: null },
      ],
    },
  ];

  const dataItems = [
    { id: 'blogPages' as const, label: '博客页面', icon: FileCode2 },
    { id: 'media' as const, label: '媒体中心', icon: Database },
    { id: 'taxonomy' as const, label: '分类与标签', icon: Tag },
    { id: 'homeProjects' as const, label: '主页项目数据', icon: FileCode2 },
    { id: 'homeWallpapers' as const, label: '番剧墙数据', icon: FileCode2 },
    { id: 'blogLinks' as const, label: '博客友链数据', icon: Link2 },
    { id: 'blogMasonry' as const, label: '博客壁纸数据', icon: FileCode2 },
    { id: 'fileEditor' as const, label: '底层源码中心', icon: FileCode2 },
  ];

  const viewTitles: Record<AdminViewType, string> = {
    overview: '总览',
    diaries: '主页手记',
    records: '说说动态',
    friends: '友情链接',
    taxonomy: '分类与标签',
    settings: '全站配置',
    fileEditor: '底层源码中心',
    workspace: '发布与 Git',
    blogPosts: isEditorActive ? '博客文章 / 编辑' : '博客文章',
    blogPages: '博客页面',
    media: '媒体中心',
    homeProjects: '主页项目数据',
    homeWallpapers: '番剧墙数据',
    blogLinks: '博客友链数据',
    blogMasonry: '博客壁纸数据',
    editor: '手记编辑器',
  };

  const handleSidebarToggle = () => {
    const next = !sidebarCollapsed;
    setSidebarCollapsed(next);
    savePreferences({ sidebarCollapsed: next });
  };

  const hasDirtyRepos = pendingGitRepos.blog || pendingGitRepos.home;
  // 在编辑器或博客列表页中，页面内部已有专属操作按钮，顶栏避免重复堆砌
  const showTopWriteButton = !isEditorActive && currentView !== 'blogPosts' && currentView !== 'editor';
  const showTopPublishButton = !isEditorActive && currentView !== 'workspace';

  return (
    <div className={`admin-app ${isDark ? 'admin-dark dark' : ''}`} data-accent="sakura">
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-xs z-40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <aside
        className={`admin-sidebar ${sidebarCollapsed ? 'collapsed' : ''} ${
          mobileMenuOpen ? 'translate-x-0 !fixed inset-y-0 left-0 shadow-2xl' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* 品牌头 */}
        <div className="admin-brand">
          <div className="admin-brand-icon">星</div>
          {!sidebarCollapsed && (
            <div className="admin-brand-text">
              <strong>星苒鸭创作台</strong>
              <span>xran.uk · 双站中控</span>
            </div>
          )}
          {mobileMenuOpen && (
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="ml-auto text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 lg:hidden"
              aria-label="关闭侧边栏"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* 精简分层导航 */}
        <div className="admin-sidebar-nav">
          {primaryGroups.map((group) => (
            <div key={group.title} className="space-y-0.5">
              {!sidebarCollapsed && <div className="admin-nav-section-title">{group.title}</div>}
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = currentView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigate(item.id);
                      setMobileMenuOpen(false);
                    }}
                    title={sidebarCollapsed ? item.label : undefined}
                    className={`admin-nav-item ${isActive ? 'active' : ''}`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {!sidebarCollapsed && (
                      <>
                        <span className="truncate">{item.label}</span>
                        {item.id === 'workspace' && hasDirtyRepos ? (
                          <span className="ml-auto h-2 w-2 rounded-full bg-amber-500" title="有未发布变更" />
                        ) : (
                          item.badge !== null && <span className="admin-nav-badge">{item.badge}</span>
                        )}
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          ))}

          {/* 折叠区：高级与底层数据 */}
          <div className="pt-2 border-t border-[var(--admin-border-subtle)] space-y-0.5">
            <button
              type="button"
              onClick={() => {
                if (sidebarCollapsed) {
                  setSidebarCollapsed(false);
                  setDataGroupOpen(true);
                } else {
                  setDataGroupOpen((prev) => !prev);
                }
              }}
              className="admin-nav-item text-xs"
              title="数据与高级页面"
            >
              <FolderCog className="w-4 h-4 shrink-0" />
              {!sidebarCollapsed && (
                <>
                  <span className="truncate">数据与页面</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 ml-auto transition-transform duration-200 ${dataGroupOpen ? 'rotate-180' : ''}`}
                  />
                </>
              )}
            </button>

            {!sidebarCollapsed && dataGroupOpen && (
              <div className="pl-2 space-y-0.5">
                {dataItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = currentView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onNavigate(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`admin-nav-item !py-1.5 text-xs ${isActive ? 'active' : ''}`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0 opacity-80" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* 底部极简工具栏：回收站 + 前台预览 + 收起 */}
        <div className="admin-sidebar-footer">
          <div className="flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => window.open('/', '_blank')}
              title="新标签页打开个人主页"
              className="flex-1 flex items-center justify-center gap-1.5 p-2 rounded-lg text-xs font-medium text-[var(--admin-text-muted)] hover:text-[var(--admin-accent)] hover:bg-[var(--admin-surface-subtle)] transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {!sidebarCollapsed && <span>访问主页</span>}
            </button>

            <button
              type="button"
              onClick={() => setTrashDrawerOpen(true)}
              title="回收站（恢复已删除内容）"
              className="relative flex items-center justify-center p-2 rounded-lg text-[var(--admin-text-muted)] hover:text-[var(--admin-text-main)] hover:bg-[var(--admin-surface-subtle)] transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {trash.length > 0 && (
                <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-amber-500" />
              )}
            </button>

            <button
              type="button"
              onClick={handleSidebarToggle}
              title={sidebarCollapsed ? '展开侧边栏' : '收起侧边栏'}
              className="hidden lg:flex items-center justify-center p-2 rounded-lg text-[var(--admin-text-faint)] hover:text-[var(--admin-text-main)] hover:bg-[var(--admin-surface-subtle)] transition-colors"
            >
              {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </aside>

      {/* 主工作区 */}
      <div className="admin-main">
        {/* 极简顶栏：最多 4 枚互斥操作，不重复堆叠 */}
        <header className="admin-topbar">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="p-1.5 rounded-lg text-[var(--admin-text-muted)] hover:bg-[var(--admin-surface-subtle)] lg:hidden"
              aria-label="打开菜单"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="admin-breadcrumb truncate">
              <span>创作台</span>
              <span>/</span>
              <strong>{viewTitles[currentView] || '总览'}</strong>
            </div>

            <span
              className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-mono text-[var(--admin-text-faint)]"
              title="本地源文件已直连"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  serverSync.error ? 'bg-red-500' : serverSync.pending ? 'bg-amber-400' : 'bg-emerald-500'
                }`}
              />
              {(serverSync.pending || serverSync.error) && (
                <span>{serverSync.pending ? '保存中…' : '保存异常'}</span>
              )}
            </span>
          </div>

          <div className="admin-topbar-actions">
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              className="admin-search-btn"
              title="全局搜索与快捷指令 (Ctrl / ⌘K)"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden md:inline">搜索</span>
              <kbd className="admin-search-kbd">⌘K</kbd>
            </button>

            {showTopWriteButton && (
              <button
                type="button"
                onClick={onWriteBlogPost}
                className="admin-btn admin-btn-primary admin-btn-sm"
              >
                <PenSquare className="w-3.5 h-3.5" />
                <span>写文章</span>
              </button>
            )}

            {showTopPublishButton && (
              <button
                type="button"
                onClick={() =>
                  onOpenPublish(
                    pendingGitRepos.blog && !pendingGitRepos.home
                      ? 'blog'
                      : pendingGitRepos.home && !pendingGitRepos.blog
                        ? 'home'
                        : 'blog',
                  )
                }
                className="admin-btn admin-btn-secondary admin-btn-sm relative"
                title="构建并推送到 GitHub 触发上线"
              >
                <Rocket className="w-3.5 h-3.5 text-sakura-500" />
                <span className="hidden sm:inline">发布</span>
                {hasDirtyRepos && (
                  <span
                    className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-[var(--admin-surface)]"
                    title="存在未发布的本地改动"
                  />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              className="admin-icon-btn"
              title={isDark ? '切换至浅色模式' : '切换至深色模式'}
              aria-label="切换明暗主题"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            <img
              src={!siteConfig.author.avatar || siteConfig.author.avatar === '/avatar.webp' ? '/avatar-256.webp' : siteConfig.author.avatar}
              alt={siteConfig.author.name}
              title={siteConfig.author.name}
              width={28}
              height={28}
              decoding="async"
              className="w-7 h-7 rounded-full border border-[var(--admin-border)] object-cover ml-0.5"
            />
          </div>
        </header>

        <main className="flex-1 overflow-y-auto">
          {(serverSync.pending > 0 || serverSync.error) && (
            <div role="status" className={`admin-workspace-notice m-4 ${serverSync.error ? 'error' : 'info'}`}>
              <span>{serverSync.error ? `${serverSync.error} 浏览器草稿仍保留。` : '正在写入源文件，请稍候再离开后台。'}</span>
              {serverSync.error && (
                <>
                  <button
                    className="admin-btn admin-btn-secondary admin-btn-sm"
                    disabled={serverSync.pending > 0}
                    onClick={() => void retryServerSaves()}
                  >
                    重试保存
                  </button>
                  <button
                    className="admin-btn admin-btn-secondary admin-btn-sm"
                    disabled={serverSync.pending > 0}
                    onClick={() => {
                      if (window.confirm('放弃尚未写入源文件的改动，重新读取磁盘内容？') && discardPendingSourceChanges()) {
                        window.location.reload();
                      }
                    }}
                  >
                    重新读取源文件
                  </button>
                </>
              )}
            </div>
          )}
          {children}
        </main>
      </div>

      <AdminCommandPalette
        isOpen={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        onNavigate={onNavigate}
        onOpenEditor={onOpenEditor}
        onWriteBlogPost={onWriteBlogPost}
        onOpenPublish={() => onOpenPublish('blog')}
        onToggleTheme={toggleTheme}
        onOpenTrash={() => setTrashDrawerOpen(true)}
      />

      {/* 回收站模态框 */}
      {trashDrawerOpen && (
        <div className="admin-modal-overlay" onClick={() => setTrashDrawerOpen(false)}>
          <div className="admin-modal-dialog max-w-xl max-h-[85vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="p-4 border-b border-[var(--admin-border)] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-amber-500" />
                <h3 className="text-sm font-bold text-[var(--admin-text-main)]">数据回收站 ({trash.length})</h3>
              </div>
              <div className="flex items-center gap-2">
                {trash.length > 0 && (
                  <button
                    onClick={() => setConfirmClearTrashOpen(true)}
                    className="text-xs text-red-500 hover:text-red-600 px-2 py-1 rounded hover:bg-red-50 dark:hover:bg-red-950/50"
                  >
                    清空
                  </button>
                )}
                <button
                  onClick={() => setTrashDrawerOpen(false)}
                  className="p-1 rounded text-[var(--admin-text-muted)] hover:text-[var(--admin-text-main)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5 max-h-[480px]">
              {trash.length === 0 ? (
                <div className="py-12 text-center text-[var(--admin-text-faint)]">
                  <ShieldCheck className="w-9 h-9 mx-auto mb-2 opacity-50" />
                  <p className="text-xs">回收站暂无已删除内容</p>
                </div>
              ) : (
                trash.map((item) => {
                  const typeLabel = { post: '文章', diary: '手记', record: '说说', friend: '友链' }[item.type];
                  return (
                    <div
                      key={item.id}
                      className="p-3 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-subtle)] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300">
                            {typeLabel}
                          </span>
                          <span className="text-xs font-semibold text-[var(--admin-text-main)] truncate">{item.title}</span>
                        </div>
                        <div className="text-[10px] text-[var(--admin-text-faint)] mt-1">
                          删除时间：{new Date(item.deletedAt).toLocaleString('zh-CN', { hour12: false })}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => restoreTrash(item.id)}
                          className="flex items-center gap-1 px-2 py-1 rounded text-xs text-sakura-600 dark:text-sakura-300 hover:bg-sakura-500/10 font-medium"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>恢复</span>
                        </button>
                        <button
                          onClick={() => setPermanentDeleteTarget({ id: item.id, title: item.title })}
                          className="p-1 rounded text-[var(--admin-text-faint)] hover:text-red-500"
                          title="彻底清除"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-3 bg-[var(--admin-surface-subtle)] border-t border-[var(--admin-border)] text-[11px] text-[var(--admin-text-faint)] flex items-center justify-between">
              <span>自动保留最近 50 条删除快照</span>
              <button onClick={() => setTrashDrawerOpen(false)} className="admin-btn admin-btn-secondary admin-btn-sm">
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmClearTrashOpen && (
        <div className="admin-modal-overlay" onClick={() => setConfirmClearTrashOpen(false)}>
          <div className="admin-modal-dialog p-6 space-y-4 max-w-sm" onClick={(e) => e.stopPropagation()}>
            <div className="space-y-2">
              <h3 className="text-base font-bold text-[var(--admin-text-main)] flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-red-500" />
                <span>确认清空回收站？</span>
              </h3>
              <p className="text-xs text-[var(--admin-text-muted)] leading-relaxed">
                当前共有 <strong>{trash.length}</strong> 条历史记录，清空后不可恢复。
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button onClick={() => setConfirmClearTrashOpen(false)} className="admin-btn admin-btn-secondary admin-btn-sm">
                取消
              </button>
              <button
                onClick={() => {
                  clearTrash();
                  setConfirmClearTrashOpen(false);
                }}
                className="admin-btn admin-btn-danger admin-btn-sm"
              >
                确认清空
              </button>
            </div>
          </div>
        </div>
      )}

      {permanentDeleteTarget && (
        <div className="admin-modal-overlay" onClick={() => setPermanentDeleteTarget(null)}>
          <div className="admin-modal-dialog p-6 space-y-4 max-w-sm" onClick={(e) => e.stopPropagation()}>
            <div className="space-y-2">
              <h3 className="text-base font-bold text-[var(--admin-text-main)] flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-red-500" />
                <span>确认彻底删除？</span>
              </h3>
              <p className="text-xs text-[var(--admin-text-muted)] leading-relaxed">
                将永久移除《{permanentDeleteTarget.title}》，无法还原。
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button onClick={() => setPermanentDeleteTarget(null)} className="admin-btn admin-btn-secondary admin-btn-sm">
                取消
              </button>
              <button
                onClick={() => {
                  deletePermanently(permanentDeleteTarget.id);
                  setPermanentDeleteTarget(null);
                }}
                className="admin-btn admin-btn-danger admin-btn-sm"
              >
                彻底删除
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
