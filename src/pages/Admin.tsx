import '../styles/admin.css';
import '../lib/buffer-polyfill';
import React, { useCallback, useEffect, useState } from 'react';
import { AdminStore } from '../lib/admin-store';
import { ToastProvider } from '../components/admin/AdminToast';
import { AdminLayout, type AdminViewType } from '../components/admin/AdminLayout';
import { AdminOverview } from '../components/admin/AdminOverview';
import { AdminDiaries } from '../components/admin/AdminDiaries';
import { AdminRecords } from '../components/admin/AdminRecords';
import { AdminFriends } from '../components/admin/AdminFriends';
import { AdminTaxonomy } from '../components/admin/AdminTaxonomy';
import { AdminSettings } from '../components/admin/AdminSettings';
import { AdminFileEditor } from '../components/admin/AdminFileEditor';
import { AdminEditor } from '../components/admin/AdminEditor';
import { AdminWorkspace } from '../components/admin/AdminWorkspace';
import { AdminPublishDialog, type PublishScope } from '../components/admin/AdminPublishDialog';

export const Admin: React.FC = () => {
  const [blogComposeNonce, setBlogComposeNonce] = useState(0);
  const [blogOpenPath, setBlogOpenPath] = useState<string | null>(null);
  const [blogEditorActive, setBlogEditorActive] = useState(false);
  const [publishDialog, setPublishDialog] = useState<{
    open: boolean;
    scope: PublishScope;
    message: string;
  }>({ open: false, scope: 'blog', message: '' });

  const [currentView, setCurrentView] = useState<AdminViewType>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('action') === 'new-blog') return 'blogPosts';
    const saved = sessionStorage.getItem('xingranya-admin-view');
    const views: AdminViewType[] = [
      'overview', 'diaries', 'records', 'friends', 'taxonomy',
      'settings', 'fileEditor', 'workspace', 'blogPosts', 'blogPages',
      'media', 'homeProjects', 'homeWallpapers', 'blogLinks', 'blogMasonry',
    ];
    return views.includes(saved as AdminViewType) ? (saved as AdminViewType) : 'overview';
  });

  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const readSource = useCallback(async () => {
    setLoading(true);
    const loaded = await AdminStore.hydrateFromServer();
    setReady(loaded);
    setLoadError(loaded ? '' : AdminStore.getServerSync().error);
    setLoading(false);
  }, []);

  useEffect(() => {
    void readSource();
  }, [readSource]);

  // 支持通过 /admin?action=new-blog 或 /admin?action=publish 直达写作与发布
  useEffect(() => {
    if (!ready) return;
    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    if (action === 'new-blog') {
      setCurrentView('blogPosts');
      setBlogOpenPath(null);
      setBlogComposeNonce((n) => n + 1);
      window.history.replaceState({}, '', '/admin');
    } else if (action === 'publish') {
      setPublishDialog({ open: true, scope: 'blog', message: '' });
      window.history.replaceState({}, '', '/admin');
    }
  }, [ready]);

  const [editorState, setEditorState] = useState<{
    type: 'post' | 'diary';
    slug?: string;
  } | null>(null);

  useEffect(() => {
    sessionStorage.setItem(
      'xingranya-admin-view',
      currentView === 'editor' ? 'diaries' : currentView,
    );
  }, [currentView, editorState]);

  // 打开主页手记/文稿编辑器
  const handleOpenEditor = (type: 'post' | 'diary', slug?: string) => {
    if (!window.dispatchEvent(new Event('admin:before-navigate', { cancelable: true }))) return;
    setEditorState({ type, slug });
    setCurrentView('editor');
  };

  // 一键写新博客文章（或直达某篇博客文章）
  const handleWriteBlogPost = useCallback((articlePath?: string) => {
    if (!window.dispatchEvent(new Event('admin:before-navigate', { cancelable: true }))) return;
    setEditorState(null);
    setCurrentView('blogPosts');
    if (articlePath) {
      setBlogOpenPath(articlePath);
    } else {
      setBlogOpenPath(null);
      setBlogComposeNonce((n) => n + 1);
    }
  }, []);

  // 打开全局发布上线弹窗
  const handleOpenPublish = useCallback((scope: PublishScope = 'blog', message = '') => {
    setPublishDialog({ open: true, scope, message });
  }, []);

  const handleCloseEditor = () => {
    setEditorState(null);
    setCurrentView('diaries');
  };

  const handleNavigate = (view: AdminViewType) => {
    if (!window.dispatchEvent(new Event('admin:before-navigate', { cancelable: true }))) return;
    setEditorState(null);
    setBlogOpenPath(null);
    setCurrentView(view);
  };

  if (!ready) {
    return (
      <main className="admin-page-body max-w-xl mx-auto py-12">
        <div className="admin-card p-6 space-y-4" role="status">
          <h1 className="text-lg font-semibold">
            {loading ? '正在读取本地源文件…' : '后台暂时无法连接'}
          </h1>
          <p className="text-sm text-slate-500">
            {loading ? '读取完成后即可编辑个人主页与博客。' : loadError || '请使用 npm run admin（或 pnpm admin）启动本地后台。'}
          </p>
          {!loading && (
            <button className="admin-btn admin-btn-primary" onClick={() => void readSource()}>
              重新连接
            </button>
          )}
        </div>
      </main>
    );
  }

  return (
    <ToastProvider>
      <AdminLayout
        currentView={currentView}
        isEditorActive={currentView === 'editor' || (currentView === 'blogPosts' && blogEditorActive)}
        onNavigate={handleNavigate}
        onOpenEditor={handleOpenEditor}
        onWriteBlogPost={() => handleWriteBlogPost()}
        onOpenPublish={(scope) => handleOpenPublish(scope)}
      >
        {currentView === 'overview' && (
          <AdminOverview
            onNavigate={handleNavigate}
            onWriteBlogPost={handleWriteBlogPost}
            onOpenPublish={(scope) => handleOpenPublish(scope)}
          />
        )}
        {currentView === 'diaries' && <AdminDiaries onOpenEditor={handleOpenEditor} />}
        {currentView === 'records' && <AdminRecords />}
        {currentView === 'friends' && <AdminFriends />}
        {currentView === 'taxonomy' && <AdminTaxonomy />}
        {currentView === 'settings' && <AdminSettings />}
        {currentView === 'fileEditor' && <AdminFileEditor />}
        {currentView === 'workspace' && (
          <AdminWorkspace mode="overview" onOpenPublish={handleOpenPublish} />
        )}
        {currentView === 'blogPosts' && (
          <AdminWorkspace
            mode="blogPosts"
            composeNonce={blogComposeNonce}
            openArticlePath={blogOpenPath}
            onClearOpenArticlePath={() => setBlogOpenPath(null)}
            onOpenPublish={handleOpenPublish}
            onBlogEditorActiveChange={setBlogEditorActive}
          />
        )}
        {currentView === 'blogPages' && (
          <AdminWorkspace mode="blogPages" onOpenPublish={handleOpenPublish} />
        )}
        {currentView === 'media' && <AdminWorkspace mode="media" />}
        {currentView === 'homeProjects' && <AdminWorkspace mode="homeProjects" />}
        {currentView === 'homeWallpapers' && <AdminWorkspace mode="homeWallpapers" />}
        {currentView === 'blogLinks' && <AdminWorkspace mode="blogLinks" />}
        {currentView === 'blogMasonry' && <AdminWorkspace mode="blogMasonry" />}
        {currentView === 'editor' && editorState && (
          <AdminEditor
            type={editorState.type}
            slug={editorState.slug}
            onBack={handleCloseEditor}
            onPublishHome={(msg) => handleOpenPublish('home', msg)}
          />
        )}
      </AdminLayout>

      <AdminPublishDialog
        open={publishDialog.open}
        onOpenChange={(open) => setPublishDialog((prev) => ({ ...prev, open }))}
        defaultScope={publishDialog.scope}
        defaultMessage={publishDialog.message}
      />
    </ToastProvider>
  );
};

export default Admin;
