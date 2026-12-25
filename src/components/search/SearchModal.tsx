import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  ArrowUpRight,
  BookOpen,
  ChevronRight,
  FileText,
  Film,
  FolderGit2,
  MessageSquareQuote,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { Link } from 'wouter';
import { useSearch, type SearchScope } from '../../hooks/useSearch';
import type { SearchItem } from '../../types';

interface SearchModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const SCOPE_TABS: Array<{ id: SearchScope; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'blog', label: '博客文章' },
  { id: 'project', label: '精选项目' },
  { id: 'anime', label: '番剧墙' },
  { id: 'diary', label: '手记' },
  { id: 'record', label: '说说' },
];

function ItemIcon({ type }: { type: SearchItem['type'] }) {
  switch (type) {
    case 'blog':
      return <FileText className="w-4 h-4" />;
    case 'project':
      return <FolderGit2 className="w-4 h-4" />;
    case 'anime':
      return <Film className="w-4 h-4" />;
    case 'record':
      return <MessageSquareQuote className="w-4 h-4" />;
    default:
      return <BookOpen className="w-4 h-4" />;
  }
}

export const SearchModal: React.FC<SearchModalProps> = ({ open, onOpenChange }) => {
  const { query, setQuery, scope, setScope, counts, results } = useSearch();

  const closeAndReset = () => {
    onOpenChange(false);
    setQuery('');
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-slate-900/40 dark:bg-black/65 backdrop-blur-sm z-50 transition-opacity animate-in fade-in duration-150" />
        <Dialog.Content
          className="home-search-dialog fixed top-[min(14%,84px)] left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-2xl bg-[var(--card-paper)] backdrop-blur-xl rounded border border-[var(--border-paper)] shadow-2xl z-50 p-0 overflow-hidden outline-none"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            document.querySelector<HTMLButtonElement>('.site-search-trigger')?.focus();
          }}
          onKeyDown={(event) => {
            if (
              event.nativeEvent.isComposing ||
              event.nativeEvent.keyCode === 229 ||
              !['ArrowDown', 'ArrowUp', 'Enter'].includes(event.key)
            ) {
              return;
            }
            const links = [...event.currentTarget.querySelectorAll<HTMLAnchorElement>('.home-search-result')];
            const current = links.indexOf(document.activeElement as HTMLAnchorElement);
            if (event.key === 'Enter' && document.activeElement?.tagName === 'INPUT' && links[0]) {
              event.preventDefault();
              links[0].click();
            }
            if (event.key !== 'Enter' && links.length) {
              event.preventDefault();
              links[
                event.key === 'ArrowDown'
                  ? (current + 1) % links.length
                  : current <= 0
                    ? links.length - 1
                    : current - 1
              ].focus();
            }
          }}
        >
          <Dialog.Title className="sr-only">全站与博客聚合搜索</Dialog.Title>
          <Dialog.Description className="sr-only">
            一键检索星苒鸭个人主页的手记、项目、{counts.anime} 部番剧、动态，以及 blog.xran.uk 的全部技术长文。
          </Dialog.Description>

          {/* 搜索输入框 */}
          <div className="flex items-center px-4 py-3.5 border-b border-slate-200/70 dark:border-slate-800/80 bg-white/75 dark:bg-[#221A2A]/80">
            <Search className="w-4 h-4 text-sakura-500 mr-3 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="全站与博客聚合搜索"
              placeholder={`搜博客文章、精选项目、${counts.anime} 部番剧、手记或说说…`}
              className="w-full bg-transparent text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none font-sans"
              autoFocus
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="清空搜索"
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 rounded-xs"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <Dialog.Close
              className="ml-2 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="关闭搜索"
            >
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>

          {/* 范围筛选胶囊栏 */}
          <div className="flex items-center gap-1.5 px-4 py-2 overflow-x-auto border-b border-slate-200/60 dark:border-slate-800/70 bg-white/40 dark:bg-[#1C1524]/60">
            {SCOPE_TABS.map((tab) => {
              const active = scope === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setScope(tab.id)}
                  className={`inline-flex items-center gap-1 shrink-0 rounded-sm px-2.5 py-1 text-xs transition-colors ${
                    active
                      ? 'bg-[var(--sakura-wash)] text-sakura-700 dark:text-sakura-200 font-medium border border-sakura-300/70 dark:border-sakura-500/40'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 border border-transparent'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="font-mono text-[10px] opacity-70">{counts[tab.id]}</span>
                </button>
              );
            })}
          </div>

          {/* 搜索结果列表 */}
          <div
            className="max-h-[min(56svh,400px)] overflow-y-auto p-2 divide-y divide-slate-100 dark:divide-slate-800/40"
            aria-live="polite"
          >
            {!query.trim() && scope === 'all' && (
              <Link
                href="/now"
                onClick={closeAndReset}
                className="home-search-result group flex items-center justify-between p-3 rounded hover:bg-[var(--sakura-wash)] focus-visible:bg-[var(--sakura-wash)] cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3 min-w-0 pr-2">
                  <div className="p-1.5 rounded-sm bg-[var(--sakura-wash)] text-sakura-700 dark:text-[var(--sakura-accent)] shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-serif text-sm font-medium text-slate-900 dark:text-slate-100 group-hover:text-sakura-700 dark:group-hover:text-[var(--sakura-accent)] transition-colors">
                        近况与常用工具
                      </span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-xs bg-slate-200/60 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                        快捷入口
                      </span>
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 group-hover:text-sakura-700 dark:group-hover:text-[var(--sakura-accent)] transition-all shrink-0" />
              </Link>
            )}
            {results.length === 0 ? (
              <div className="py-12 text-center text-slate-400 dark:text-slate-500 text-xs font-mono">
                没有找到匹配内容，换个关键词或切换上方分类试试。
              </div>
            ) : (
              results.map((item) => {
                const rowBody = (
                  <>
                    <div className="flex items-start space-x-3 min-w-0 pr-2">
                      <div className="mt-0.5 p-1.5 rounded-sm bg-sakura-50/70 dark:bg-sakura-950/50 text-sakura-600 dark:text-sakura-300 shrink-0">
                        <ItemIcon type={item.type} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center flex-wrap gap-1.5">
                          <span className="font-serif text-sm font-medium text-slate-900 dark:text-slate-100 group-hover:text-sakura-600 dark:group-hover:text-sakura-300 transition-colors truncate max-w-[26rem]">
                            {item.title}
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-xs bg-slate-200/60 dark:bg-slate-800 text-slate-600 dark:text-slate-400 shrink-0">
                            {item.category}
                          </span>
                        </div>
                        {item.summary && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-1">
                            {item.summary}
                          </p>
                        )}
                        <div className="flex items-center flex-wrap gap-1.5 mt-1">
                          {item.date && (
                            <span className="text-[10px] text-slate-400 font-mono">{item.date}</span>
                          )}
                          {item.tags.slice(0, 3).map((tag) => (
                            <span
                              key={tag}
                              className="text-[10px] text-slate-400 dark:text-slate-500 font-mono"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                    {item.external ? (
                      <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-sakura-500 transition-colors shrink-0 mt-1.5" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 group-hover:text-sakura-500 opacity-70 group-hover:opacity-100 transition-all shrink-0 mt-1.5" />
                    )}
                  </>
                );

                if (item.external) {
                  return (
                    <a
                      key={item.id}
                      href={item.slug}
                      target="_blank"
                      rel="noreferrer"
                      onClick={closeAndReset}
                      className="home-search-result group flex items-start justify-between p-3 rounded hover:bg-[var(--sakura-wash)] focus-visible:bg-[var(--sakura-wash)] cursor-pointer transition-colors"
                    >
                      {rowBody}
                    </a>
                  );
                }

                return (
                  <Link
                    key={item.id}
                    href={item.slug}
                    onClick={closeAndReset}
                    className="home-search-result group flex items-start justify-between p-3 rounded hover:bg-[var(--sakura-wash)] focus-visible:bg-[var(--sakura-wash)] cursor-pointer transition-colors"
                  >
                    {rowBody}
                  </Link>
                );
              })
            )}
          </div>

          {/* 底部键盘快捷键提示 */}
          <div className="px-4 py-2 bg-slate-100/60 dark:bg-[#17131E]/80 border-t border-slate-200/60 dark:border-slate-800/60 flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 font-mono">
            <div className="flex items-center space-x-3">
              <span>
                <kbd className="px-1 py-0.5 rounded-xs bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px]">
                  ↑↓
                </kbd>{' '}
                选择
              </span>
              <span>
                <kbd className="px-1 py-0.5 rounded-xs bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px]">
                  ↵
                </kbd>{' '}
                直达
              </span>
              <span>
                <kbd className="px-1 py-0.5 rounded-xs bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px]">
                  ESC
                </kbd>{' '}
                关闭
              </span>
            </div>
            <span>博客 + 主页全维度索引（{counts.all} 条）</span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
