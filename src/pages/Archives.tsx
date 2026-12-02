import React, { useMemo, useState } from 'react';
import { Link } from 'wouter';
import { Container } from '../components/layout/Container';
import { PageShell } from '../components/layout/PageShell';
import { getAllDiaries, getBlogPosts, siteConfig } from '../content';
import { formatDateShort, getYear } from '../lib/date';
import { ArrowUpRight } from 'lucide-react';

type ArchiveFilter = 'all' | 'blog' | 'diary';

interface TimelineItem {
  id: string;
  slug: string;
  title: string;
  date: string;
  type: 'blog' | 'diary';
  external: boolean;
  category?: string;
}

export const Archives: React.FC = () => {
  const allDiaries = useMemo(() => getAllDiaries(), []);
  const allBlogPosts = useMemo(() => getBlogPosts(), []);
  const [filter, setFilter] = useState<ArchiveFilter>('all');

  // 聚合双站内容（博客长文 + 主页手记）为统一时间轴
  const allTimelineItems: TimelineItem[] = useMemo(() => {
    const blogItems: TimelineItem[] = allBlogPosts.map((post) => ({
      id: `blog-${post.slug}`,
      slug: post.url,
      title: post.title,
      date: post.date,
      type: 'blog',
      external: true,
      category: post.category,
    }));

    const diaryItems: TimelineItem[] = allDiaries.map((d) => ({
      id: `diary-${d.slug}`,
      slug: `/diaries/${d.slug}`,
      title: d.title,
      date: d.date,
      type: 'diary',
      external: false,
      category: d.mood || '手记',
    }));

    return [...blogItems, ...diaryItems].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
  }, [allBlogPosts, allDiaries]);

  const timelineItems = useMemo(() => {
    if (filter === 'all') return allTimelineItems;
    return allTimelineItems.filter((item) => item.type === filter);
  }, [allTimelineItems, filter]);

  // 按年份分组
  const itemsByYear = useMemo(() => {
    const grouped: Record<string, TimelineItem[]> = {};
    timelineItems.forEach((item) => {
      const year = getYear(item.date);
      if (!grouped[year]) {
        grouped[year] = [];
      }
      grouped[year].push(item);
    });
    return grouped;
  }, [timelineItems]);

  const years = Object.keys(itemsByYear).sort((a, b) => Number(b) - Number(a));

  const archivesPage = siteConfig.archivesPage;
  const pageTitle = archivesPage?.title || '时光归档';
  const pageSubtitle = `汇集博客长文与主页手记共 ${allTimelineItems.length} 篇，沿时间脉络翻阅历年记录。`;

  const filterOptions: { value: ArchiveFilter; label: string; count: number }[] = [
    { value: 'all', label: '全部', count: allTimelineItems.length },
    { value: 'blog', label: '博客长文', count: allBlogPosts.length },
    { value: 'diary', label: '主页手记', count: allDiaries.length },
  ];

  return (
    <PageShell>
      <Container size="narrow">
        {/* 顶部标题与双站筛选区 */}
        <header className="mb-6 pb-5 sm:mb-10 sm:pb-6 border-b border-[var(--border-paper)] font-sans text-center">
          <h1 className="font-serif text-2xl sm:text-4xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
            {pageTitle}
          </h1>

          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-2 font-sans max-w-md mx-auto">
            {pageSubtitle}
          </p>

          {/* 连通式分段筛选 */}
          <div
            role="group"
            aria-label="按内容来源筛选归档"
            className="mt-4 sm:mt-5 inline-flex items-center p-1 rounded-md border border-[var(--border-paper)] bg-[var(--card-paper)]"
          >
            {filterOptions.map((option) => {
              const active = filter === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(option.value)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-sans transition-colors duration-200 cursor-pointer ${
                    active
                      ? 'bg-[var(--sakura-wash)] text-[var(--sakura-accent)] font-medium'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <span>{option.label}</span>
                  <span className="text-[11px] font-mono tabular-nums opacity-75">
                    {option.count}
                  </span>
                </button>
              );
            })}
          </div>
        </header>

        {/* 垂直时间轴内容流 */}
        <div className="space-y-9 pb-16 font-sans">
          {years.map((year) => (
            <section key={year} className="relative">
              {/* 年份标题与数量统计 */}
              <div className="flex items-center space-x-3 mb-3.5">
                <span className="font-serif text-2xl sm:text-3xl font-semibold text-slate-800 dark:text-slate-100 tracking-tight tabular-nums">
                  {year}
                </span>
                <div className="flex-1 h-px bg-[var(--border-paper)]" />
                <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500">
                  {itemsByYear[year].length} 篇
                </span>
              </div>

              {/* 时间轴树状条目 */}
              <div className="relative pl-6 sm:pl-7 space-y-0.5 before:content-[''] before:absolute before:left-2 sm:before:left-2.5 before:top-2 before:bottom-2 before:w-px before:bg-[var(--border-paper)]">
                {itemsByYear[year].map((item) => {
                  const rowContent = (
                    <>
                      <div className="flex items-start sm:items-center space-x-2.5 min-w-0 pr-2">
                        <span className="font-mono text-xs tabular-nums text-slate-400 dark:text-slate-500 shrink-0 select-none mt-0.5 sm:mt-0">
                          {formatDateShort(item.date)}
                        </span>

                        <span className="text-[13.5px] sm:text-sm text-slate-800 dark:text-slate-200 group-hover:text-[var(--sakura-accent)] font-medium transition-colors duration-200 sm:truncate leading-snug">
                          {item.title}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 pl-12 sm:pl-0 shrink-0">
                        {item.category && (
                          <span className="hidden sm:inline-block text-[10.5px] font-sans text-slate-400 dark:text-slate-500 shrink-0">
                            {item.category}
                          </span>
                        )}
                        {item.type === 'diary' ? (
                          <span className="px-1.5 py-0.5 rounded-sm bg-[var(--sakura-wash)] text-[var(--sakura-accent)] text-[10.5px] font-sans leading-none">
                            手记
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-[10.5px] font-sans text-slate-400 dark:text-slate-500 group-hover:text-[var(--sakura-accent)] transition-colors duration-200">
                            <span>博客</span>
                            <ArrowUpRight className="w-3 h-3 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                          </span>
                        )}
                      </div>
                    </>
                  );

                  const rowClass =
                    'flex flex-col sm:flex-row sm:items-center justify-between py-2 sm:py-1.5 px-2.5 -mx-2 rounded hover:bg-[var(--card-paper)] transition-colors duration-200 group gap-1 sm:gap-2';

                  return (
                    <div key={item.id} className="relative group">
                      {/* 时间轴微节点圆点 */}
                      <div
                        className={`absolute -left-[19px] sm:-left-[21px] top-3 sm:top-1/2 sm:-translate-y-1/2 w-1.5 h-1.5 rounded-full transition-colors duration-200 ${
                          item.type === 'diary'
                            ? 'bg-sakura-400/80 dark:bg-sakura-400/70 group-hover:bg-[var(--sakura-accent)]'
                            : 'bg-slate-300 dark:bg-slate-600 group-hover:bg-[var(--sakura-accent)]'
                        }`}
                      />

                      {item.external ? (
                        <a
                          href={item.slug}
                          target="_blank"
                          rel="noreferrer"
                          className={rowClass}
                        >
                          {rowContent}
                        </a>
                      ) : (
                        <Link href={item.slug} className={rowClass}>
                          {rowContent}
                        </Link>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}

          {years.length === 0 && (
            <div className="py-20 text-center text-slate-400 dark:text-slate-500 font-mono text-xs">
              暂无匹配的内容记录
            </div>
          )}
        </div>
      </Container>
    </PageShell>
  );
};
