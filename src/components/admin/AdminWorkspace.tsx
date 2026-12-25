import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  ExternalLink,
  FileCode2,
  GitBranch,
  ImagePlus,
  Loader2,
  PenSquare,
  RefreshCw,
  Rocket,
  Save,
  Search,
  Server,
  Trash2,
  X,
} from 'lucide-react';
import { AdminStore, getAdminPostHeaders, setAdminCsrfToken } from '../../lib/admin-store';
import { AdminBlogEditor, type BlogArticleItem } from './AdminBlogEditor';
import type { PublishResult, PublishScope } from './AdminPublishDialog';

type WorkspaceMode =
  | 'overview'
  | 'blogPosts'
  | 'blogPages'
  | 'media'
  | 'homeProjects'
  | 'homeWallpapers'
  | 'blogLinks'
  | 'blogMasonry';
type GitState = { available: boolean; branch: string; origin: string; status: string; dirty: boolean };
type WorkspaceData = { home: { root: string; git: GitState }; blog: { root: string; exists: boolean; git: GitState } };
type BootstrapData = { blog: { posts: BlogArticleItem[]; drafts: BlogArticleItem[]; pages: BlogArticleItem[] } };
type Preview = { url: string; ok: boolean; status: number };
type Editor = { root: 'home' | 'blog'; path: string; content: string; original: string; snapshot: string | null; isNew?: boolean };

const DATA_TARGETS = {
  homeProjects: { root: 'home', path: 'src/content/pages/projects.json', label: '主页项目', kind: 'json' },
  homeWallpapers: { root: 'home', path: 'src/content/pages/wallpapers.json', label: '番剧墙', kind: 'json' },
  blogLinks: { root: 'blog', path: 'source/_data/links.yml', label: '博客友情链接', kind: 'yaml' },
  blogMasonry: { root: 'blog', path: 'source/_data/masonry.yml', label: '博客壁纸图库', kind: 'yaml' },
} as const;

async function api<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  const token = response.headers.get('X-Admin-Token');
  if (token) setAdminCsrfToken(token);
  const payload = (await response.json()) as { success: boolean; data: T; error?: string };
  if (!response.ok || !payload.success) throw new Error(payload.error || `请求失败（${response.status}）`);
  return payload.data;
}
const post = <T,>(url: string, body: unknown) =>
  api<T>(url, { method: 'POST', headers: getAdminPostHeaders(), body: JSON.stringify(body) });

interface AdminWorkspaceProps {
  mode: WorkspaceMode;
  composeNonce?: number;
  openArticlePath?: string | null;
  onClearOpenArticlePath?: () => void;
  onOpenPublish?: (scope?: PublishScope, message?: string) => void;
  onBlogEditorActiveChange?: (active: boolean) => void;
}

export const AdminWorkspace: React.FC<AdminWorkspaceProps> = ({
  mode,
  composeNonce = 0,
  openArticlePath = null,
  onClearOpenArticlePath,
  onOpenPublish,
  onBlogEditorActiveChange,
}) => {
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [bootstrap, setBootstrap] = useState<BootstrapData | null>(null);
  const [previews, setPreviews] = useState<{ home: Preview; blog: Preview } | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [blogEditorState, setBlogEditorState] = useState<{
    item: BlogArticleItem | null;
    rawContent: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishResult, setPublishResult] = useState<PublishResult | null>(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [revision, setRevision] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<BlogArticleItem | null>(null);
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [purpose, setPurpose] = useState('post');
  const [mediaBusy, setMediaBusy] = useState(false);
  const [mediaResult, setMediaResult] = useState<{ url?: string; matches?: string[]; uploaded?: boolean } | null>(null);

  const target = mode in DATA_TARGETS ? DATA_TARGETS[mode as keyof typeof DATA_TARGETS] : null;
  const dirty = Boolean(editor && (editor.isNew || editor.content !== editor.original));
  const showError = useCallback(
    (error: unknown) => setNotice({ type: 'error', text: error instanceof Error ? error.message : String(error) }),
    [],
  );

  useEffect(() => {
    onBlogEditorActiveChange?.(Boolean(blogEditorState));
    return () => onBlogEditorActiveChange?.(false);
  }, [blogEditorState, onBlogEditorActiveChange]);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    setLoading(true);
    setNotice(null);
    setEditor(null);
    setBlogEditorState(null);
    setQuery('');
    void (async () => {
      try {
        const status = await api<WorkspaceData>('/admin/api/workspace', options);
        setWorkspace(status);
        if (mode === 'overview') setPreviews(await api('/admin/api/preview', options));
        else if (target) {
          const data = await api<{ content: string; snapshot: string | null }>(
            `/admin/api/file?root=${target.root}&path=${encodeURIComponent(target.path)}`,
            options,
          );
          setEditor({ ...data, root: target.root, path: target.path, original: data.content });
        } else if (mode !== 'media') setBootstrap(await api('/admin/api/bootstrap', options));
      } catch (error) {
        if (!controller.signal.aborted) showError(error);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [mode, revision, target, showError]);

  // 响应外部「写博客文章」按钮触发
  useEffect(() => {
    if (mode !== 'blogPosts' || loading || composeNonce <= 0) return;
    setBlogEditorState({ item: null, rawContent: '' });
  }, [mode, loading, composeNonce]);

  const openBlogArticle = useCallback(
    async (item: BlogArticleItem) => {
      try {
        const data = await api<{ content: string; snapshot: string | null }>(
          `/admin/api/file?root=blog&path=${encodeURIComponent(item.path)}`,
        );
        setBlogEditorState({
          item: { ...item, snapshot: data.snapshot },
          rawContent: data.content,
        });
      } catch (error) {
        showError(error);
      }
    },
    [showError],
  );

  // 响应从总览页点击某篇博客文章直接打开编辑器
  useEffect(() => {
    if (mode !== 'blogPosts' || loading || !openArticlePath || !bootstrap) return;
    const all = [...bootstrap.blog.posts, ...bootstrap.blog.drafts];
    const found = all.find((item) => item.path === openArticlePath);
    if (found) {
      void openBlogArticle(found);
      onClearOpenArticlePath?.();
    }
  }, [mode, loading, openArticlePath, bootstrap, openBlogArticle, onClearOpenArticlePath]);

  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    const beforeNavigate = (event: Event) => {
      if (!window.confirm('编辑内容尚未保存，确定离开？')) event.preventDefault();
    };
    window.addEventListener('beforeunload', beforeUnload);
    window.addEventListener('admin:before-navigate', beforeNavigate);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      window.removeEventListener('admin:before-navigate', beforeNavigate);
    };
  }, [dirty]);

  const existingCategories = useMemo(() => {
    const set = new Set<string>();
    for (const item of [...(bootstrap?.blog.posts || []), ...(bootstrap?.blog.drafts || [])]) {
      if (item.category) set.add(item.category);
      const cats = item.frontmatter?.categories;
      if (Array.isArray(cats)) cats.forEach((c) => set.add(String(c)));
    }
    return [...set];
  }, [bootstrap]);

  const existingTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of [...(bootstrap?.blog.posts || []), ...(bootstrap?.blog.drafts || [])]) {
      for (const tag of item.tags || []) {
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([tag]) => tag);
  }, [bootstrap]);

  const items = useMemo(() => {
    const source =
      mode === 'blogPages'
        ? bootstrap?.blog.pages || []
        : [...(bootstrap?.blog.drafts || []), ...(bootstrap?.blog.posts || [])];
    return source
      .filter((item) => {
        if (mode !== 'blogPosts' || statusFilter === 'all') return true;
        return statusFilter === 'draft' ? item.draft : !item.draft;
      })
      .filter((item) =>
        `${item.title} ${item.path} ${item.summary} ${(item.tags || []).join(' ')} ${item.category || ''}`
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      );
  }, [bootstrap, mode, query, statusFilter]);

  const closeEditor = () => {
    if (!saving && (!dirty || window.confirm('编辑内容尚未保存，确定关闭？'))) setEditor(null);
  };

  async function openRawEditor(item: BlogArticleItem) {
    try {
      const data = await api<{ content: string; snapshot: string | null }>(
        `/admin/api/file?root=blog&path=${encodeURIComponent(item.path)}`,
      );
      setEditor({ ...data, root: 'blog', path: item.path, original: data.content });
    } catch (error) {
      showError(error);
    }
  }

  async function saveEditor() {
    if (!editor || saving) return;
    setSaving(true);
    try {
      const kind = target?.kind || 'markdown';
      const result = await post<{ snapshot: string | null }>('/admin/api/file', {
        root: editor.root,
        path: editor.path,
        content: editor.content,
        snapshot: editor.snapshot,
        kind,
      });
      setEditor({ ...editor, original: editor.content, snapshot: result.snapshot, isNew: false });
      setNotice({ type: 'success', text: '源文件已保存，恢复快照已保留。前台预览可查看最新内容。' });
      if (!target) setBootstrap(await api('/admin/api/bootstrap'));
    } catch (error) {
      showError(error);
    } finally {
      setSaving(false);
    }
  }

  async function runCheck(scope: PublishScope) {
    setPublishing(true);
    setPublishResult(null);
    try {
      await AdminStore.flushServerSaves();
      const result = await post<PublishResult>('/admin/api/check', { scope });
      setPublishResult(result);
      setNotice({
        type: result.success ? 'success' : 'error',
        text: result.success ? '校验与构建通过，尚未提交或推送。' : result.error || '校验未通过。',
      });
      setWorkspace(await api('/admin/api/workspace'));
    } catch (error) {
      showError(error);
    } finally {
      setPublishing(false);
    }
  }

  async function changeArticle(item: BlogArticleItem, action: 'move' | 'delete') {
    setSaving(true);
    try {
      await post(`/admin/api/file/${action}`, { path: item.path, snapshot: item.snapshot });
      setDeleteTarget(null);
      setBootstrap(await api('/admin/api/bootstrap'));
      setNotice({
        type: 'success',
        text:
          action === 'delete'
            ? '文章已删除，原文件已备份至恢复快照。'
            : item.draft
              ? '已转为正式文章！点击顶部「发布上线」即可推送到 blog.xran.uk。'
              : '已退回本地草稿。',
      });
    } catch (error) {
      showError(error);
    } finally {
      setSaving(false);
    }
  }

  async function inspectMedia() {
    if (!mediaUrl.trim()) return;
    setMediaBusy(true);
    setMediaResult(null);
    try {
      setMediaResult(await post('/admin/api/media/usage', { url: mediaUrl.trim() }));
    } catch (error) {
      showError(error);
    } finally {
      setMediaBusy(false);
    }
  }

  async function uploadMedia() {
    setMediaBusy(true);
    setMediaResult(null);
    try {
      if (mediaFile && (!mediaFile.type.startsWith('image/') || mediaFile.size > 8 * 1024 * 1024)) {
        throw new Error('请选择不超过 8MB 的图片。');
      }
      if (!mediaFile && !/^https?:\/\//.test(mediaUrl.trim())) {
        throw new Error('请选择图片或填写完整的图片 URL。');
      }
      const body: Record<string, string> = { purpose };
      if (mediaFile) {
        body.filename = mediaFile.name;
        body.data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('图片读取失败。'));
          reader.readAsDataURL(mediaFile);
        });
      } else {
        body.url = mediaUrl.trim();
      }
      const result = await post<{ url: string }>('/admin/api/media/upload', body);
      if (!result.url) throw new Error('上传服务未返回图片地址。');
      setMediaResult({ ...result, uploaded: true });
      setMediaUrl(result.url);
      setMediaFile(null);
      setNotice({ type: 'success', text: '图片已上传，可复制地址到文章或图库数据。' });
    } catch (error) {
      showError(error);
    } finally {
      setMediaBusy(false);
    }
  }

  const noticeView = notice && (
    <div role="status" className={`admin-workspace-notice ${notice.type}`}>
      <span>
        {notice.type === 'error' ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
      </span>
      <span className="flex-1">{notice.text}</span>
      <button type="button" onClick={() => setNotice(null)} aria-label="关闭提示">
        <X className="w-4 h-4" />
      </button>
    </div>
  );

  const editorView = editor && (
    <>
      <div className="admin-card-header">
        <div>
          <h2>{editor.path}</h2>
          <p className="text-xs text-slate-500">{dirty ? '有未保存修改' : '已与源文件同步'}</p>
        </div>
        <button
          className="admin-btn admin-btn-primary admin-btn-sm"
          onClick={() => void saveEditor()}
          disabled={saving || !dirty}
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          保存源文件
        </button>
      </div>
      <textarea
        aria-label="源文件内容"
        className="admin-textarea admin-file-textarea"
        value={editor.content}
        onChange={(event) => setEditor({ ...editor, content: event.target.value })}
        spellCheck={false}
        disabled={saving}
      />
    </>
  );

  if (loading) {
    return (
      <div className="admin-page-body">
        <div className="admin-card p-8 flex items-center gap-2" role="status">
          <Loader2 className="w-4 h-4 animate-spin" />
          正在读取工作区…
        </div>
      </div>
    );
  }

  // 博客文章全屏分屏写作模式
  if (mode === 'blogPosts' && blogEditorState) {
    return (
      <AdminBlogEditor
        initialItem={blogEditorState.item}
        rawContent={blogEditorState.rawContent}
        existingCategories={existingCategories}
        existingTags={existingTags}
        onClose={() => {
          setBlogEditorState(null);
          void api<BootstrapData>('/admin/api/bootstrap').then(setBootstrap).catch(() => {});
        }}
        onSaved={() => {
          void api<BootstrapData>('/admin/api/bootstrap').then(setBootstrap).catch(() => {});
        }}
        onRequestPublish={(commitMessage) => {
          onOpenPublish?.('blog', commitMessage);
        }}
      />
    );
  }

  if (mode === 'overview') {
    return (
      <div className="admin-page-body space-y-5">
        <div className="admin-page-header">
          <div className="admin-page-title-group">
            <h1>
              <Server className="w-5 h-5" />
              发布与工作区
            </h1>
            <p>查看主页与博客的本地 Git 变更、预览状态，并支持按需单站或双站发布上线。</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              className="admin-btn admin-btn-secondary admin-btn-sm"
              disabled={publishing}
              onClick={() => setRevision((value) => value + 1)}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              刷新
            </button>
            <button
              className="admin-btn admin-btn-secondary admin-btn-sm"
              disabled={publishing}
              onClick={() => void runCheck('both')}
            >
              {publishing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              预检构建
            </button>
            <button
              className="admin-btn admin-btn-primary admin-btn-sm"
              disabled={publishing}
              onClick={() => onOpenPublish?.('both')}
            >
              <Rocket className="w-3.5 h-3.5" />
              发布上线
            </button>
          </div>
        </div>

        {noticeView}

        <div className="admin-workspace-grid">
          {(['blog', 'home'] as const).map((key) => (
            <article className="admin-card" key={key}>
              <div className="admin-card-header">
                <h2>
                  <GitBranch className="w-4 h-4" />
                  {key === 'home' ? '个人主页（xran.uk）' : '个人博客（blog.xran.uk）'}
                </h2>
                <div className="flex items-center gap-2">
                  <span className={`admin-badge ${workspace?.[key].git.dirty ? 'draft' : 'published'}`}>
                    {workspace?.[key].git.available === false
                      ? 'Git 不可用'
                      : workspace?.[key].git.dirty
                        ? '有本地变更'
                        : '工作区干净'}
                  </span>
                  <button
                    type="button"
                    className="admin-btn admin-btn-secondary admin-btn-sm"
                    onClick={() => onOpenPublish?.(key)}
                  >
                    发布此站
                  </button>
                </div>
              </div>
              <div className="admin-card-body space-y-2 text-xs">
                <p className="font-mono break-all">{workspace?.[key].root || '未找到仓库'}</p>
                <p>分支：{workspace?.[key].git.branch || '未知'}</p>
                <pre className="admin-workspace-status">
                  {workspace?.[key].git.available === false
                    ? '未读取到 Git 状态，请检查仓库目录。'
                    : workspace?.[key].git.status || '暂无 Git 变更'}
                </pre>
              </div>
            </article>
          ))}
        </div>

        <div className="admin-card">
          <div className="admin-card-header">
            <h2>
              <ExternalLink className="w-4 h-4" />
              本地预览
            </h2>
          </div>
          <div className="admin-card-body flex flex-wrap gap-3">
            {(['blog', 'home'] as const).map((key) => (
              <div key={key} className="flex items-center gap-2">
                <a
                  className="admin-btn admin-btn-secondary admin-btn-sm"
                  href={previews?.[key].url || '#'}
                  target="_blank"
                  rel="noreferrer"
                >
                  打开{key === 'home' ? '主页' : '博客'}预览
                </a>
                <span className="text-xs text-slate-500">
                  {previews?.[key].ok ? '服务已就绪' : '服务未连接'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {publishing && (
          <div className="admin-workspace-notice info" role="status">
            <Loader2 className="w-4 h-4 animate-spin" />
            正在执行预检构建，请等待结果…
          </div>
        )}
        {publishResult && (
          <div className="admin-card">
            <div className="admin-card-header">
              <h2>本次执行结果</h2>
            </div>
            <div className="admin-card-body space-y-3">
              {publishResult.error && <p className="text-sm text-red-500">{publishResult.error}</p>}
              {publishResult.steps?.map((step) => (
                <details key={step.name}>
                  <summary className="flex items-center gap-2 cursor-pointer text-sm">
                    {step.result?.success ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-red-500" />
                    )}
                    {step.name}
                  </summary>
                  <pre className="admin-workspace-status mt-2">{step.result?.output}</pre>
                </details>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (mode === 'media') {
    return (
      <div className="admin-page-body space-y-5">
        <div className="admin-page-title-group">
          <h1>
            <ImagePlus className="w-5 h-5" />
            媒体中心
          </h1>
          <p>检查两站图片引用，或上传新图片到图仓。</p>
        </div>
        {noticeView}
        <div className="admin-card admin-card-body space-y-4">
          <label className="block text-xs">
            图片地址
            <div className="flex flex-wrap gap-2 mt-2">
              <input
                className="admin-input flex-1 min-w-0"
                type="url"
                value={mediaUrl}
                onChange={(event) => setMediaUrl(event.target.value)}
                placeholder="https://…"
              />
              <button
                className="admin-btn admin-btn-secondary admin-btn-sm"
                onClick={() => void inspectMedia()}
                disabled={mediaBusy || !mediaUrl.trim()}
              >
                <Search className="w-4 h-4" />
                检查引用
              </button>
            </div>
          </label>
          <label className="block text-xs">
            选择图片（不超过 8MB）
            <input
              className="block mt-2 max-w-full"
              type="file"
              accept="image/*"
              onChange={(event) => setMediaFile(event.target.files?.[0] || null)}
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs">
              用途
              <select
                className="admin-select ml-2"
                value={purpose}
                onChange={(event) => setPurpose(event.target.value)}
              >
                <option value="post">文章插图</option>
                <option value="cover">文章封面</option>
                <option value="wallpaper">图库</option>
              </select>
            </label>
            <button
              className="admin-btn admin-btn-primary admin-btn-sm"
              onClick={() => void uploadMedia()}
              disabled={mediaBusy || (!mediaFile && !mediaUrl.trim())}
            >
              {mediaBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Cloud className="w-4 h-4" />}
              上传到图仓
            </button>
          </div>
          {mediaResult && (
            <div className="admin-media-result text-xs space-y-2">
              <p className="font-mono break-all">{mediaResult.url}</p>
              {mediaResult.uploaded ? (
                <button
                  className="admin-btn admin-btn-secondary admin-btn-sm"
                  onClick={() => {
                    void navigator.clipboard
                      .writeText(mediaResult.url || '')
                      .then(() => setNotice({ type: 'success', text: '图片地址已复制。' }))
                      .catch(showError);
                  }}
                >
                  复制图片地址
                </button>
              ) : mediaResult.matches?.length ? (
                <ul className="space-y-1">
                  {mediaResult.matches.map((match) => (
                    <li key={match}>{match}</li>
                  ))}
                </ul>
              ) : (
                <p>两个仓库中均未找到引用。</p>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (target) {
    return (
      <div className="admin-page-body space-y-5">
        <div className="admin-page-title-group">
          <h1>
            <FileCode2 className="w-5 h-5" />
            {target.label}
          </h1>
          <p>保存后前台预览读取最新数据，点击顶部「发布上线」同步至线上站点。</p>
        </div>
        {noticeView}
        {editor ? (
          <div className="admin-card admin-file-modal">{editorView}</div>
        ) : (
          <button className="admin-btn admin-btn-secondary" onClick={() => setRevision((value) => value + 1)}>
            重新读取文件
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="admin-page-body space-y-5">
      <div className="admin-page-header">
        <div className="admin-page-title-group">
          <h1>
            <FileCode2 className="w-5 h-5" />
            {mode === 'blogPosts' ? '博客文章（blog.xran.uk）' : '博客页面'}
          </h1>
          <p>
            {mode === 'blogPosts'
              ? `共 ${bootstrap?.blog.posts.length || 0} 篇正式文章、${bootstrap?.blog.drafts.length || 0} 篇草稿；点击「发表新文章」进入分屏编辑器并支持一键推送上线。`
              : '编辑博客的关于、项目、友链等独立页面。'}
          </p>
        </div>
        {mode === 'blogPosts' && (
          <button
            type="button"
            className="admin-btn admin-btn-primary admin-btn-sm"
            onClick={() => setBlogEditorState({ item: null, rawContent: '' })}
          >
            <PenSquare className="w-4 h-4" />
            发表新文章
          </button>
        )}
      </div>

      {noticeView}

      <div className="flex flex-wrap items-center gap-2">
        <label className="admin-search-wrap flex-1 min-w-[220px]">
          <Search className="w-4 h-4" />
          <input
            className="admin-input"
            aria-label="搜索博客文件"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索标题、分类、标签或文件名"
          />
        </label>
        {mode === 'blogPosts' && (
          <div className="flex items-center gap-1 text-xs">
            {(
              [
                ['all', '全部'],
                ['published', '正式文章'],
                ['draft', '草稿'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`px-2.5 py-1.5 rounded border transition-colors ${
                  statusFilter === val
                    ? 'border-sakura-400 bg-sakura-50 dark:bg-sakura-950/50 text-sakura-700 dark:text-sakura-200 font-medium'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="admin-card">
        <div className="admin-table-container">
          <table className="admin-table">
            <thead>
              <tr>
                <th>标题与摘要</th>
                <th>日期 / 分类</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.path}>
                  <td>
                    <button
                      type="button"
                      onClick={() =>
                        void (mode === 'blogPosts' ? openBlogArticle(item) : openRawEditor(item))
                      }
                      className="text-left hover:text-sakura-600 transition-colors"
                    >
                      <strong>{item.title}</strong>
                    </button>
                    <p className="text-xs text-slate-500 mt-1 line-clamp-1">{item.summary}</p>
                    <p className="text-[11px] font-mono text-slate-400 mt-0.5">{item.path}</p>
                  </td>
                  <td className="text-xs font-mono whitespace-nowrap">
                    <div>{item.date || '—'}</div>
                    {item.category && <div className="text-sakura-600 dark:text-sakura-300 mt-0.5 font-sans">{item.category}</div>}
                  </td>
                  <td className="whitespace-nowrap">
                    <span className={`admin-badge whitespace-nowrap ${item.draft ? 'draft' : 'published'}`}>
                      {item.draft ? '草稿' : '已发布'}
                    </span>
                  </td>
                  <td className="whitespace-nowrap">
                    <div className="flex items-center flex-nowrap gap-1.5">
                      <button
                        type="button"
                        className="admin-btn admin-btn-secondary admin-btn-sm"
                        disabled={saving}
                        onClick={() =>
                          void (mode === 'blogPosts' ? openBlogArticle(item) : openRawEditor(item))
                        }
                      >
                        编辑
                      </button>
                      {mode === 'blogPosts' && (
                        <>
                          <button
                            type="button"
                            className="px-2 py-1 rounded text-xs text-[var(--admin-text-muted)] hover:text-[var(--admin-accent)] hover:bg-[var(--admin-accent-soft)] transition-colors"
                            disabled={saving}
                            onClick={() => void changeArticle(item, 'move')}
                          >
                            {item.path.startsWith('source/_drafts/') ? '转正式' : '转草稿'}
                          </button>
                          <button
                            type="button"
                            className="admin-icon-btn !w-7 !h-7 text-[var(--admin-text-faint)] hover:text-red-500"
                            aria-label={`删除 ${item.title}`}
                            disabled={saving}
                            onClick={() => setDeleteTarget(item)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!items.length && (
                <tr>
                  <td colSpan={4} className="text-center py-10 text-slate-500">
                    没有匹配内容
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 博客页面源码编辑弹窗 */}
      <Dialog.Root open={Boolean(editor)} onOpenChange={(open) => { if (!open) closeEditor(); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="admin-modal-overlay" />
          <Dialog.Content className="admin-workspace-dialog admin-file-modal">
            <Dialog.Title className="sr-only">编辑博客源文件</Dialog.Title>
            <Dialog.Description className="sr-only">保存前校验格式，并检查外部修改冲突。</Dialog.Description>
            {noticeView}
            {editorView}
            <div className="p-4 flex justify-end">
              <button className="admin-btn admin-btn-secondary admin-btn-sm" disabled={saving} onClick={closeEditor}>
                关闭编辑器
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* 删除确认弹窗 */}
      <Dialog.Root open={Boolean(deleteTarget)} onOpenChange={(open) => { if (!saving && !open) setDeleteTarget(null); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="admin-modal-overlay" />
          <Dialog.Content className="admin-workspace-dialog p-6 space-y-4">
            <Dialog.Title className="font-semibold">删除文章源文件</Dialog.Title>
            <Dialog.Description className="text-sm text-slate-500">
              删除《{deleteTarget?.title}》前会自动保留恢复快照；线上内容在推送上线后更新。
            </Dialog.Description>
            <div className="flex justify-end gap-2">
              <Dialog.Close className="admin-btn admin-btn-secondary admin-btn-sm" disabled={saving}>
                取消
              </Dialog.Close>
              <button
                className="admin-btn admin-btn-danger admin-btn-sm"
                disabled={saving}
                onClick={() => {
                  if (deleteTarget) void changeArticle(deleteTarget, 'delete');
                }}
              >
                确认删除
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
};
