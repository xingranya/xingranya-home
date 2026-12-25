import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getAdminPostHeaders } from '../../lib/admin-store';
import matter from 'gray-matter';
import {
  AlertTriangle,
  ArrowLeft,
  Bold,
  CheckCircle2,
  Code,
  Columns,
  Edit3,
  Eye,
  FileCode2,
  FolderPlus,
  History,
  ImagePlus,
  Italic,
  Link as LinkIcon,
  List,
  Loader2,
  Quote,
  Rocket,
  Save,
  SlidersHorizontal,
  Table,
  Tag,
  Upload,
} from 'lucide-react';
import { MarkdownRenderer } from '../markdown/MarkdownRenderer';

export interface BlogArticleItem {
  path: string;
  slug: string;
  title: string;
  date: string;
  summary: string;
  draft: boolean;
  snapshot: string | null;
  tags?: string[];
  category?: string;
  frontmatter?: Record<string, unknown>;
}

interface AdminBlogEditorProps {
  initialItem: BlogArticleItem | null;
  rawContent: string;
  existingCategories: string[];
  existingTags: string[];
  onClose: () => void;
  onSaved: (savedPath: string, snapshot: string | null, isDraft: boolean) => void;
  onRequestPublish: (commitMessage: string) => void;
}

export function formatShanghaiDateTime(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value || '00';
  return `${pick('year')}-${pick('month')}-${pick('day')} ${pick('hour')}:${pick('minute')}:${pick('second')}`;
}

function sanitizeSlug(input: string): string {
  const cleaned = input
    .trim()
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || `post-${Date.now()}`;
}

function toStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  if (typeof value === 'string' && value.trim()) {
    return value
      .split(/[,，]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

function parseFrontmatterDate(value: unknown): string {
  if (!value) return formatShanghaiDateTime();
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return formatShanghaiDateTime(value);
  }
  return String(value).trim() || formatShanghaiDateTime();
}

interface LocalDraftSnapshot {
  savedAt: number;
  title: string;
  slug: string;
  date: string;
  banner: string;
  cover: string;
  description: string;
  categoriesInput: string;
  tagsInput: string;
  body: string;
}

const COVER_PRESETS = [
  { label: '暗色默认', path: '/images/home-banner-dark.webp' },
  { label: '亮色默认', path: '/images/home-banner-light.webp' },
] as const;

function resolveCoverPreviewUrl(coverPath: string): string {
  const trimmed = coverPath.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('data:')) return trimmed;
  if (trimmed.startsWith('/')) return `https://blog.xran.uk${trimmed}`;
  return trimmed;
}

function formatClockTime(timestamp: number): string {
  const d = new Date(timestamp);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const AdminBlogEditor: React.FC<AdminBlogEditorProps> = ({
  initialItem,
  rawContent,
  existingCategories,
  existingTags,
  onClose,
  onSaved,
  onRequestPublish,
}) => {
  const isCreate = !initialItem;
  const parsedInitial = useMemo(() => {
    if (!rawContent) {
      return { data: {} as Record<string, unknown>, content: '' };
    }
    try {
      const parsed = matter(rawContent);
      return { data: parsed.data as Record<string, unknown>, content: parsed.content.replace(/^\n+/, '') };
    } catch {
      return { data: {} as Record<string, unknown>, content: rawContent };
    }
  }, [rawContent]);

  const initialPath = initialItem?.path || '';
  const initialSlug = initialItem?.slug || '';
  const initialDraft = initialItem ? initialItem.path.startsWith('source/_drafts/') : false;

  const [currentPath, setCurrentPath] = useState(initialPath);
  const [snapshot, setSnapshot] = useState<string | null>(initialItem?.snapshot ?? null);
  const [title, setTitle] = useState(String(parsedInitial.data.title || initialItem?.title || ''));
  const [slug, setSlug] = useState(initialSlug);
  const [slugTouched, setSlugTouched] = useState(!isCreate);
  const [date, setDate] = useState(parseFrontmatterDate(parsedInitial.data.date));
  const [banner, setBanner] = useState(String(parsedInitial.data.banner || ''));
  const [cover, setCover] = useState(String(parsedInitial.data.cover || '/images/home-banner-dark.webp'));
  const [description, setDescription] = useState(String(parsedInitial.data.description || ''));
  const [categoriesInput, setCategoriesInput] = useState(
    toStringArray(parsedInitial.data.categories).join(', ') || existingCategories[0] || '技术分享',
  );
  const [tagsInput, setTagsInput] = useState(toStringArray(parsedInitial.data.tags).join(', '));
  const [body, setBody] = useState(parsedInitial.content);
  const [extraFields] = useState<Record<string, unknown>>(() => {
    const rest = { ...parsedInitial.data };
    for (const key of ['title', 'date', 'banner', 'cover', 'description', 'categories', 'tags', 'draft']) {
      delete rest[key];
    }
    return rest;
  });

  const [viewMode, setViewMode] = useState<'split' | 'edit' | 'preview' | 'raw'>('split');
  const [rawDraftText, setRawDraftText] = useState(rawContent);
  const [metaOpen, setMetaOpen] = useState(isCreate);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [coverPreviewState, setCoverPreviewState] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [savedPath, setSavedPath] = useState(initialPath);
  const [savedIsDraft, setSavedIsDraft] = useState(initialDraft);
  const [recoverableDraft, setRecoverableDraft] = useState<LocalDraftSnapshot | null>(null);
  const [lastAutoSavedAt, setLastAutoSavedAt] = useState<number | null>(null);

  const draftStorageKey = `xran_blog_draft_${initialPath || 'new'}`;
  const initialFingerprint = useMemo(
    () =>
      JSON.stringify({
        title: String(parsedInitial.data.title || initialItem?.title || ''),
        body: parsedInitial.content,
        cover: String(parsedInitial.data.cover || '/images/home-banner-dark.webp'),
        description: String(parsedInitial.data.description || ''),
      }),
    [parsedInitial, initialItem?.title],
  );

  // 初始化时检查是否存在上次未保存的本地自动暂存草稿
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(draftStorageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<LocalDraftSnapshot>;
      if (!parsed || typeof parsed.savedAt !== 'number') return;
      const draftBody = String(parsed.body || '');
      const draftTitle = String(parsed.title || '');
      if (!draftBody.trim() && !draftTitle.trim()) return;
      const draftFingerprint = JSON.stringify({
        title: draftTitle,
        body: draftBody,
        cover: String(parsed.cover || '/images/home-banner-dark.webp'),
        description: String(parsed.description || ''),
      });
      if (draftFingerprint !== initialFingerprint) {
        setRecoverableDraft({
          savedAt: parsed.savedAt,
          title: draftTitle,
          slug: String(parsed.slug || ''),
          date: String(parsed.date || ''),
          banner: String(parsed.banner || ''),
          cover: String(parsed.cover || '/images/home-banner-dark.webp'),
          description: String(parsed.description || ''),
          categoriesInput: String(parsed.categoriesInput || ''),
          tagsInput: String(parsed.tagsInput || ''),
          body: draftBody,
        });
      }
    } catch {
      // 忽略损坏的本地缓存
    }
  }, [draftStorageKey, initialFingerprint]);

  // 编辑时防抖自动暂存到 localStorage，防止刷新或意外关闭丢稿
  useEffect(() => {
    if (typeof window === 'undefined' || viewMode === 'raw') return;
    const currentFingerprint = JSON.stringify({
      title,
      body,
      cover,
      description,
    });
    if (currentFingerprint === initialFingerprint || (!title.trim() && !body.trim())) return;

    const timer = window.setTimeout(() => {
      try {
        const payload: LocalDraftSnapshot = {
          savedAt: Date.now(),
          title,
          slug,
          date,
          banner,
          cover,
          description,
          categoriesInput,
          tagsInput,
          body,
        };
        window.localStorage.setItem(draftStorageKey, JSON.stringify(payload));
        setLastAutoSavedAt(payload.savedAt);
      } catch {
        // 存储配额不足时静默跳过
      }
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [
    draftStorageKey,
    initialFingerprint,
    viewMode,
    title,
    slug,
    date,
    banner,
    cover,
    description,
    categoriesInput,
    tagsInput,
    body,
  ]);

  useEffect(() => {
    setCoverPreviewState('loading');
  }, [cover]);

  const restoreLocalDraft = () => {
    if (!recoverableDraft) return;
    setTitle(recoverableDraft.title);
    if (recoverableDraft.slug) {
      setSlug(recoverableDraft.slug);
      setSlugTouched(true);
    }
    if (recoverableDraft.date) setDate(recoverableDraft.date);
    setBanner(recoverableDraft.banner);
    setCover(recoverableDraft.cover);
    setDescription(recoverableDraft.description);
    if (recoverableDraft.categoriesInput) setCategoriesInput(recoverableDraft.categoriesInput);
    setTagsInput(recoverableDraft.tagsInput);
    setBody(recoverableDraft.body);
    setRecoverableDraft(null);
    setNotice({ type: 'info', text: '已恢复上次本地自动暂存的草稿内容。' });
  };

  const dismissLocalDraft = () => {
    setRecoverableDraft(null);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(draftStorageKey);
      } catch {
        // 忽略清理异常
      }
    }
  };

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const inlineImageInputRef = useRef<HTMLInputElement | null>(null);

  const buildMarkdown = useCallback(
    (asDraft: boolean): string => {
      if (viewMode === 'raw') return rawDraftText;
      const categories = toStringArray(categoriesInput);
      const tags = toStringArray(tagsInput);
      const effectiveTitle = title.trim() || '未命名文章';
      const effectiveBanner = banner.trim() || effectiveTitle;
      const frontmatter: Record<string, unknown> = {
        ...extraFields,
        title: effectiveTitle,
        date: date.trim() || formatShanghaiDateTime(),
        banner: effectiveBanner,
        cover: cover.trim() || '/images/home-banner-dark.webp',
        categories: categories.length ? categories : ['技术分享'],
        tags: tags.length ? tags : ['笔记'],
      };
      if (description.trim()) {
        frontmatter.description = description.trim();
      }
      if (asDraft) {
        frontmatter.draft = true;
      }
      return matter.stringify(body.endsWith('\n') ? body : `${body}\n`, frontmatter);
    },
    [viewMode, rawDraftText, categoriesInput, tagsInput, title, banner, extraFields, date, cover, description, body],
  );

  // 实时同步结构化表单校验（严格对齐 xingranya-blog/scripts/validate-posts.js）
  const validationErrors = useMemo(() => {
    const errors: string[] = [];
    if (!title.trim()) errors.push('请填写文章标题');
    if (!banner.trim() && !title.trim()) errors.push('横幅文案不能为空');
    if (!cover.trim()) errors.push('请填写或上传封面图（可使用默认站内封面）');
    if (toStringArray(categoriesInput).length === 0) errors.push('请至少填写一个分类');
    if (toStringArray(tagsInput).length === 0) errors.push('请至少填写一个标签');
    if (!body.trim()) errors.push('请填写正文内容');
    return errors;
  }, [title, banner, cover, categoriesInput, tagsInput, body]);

  const wordCount = useMemo(() => body.replace(/\s+/g, '').length, [body]);
  const readingMinutes = useMemo(() => Math.max(1, Math.ceil(wordCount / 320)), [wordCount]);
  const coverPreviewUrl = useMemo(() => resolveCoverPreviewUrl(cover), [cover]);

  const switchToRaw = () => {
    setRawDraftText(buildMarkdown(savedIsDraft));
    setViewMode('raw');
  };

  const switchFromRaw = (nextMode: 'split' | 'edit' | 'preview') => {
    if (viewMode === 'raw') {
      try {
        const parsed = matter(rawDraftText);
        const data = parsed.data as Record<string, unknown>;
        if (data.title) setTitle(String(data.title));
        if (data.date) setDate(parseFrontmatterDate(data.date));
        if (data.banner !== undefined) setBanner(String(data.banner || ''));
        if (data.cover !== undefined) setCover(String(data.cover || ''));
        if (data.description !== undefined) setDescription(String(data.description || ''));
        if (data.categories) setCategoriesInput(toStringArray(data.categories).join(', '));
        if (data.tags) setTagsInput(toStringArray(data.tags).join(', '));
        setBody(parsed.content.replace(/^\n+/, ''));
      } catch {
        setNotice({ type: 'error', text: 'Frontmatter YAML 语法有误，请检查后再切换可视化模式。' });
        return;
      }
    }
    setViewMode(nextMode);
  };

  const insertAtCursor = useCallback(
    (prefix: string, suffix = '', placeholder = '') => {
      const textarea = textareaRef.current;
      if (!textarea) {
        setBody((prev) => `${prev}${prefix}${placeholder}${suffix}`);
        return;
      }
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const selected = body.slice(start, end) || placeholder;
      const next = `${body.slice(0, start)}${prefix}${selected}${suffix}${body.slice(end)}`;
      setBody(next);
      requestAnimationFrame(() => {
        textarea.focus();
        textarea.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
      });
    },
    [body],
  );

  const uploadImageFile = useCallback(
    async (file: File, purpose: 'cover' | 'post') => {
      if (!file.type.startsWith('image/')) {
        setNotice({ type: 'error', text: '仅支持上传图片文件。' });
        return null;
      }
      if (file.size > 8 * 1024 * 1024) {
        setNotice({ type: 'error', text: '图片不能超过 8MB。' });
        return null;
      }
      setUploading(true);
      setNotice({ type: 'info', text: `正在上传${purpose === 'cover' ? '封面图' : '插图'}到图仓…` });
      try {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('图片读取失败。'));
          reader.readAsDataURL(file);
        });
        const response = await fetch('/admin/api/media/upload', {
          method: 'POST',
          headers: getAdminPostHeaders(),
          body: JSON.stringify({ filename: file.name, data: dataUrl, purpose }),
        });
        const payload = (await response.json()) as { success: boolean; data?: { url: string }; error?: string };
        if (!response.ok || !payload.success || !payload.data?.url) {
          throw new Error(payload.error || '图仓上传失败，请确认使用 pnpm admin / npm run admin 启动。');
        }
        setNotice({ type: 'success', text: '图片上传成功！' });
        return payload.data.url;
      } catch (error) {
        setNotice({ type: 'error', text: error instanceof Error ? error.message : String(error) });
        return null;
      } finally {
        setUploading(false);
      }
    },
    [],
  );

  const handlePaste = useCallback(
    async (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (!file) continue;
          event.preventDefault();
          const url = await uploadImageFile(file, 'post');
          if (url) insertAtCursor(`![配图](${url})\n`);
          return;
        }
      }
    },
    [uploadImageFile, insertAtCursor],
  );

  const handleDrop = useCallback(
    async (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      setIsDragOver(false);
      const files = Array.from(event.dataTransfer?.files || []).filter((file) =>
        file.type.startsWith('image/'),
      );
      if (files.length === 0) return;
      for (const file of files) {
        const url = await uploadImageFile(file, 'post');
        if (url) insertAtCursor(`![${file.name.replace(/\.[^.]+$/, '')}](${url})\n`);
      }
    },
    [uploadImageFile, insertAtCursor],
  );

  const saveArticle = useCallback(
    async (asDraft: boolean, publishAfter: boolean) => {
      if (saving) return;
      if (!asDraft && viewMode !== 'raw' && validationErrors.length > 0) {
        setNotice({ type: 'error', text: `正式发表前请先补全：${validationErrors.join('；')}` });
        setMetaOpen(true);
        return;
      }

      const finalSlug = sanitizeSlug(slug || title);
      if (!slug) setSlug(finalSlug);
      const targetDir = asDraft ? 'source/_drafts' : 'source/_posts';
      const targetPath = currentPath && currentPath.startsWith(`${targetDir}/`)
        ? currentPath
        : `${targetDir}/${finalSlug}.md`;
      const markdown = buildMarkdown(asDraft);

      setSaving(true);
      setNotice(null);
      try {
        let nextPath = targetPath;
        let nextSnapshot = snapshot;

        // 如果目录发生变化（草稿 <-> 正式文章）且原文件已存在，先移动再写入最新内容
        if (currentPath && currentPath !== targetPath && currentPath.startsWith('source/_')) {
          const sameSlugInOtherDir =
            currentPath.replace(/^source\/_(posts|drafts)\//, '') === `${finalSlug}.md`;
          if (sameSlugInOtherDir) {
            const moveRes = await fetch('/admin/api/file/move', {
              method: 'POST',
              headers: getAdminPostHeaders(),
              body: JSON.stringify({ path: currentPath, snapshot }),
            });
            const movePayload = (await moveRes.json()) as {
              success: boolean;
              data?: { path: string; snapshot: string | null };
              error?: string;
            };
            if (!moveRes.ok || !movePayload.success || !movePayload.data) {
              throw new Error(movePayload.error || '切换文章状态失败。');
            }
            nextPath = movePayload.data.path;
            nextSnapshot = movePayload.data.snapshot;
          } else {
            nextSnapshot = null;
          }
        }

        const saveRes = await fetch('/admin/api/file', {
          method: 'POST',
          headers: getAdminPostHeaders(),
          body: JSON.stringify({
            root: 'blog',
            path: nextPath,
            content: markdown,
            snapshot: nextPath === currentPath || nextPath === targetPath ? nextSnapshot : null,
            kind: 'markdown',
          }),
        });
        const savePayload = (await saveRes.json()) as {
          success: boolean;
          data?: { path: string; snapshot: string | null };
          error?: string;
        };
        if (!saveRes.ok || !savePayload.success || !savePayload.data) {
          throw new Error(savePayload.error || '保存博客源文件失败。');
        }

        setCurrentPath(savePayload.data.path);
        setSnapshot(savePayload.data.snapshot);
        setSavedPath(savePayload.data.path);
        setSavedIsDraft(asDraft);
        setRecoverableDraft(null);
        setLastAutoSavedAt(null);
        if (typeof window !== 'undefined') {
          try {
            window.localStorage.removeItem(draftStorageKey);
          } catch {
            // 忽略清理异常
          }
        }
        onSaved(savePayload.data.path, savePayload.data.snapshot, asDraft);

        if (publishAfter) {
          setNotice({ type: 'success', text: '文章已保存为正式文章，正在打开发布上线窗口…' });
          onRequestPublish(`feat(post): 发表文章《${title.trim() || finalSlug}》`);
        } else {
          setNotice({
            type: 'success',
            text: asDraft
              ? `已存为本地草稿（${savePayload.data.path}）。`
              : `正式文章已保存（${savePayload.data.path}），点击右侧「发表并推送上线」即可更新线上博客！`,
          });
        }
      } catch (error) {
        setNotice({ type: 'error', text: error instanceof Error ? error.message : String(error) });
      } finally {
        setSaving(false);
      }
    },
    [saving, viewMode, validationErrors, slug, title, currentPath, buildMarkdown, snapshot, draftStorageKey, onSaved, onRequestPublish],
  );

  // Ctrl+S 快捷保存
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void saveArticle(savedIsDraft, false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saveArticle, savedIsDraft]);

  const appendTag = (tagName: string) => {
    const list = toStringArray(tagsInput);
    if (list.includes(tagName)) return;
    setTagsInput([...list, tagName].join(', '));
  };

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] bg-[var(--admin-bg)]">
      {/* 编辑器顶部操作栏 */}
      <div className="px-4 py-2.5 bg-[var(--admin-surface)] border-b border-[var(--admin-border)] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 flex-1 min-w-[220px]">
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-[var(--admin-text-muted)] hover:text-[var(--admin-text-main)] hover:bg-[var(--admin-surface-subtle)] transition-colors"
            title="返回博客文章列表"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <input
            type="text"
            value={title}
            onChange={(event) => {
              const nextTitle = event.target.value;
              setTitle(nextTitle);
              if (!banner.trim() || banner === title) setBanner(nextTitle);
              if (!slugTouched) setSlug(sanitizeSlug(nextTitle));
            }}
            placeholder="输入博客文章标题…"
            className="flex-1 min-w-0 bg-transparent text-base font-bold text-[var(--admin-text-main)] placeholder-[var(--admin-text-faint)] outline-none"
          />
          <span className={`admin-badge shrink-0 ${savedIsDraft ? 'draft' : 'published'}`}>
            {savedPath ? (savedIsDraft ? '本地草稿' : '正式文章') : '新建博客文章'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* 编辑/分屏/预览切换 */}
          <div className="hidden md:flex items-center bg-[var(--admin-surface-subtle)] p-0.5 rounded-lg border border-[var(--admin-border)] text-xs">
            <button
              type="button"
              onClick={() => switchFromRaw('edit')}
              className={`px-2 py-1 rounded flex items-center gap-1 transition-colors ${viewMode === 'edit' ? 'bg-[var(--admin-surface)] text-[var(--admin-accent)] font-medium shadow-2xs' : 'text-[var(--admin-text-muted)]'}`}
            >
              <Edit3 className="w-3.5 h-3.5" /> 编辑
            </button>
            <button
              type="button"
              onClick={() => switchFromRaw('split')}
              className={`px-2 py-1 rounded flex items-center gap-1 transition-colors ${viewMode === 'split' ? 'bg-[var(--admin-surface)] text-[var(--admin-accent)] font-medium shadow-2xs' : 'text-[var(--admin-text-muted)]'}`}
            >
              <Columns className="w-3.5 h-3.5" /> 分屏
            </button>
            <button
              type="button"
              onClick={() => switchFromRaw('preview')}
              className={`px-2 py-1 rounded flex items-center gap-1 transition-colors ${viewMode === 'preview' ? 'bg-[var(--admin-surface)] text-[var(--admin-accent)] font-medium shadow-2xs' : 'text-[var(--admin-text-muted)]'}`}
            >
              <Eye className="w-3.5 h-3.5" /> 预览
            </button>
          </div>

          <button
            type="button"
            onClick={() => (viewMode === 'raw' ? switchFromRaw('split') : switchToRaw())}
            className={`admin-icon-btn !w-8 !h-8 ${viewMode === 'raw' ? '!border-[var(--admin-accent)] !text-[var(--admin-accent)]' : ''}`}
            title={viewMode === 'raw' ? '返回可视化分屏' : '切换到 Markdown 源码模式'}
            aria-label="切换源码模式"
          >
            <FileCode2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setMetaOpen((prev) => !prev)}
            className={`admin-btn admin-btn-secondary admin-btn-sm ${metaOpen ? '!border-[var(--admin-accent)] !text-[var(--admin-accent)]' : ''}`}
            title="展开或收起分类、标签、封面等文章属性"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">属性</span>
          </button>

          <span className="hidden sm:block h-4 w-px bg-[var(--admin-border)] mx-0.5" />

          <button
            type="button"
            disabled={saving}
            onClick={() => void saveArticle(true, false)}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--admin-text-muted)] hover:text-[var(--admin-text-main)] hover:bg-[var(--admin-surface-subtle)] transition-colors"
            title="仅保存到本地 source/_drafts/ 草稿箱"
          >
            存草稿
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void saveArticle(false, false)}
            className="admin-btn admin-btn-secondary admin-btn-sm"
            title="保存到本地 source/_posts/（快捷键 Ctrl+S）"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>保存</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void saveArticle(false, true)}
            className="admin-btn admin-btn-primary admin-btn-sm"
            title="保存为正式文章并立即构建推送到 blog.xran.uk"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Rocket className="w-3.5 h-3.5" />}
            <span>发表并上线</span>
          </button>
        </div>
      </div>

      {/* 本地自动暂存草稿恢复条 */}
      {recoverableDraft && (
        <div
          role="status"
          className="mx-4 mt-2.5 px-3 py-2 rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <div className="flex items-center gap-2 text-[var(--admin-text-main)]">
            <History className="w-3.5 h-3.5 text-[var(--admin-accent)] shrink-0" />
            <span>
              发现 {formatClockTime(recoverableDraft.savedAt)} 自动暂存的未保存草稿
              {recoverableDraft.title ? `（《${recoverableDraft.title}》）` : ''}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={restoreLocalDraft}
              className="admin-btn admin-btn-secondary admin-btn-sm !py-1"
            >
              恢复草稿
            </button>
            <button
              type="button"
              onClick={dismissLocalDraft}
              className="text-xs text-[var(--admin-text-muted)] hover:text-[var(--admin-text-main)] px-1.5 py-1 cursor-pointer"
            >
              忽略
            </button>
          </div>
        </div>
      )}

      {/* 提示与规范校验栏 */}
      {notice && (
        <div role="status" className={`admin-workspace-notice mx-4 mt-2.5 ${notice.type}`}>
          <span>
            {notice.type === 'error' ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          </span>
          <span className="flex-1 text-xs">{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-xs opacity-70 hover:opacity-100">
            关闭
          </button>
        </div>
      )}

      {/* 结构化 Frontmatter 属性区 */}
      {metaOpen && viewMode !== 'raw' && (
        <div className="px-4 py-3 bg-[var(--admin-surface-subtle)] border-b border-[var(--admin-border)] space-y-2.5 shrink-0">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 text-xs">
            <label className="space-y-1">
              <span className="text-slate-500 font-medium">文件名（Slug）</span>
              <input
                className="admin-input font-mono !py-1.5"
                value={slug}
                onChange={(event) => {
                  setSlugTouched(true);
                  setSlug(event.target.value);
                }}
                placeholder="例如：my-new-post"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500 font-medium flex items-center gap-1">
                <FolderPlus className="w-3 h-3 text-sakura-500" /> 分类（必填）
              </span>
              <input
                list="blog-categories-list"
                className="admin-input !py-1.5"
                value={categoriesInput}
                onChange={(event) => setCategoriesInput(event.target.value)}
                placeholder="例如：技术分享"
              />
              <datalist id="blog-categories-list">
                {existingCategories.map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>
            </label>
            <label className="space-y-1">
              <span className="text-slate-500 font-medium flex items-center gap-1">
                <Tag className="w-3 h-3 text-sakura-500" /> 标签（逗号分隔，必填）
              </span>
              <input
                className="admin-input !py-1.5"
                value={tagsInput}
                onChange={(event) => setTagsInput(event.target.value)}
                placeholder="例如：前端, Hexo, 运维"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500 font-medium">发布时间</span>
              <input
                className="admin-input font-mono !py-1.5"
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
            <label className="space-y-1">
              <span className="text-slate-500 font-medium">横幅文案 banner（必填）</span>
              <input
                className="admin-input !py-1.5"
                value={banner}
                onChange={(event) => setBanner(event.target.value)}
                placeholder="默认跟随文章标题"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500 font-medium">SEO 摘要 description（推荐）</span>
              <input
                className="admin-input !py-1.5"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="一句话说明文章解决什么问题"
              />
            </label>
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 font-medium">封面图 cover（必填）</span>
                <div className="flex items-center gap-1 text-[11px]">
                  {COVER_PRESETS.map((preset) => (
                    <button
                      key={preset.path}
                      type="button"
                      onClick={() => setCover(preset.path)}
                      className={`px-1.5 py-0.5 rounded border transition-colors cursor-pointer ${
                        cover.trim() === preset.path
                          ? 'border-[var(--admin-accent)] text-[var(--admin-accent)] bg-[var(--admin-surface)]'
                          : 'border-[var(--admin-border)] text-[var(--admin-text-muted)] hover:text-[var(--admin-text-main)]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {coverPreviewUrl && coverPreviewState !== 'error' && (
                  <div
                    className={`relative w-12 h-8 rounded overflow-hidden border border-[var(--admin-border)] shrink-0 ${
                      cover.includes('light')
                        ? 'bg-gradient-to-br from-rose-100 via-pink-50 to-amber-50'
                        : 'bg-gradient-to-br from-[#2a2033] via-[#3d2538] to-[#1a1523]'
                    }`}
                  >
                    <img
                      src={coverPreviewUrl}
                      alt="封面预览"
                      referrerPolicy="no-referrer"
                      onLoad={() => setCoverPreviewState('loaded')}
                      onError={() => setCoverPreviewState('error')}
                      className={`w-full h-full object-cover transition-opacity duration-200 ${
                        coverPreviewState === 'loaded' ? 'opacity-100' : 'opacity-0'
                      }`}
                    />
                  </div>
                )}
                <input
                  className="admin-input font-mono !py-1.5 flex-1 min-w-0"
                  value={cover}
                  onChange={(event) => setCover(event.target.value)}
                  placeholder="https://... 或 /images/home-banner-dark.webp"
                />
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) {
                      void uploadImageFile(file, 'cover').then((url) => {
                        if (url) setCover(url);
                      });
                    }
                    event.target.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => coverInputRef.current?.click()}
                  className="admin-btn admin-btn-secondary admin-btn-sm shrink-0"
                  title="上传本地封面图到图仓"
                >
                  {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          {existingTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 text-[11px] text-[var(--admin-text-muted)]">
              <span>常用标签：</span>
              {existingTags.slice(0, 12).map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => appendTag(tag)}
                  className="px-1.5 py-0.5 rounded bg-[var(--admin-surface)] border border-[var(--admin-border)] hover:border-[var(--admin-accent)] hover:text-[var(--admin-accent)] transition-colors"
                >
                  +{tag}
                </button>
              ))}
            </div>
          )}

          {validationErrors.length > 0 && (
            <div className="text-[11px] text-[var(--admin-text-faint)] flex items-center gap-1.5">
              <span>发布前待补全：{validationErrors.join(' · ')}</span>
            </div>
          )}
        </div>
      )}

      {/* Markdown 工具栏 */}
      {(viewMode === 'edit' || viewMode === 'split') && (
        <div className="px-4 py-1.5 bg-[var(--admin-surface)] border-b border-[var(--admin-border)] flex items-center justify-between gap-2 text-xs shrink-0 overflow-x-auto">
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => insertAtCursor('**', '**', '加粗')} className="p-1.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800" title="加粗"><Bold className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => insertAtCursor('*', '*', '斜体')} className="p-1.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800" title="斜体"><Italic className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => insertAtCursor('## ', '', '二级标题')} className="px-1.5 py-1 rounded font-mono font-semibold hover:bg-slate-200/70 dark:hover:bg-slate-800" title="二级标题">H2</button>
            <button type="button" onClick={() => insertAtCursor('### ', '', '三级标题')} className="px-1.5 py-1 rounded font-mono font-semibold hover:bg-slate-200/70 dark:hover:bg-slate-800" title="三级标题">H3</button>
            <button type="button" onClick={() => insertAtCursor('> ', '', '引用内容')} className="p-1.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800" title="引用"><Quote className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => insertAtCursor('```ts\n', '\n```\n', '// 代码')} className="p-1.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800" title="代码块"><Code className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => insertAtCursor('[', '](https://)', '链接文字')} className="p-1.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800" title="链接"><LinkIcon className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => insertAtCursor('- ', '', '列表项')} className="p-1.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800" title="列表"><List className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => insertAtCursor('| 列1 | 列2 |\n| --- | --- |\n| 内容1 | 内容2 |\n')} className="p-1.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800" title="表格"><Table className="w-3.5 h-3.5" /></button>
            <input
              ref={inlineImageInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) {
                  void uploadImageFile(file, 'post').then((url) => {
                    if (url) insertAtCursor(`![${file.name}](${url})\n`);
                  });
                }
                event.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => inlineImageInputRef.current?.click()}
              className="px-2 py-1 rounded hover:bg-sakura-50 dark:hover:bg-sakura-950/50 text-sakura-600 dark:text-sakura-300 flex items-center gap-1"
              title="上传图片到图仓并插入（支持 Ctrl+V 粘贴或直接拖拽图片文件到编辑区）"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>插图（粘贴/拖拽）</span>
            </button>
          </div>
          <div className="flex items-center gap-2.5 text-[11px] font-mono tabular-nums text-[var(--admin-text-muted)] shrink-0">
            {lastAutoSavedAt && (
              <span className="hidden sm:inline text-[var(--admin-text-faint)]">
                已自动暂存 {formatClockTime(lastAutoSavedAt)}
              </span>
            )}
            <span>
              {wordCount} 字 · 约 {readingMinutes} 分钟阅读
            </span>
          </div>
        </div>
      )}

      {/* 核心编辑与实时预览区 */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {viewMode === 'raw' ? (
          <textarea
            aria-label="博客完整 Markdown 源码"
            value={rawDraftText}
            onChange={(event) => setRawDraftText(event.target.value)}
            spellCheck={false}
            className="w-full h-full p-5 bg-transparent font-mono text-sm leading-relaxed text-[var(--admin-text-main)] outline-none resize-none overflow-y-auto"
          />
        ) : (
          <>
            {(viewMode === 'edit' || viewMode === 'split') && (
              <div
                onDragOver={(event) => {
                  if (Array.from(event.dataTransfer?.types || []).includes('Files')) {
                    event.preventDefault();
                    setIsDragOver(true);
                  }
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={(event) => void handleDrop(event)}
                className={`${viewMode === 'split' ? 'w-1/2 border-r border-[var(--admin-border)]' : 'w-full'} h-full flex flex-col relative transition-colors ${
                  isDragOver ? 'ring-2 ring-inset ring-[var(--admin-accent)] bg-[var(--admin-accent-soft)]' : ''
                }`}
              >
                {isDragOver && (
                  <div className="pointer-events-none absolute inset-3 z-10 rounded-lg border-2 border-dashed border-[var(--admin-accent)] bg-[var(--admin-surface)]/85 flex items-center justify-center text-xs font-medium text-[var(--admin-accent)]">
                    松开鼠标，自动上传图片到图仓并插入正文
                  </div>
                )}
                <textarea
                  ref={textareaRef}
                  aria-label="博客文章正文"
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  onPaste={(event) => void handlePaste(event)}
                  placeholder="在这里写正文 Markdown… 支持 Ctrl+V 粘贴截图或直接拖入图片文件自动上传图仓！"
                  className="w-full h-full p-5 bg-transparent text-[var(--admin-text-main)] font-mono text-sm leading-relaxed outline-none resize-none overflow-y-auto"
                />
              </div>
            )}
            {(viewMode === 'preview' || viewMode === 'split') && (
              <div className={`${viewMode === 'split' ? 'w-1/2' : 'w-full'} h-full overflow-y-auto p-6 bg-[var(--admin-surface-subtle)]`}>
                <div className="max-w-3xl mx-auto space-y-4">
                  {title && (
                    <h1 className="text-2xl font-serif font-bold text-[var(--admin-text-main)] pb-3 border-b border-[var(--admin-border)]">
                      {title}
                    </h1>
                  )}
                  {body ? (
                    <MarkdownRenderer content={body} />
                  ) : (
                    <div className="py-16 text-center text-xs font-mono text-[var(--admin-text-faint)]">
                      左侧输入 Markdown 即可实时预览排版效果
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
