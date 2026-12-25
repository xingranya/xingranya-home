import React, { useMemo } from 'react';
import { Link } from 'wouter';
import { PageShell } from '../components/layout/PageShell';
import { Container } from '../components/layout/Container';
import {
  getAllDiaries,
  getAllFriends,
  getAllRecords,
  getBlogPosts,
} from '../content';
import wallpapersData from '../content/pages/wallpapers.json';
import { formatDateShort } from '../lib/date';
import { ExternalLink, BookOpen, Sparkles } from 'lucide-react';

export const Sitemap: React.FC = () => {
  const allDiariesTotal = useMemo(() => getAllDiaries(), []);
  const allDiaries = useMemo(
    () => allDiariesTotal.filter((diary) => diary.indexable !== false),
    [allDiariesTotal],
  );
  const allBlogPosts = useMemo(() => getBlogPosts(), []);
  const allFriends = useMemo(() => getAllFriends(), []);
  const allRecords = useMemo(() => getAllRecords(), []);

  const sections = [
    { name: '首页', nameEn: 'Home', path: '/', desc: '星苒鸭个人主页、简介与动态', count: '1 页面' },
    { name: '关于我', nameEn: 'About', path: '/about', desc: '个人介绍、技术栈、荣誉奖项与精选项目', count: '1 页面' },
    { name: '近况', nameEn: 'Now', path: '/now', desc: '当前专注的事情、常用工具与开发环境', count: '1 页面' },
    {
      name: '时光归档',
      nameEn: 'Archives',
      path: '/archives',
      desc: '按年份逆序聚合博客长文与主页手记',
      count: `${allDiariesTotal.length + allBlogPosts.length} 篇`,
    },
    { name: '动态手记', nameEn: 'Diaries', path: '/diaries', desc: '生活随笔、日暮微风与真实生活切片', count: `${allDiaries.length} 篇` },
    { name: '日常说说', nameEn: 'Says', path: '/says', desc: '碎片化的即时灵感与微型日志', count: `${allRecords.length} 则` },
    { name: '番剧墙', nameEn: 'Anime', path: '/wallpapers', desc: '正在追与已追完的番剧封面与简介', count: `${wallpapersData.items.length} 部` },
    { name: '志同道合', nameEn: 'Friends', path: '/friends', desc: '优秀独立博客友人链接与交流入口', count: `${allFriends.length} 位` },
  ];

  return (
    <PageShell>
      <Container size="wide">
        <article className="paper-sheet-realistic p-6 sm:p-10 md:p-12 font-sans space-y-10 my-4 sm:my-8 text-slate-800 dark:text-slate-200">
          <header className="text-center pb-8 border-b border-[var(--border-paper)] space-y-3">
            <div className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-sm bg-[var(--sakura-wash)] border border-[var(--border-paper)] text-[11px] font-mono tracking-wider text-sakura-700 dark:text-[var(--sakura-accent)]">
              <BookOpen className="w-3 h-3" aria-hidden="true" />
              <span>站点索引 · 目录导览</span>
            </div>

            <h1 className="font-serif text-2xl sm:text-4xl font-bold text-slate-950 dark:text-slate-50 tracking-tight">
              全站索隐与架构导览
            </h1>

            <p className="font-serif italic text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
              &ldquo;星苒鸭的个人主页。留下手记、日常和朋友，技术长文在 blog.xran.uk。&rdquo;
            </p>

            <div className="pt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11.5px] font-mono text-slate-500 dark:text-slate-400">
              <span>博客 {allBlogPosts.length} 篇</span>
              <span aria-hidden="true">&bull;</span>
              <span>手记 {allDiaries.length} 篇</span>
              <span aria-hidden="true">&bull;</span>
              <span>说说 {allRecords.length} 则</span>
              <span aria-hidden="true">&bull;</span>
              <span>友人 {allFriends.length} 位</span>
            </div>
          </header>

          <section className="space-y-4">
            <div className="flex items-baseline justify-between border-b border-[var(--border-paper)] pb-2">
              <h2 className="font-serif text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                第一编 · 核心经纬目次
              </h2>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                共 {sections.length} 个频道
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {sections.map((sec) => (
                <Link
                  key={sec.path}
                  href={sec.path}
                  className="paper-card group block p-4 hover:-translate-y-[1.5px] hover:border-sakura-300/85 dark:hover:border-sakura-400/45"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex items-baseline space-x-2 min-w-0">
                      <span className="font-serif font-bold text-sm text-slate-900 dark:text-slate-100 group-hover:text-sakura-700 dark:group-hover:text-[var(--sakura-accent)] transition-colors truncate">
                        {sec.name}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {sec.nameEn}
                      </span>
                    </div>
                    <span className="font-mono text-[10.5px] px-1.5 py-0.5 rounded-xs bg-[var(--sakura-wash)] text-sakura-700 dark:text-[var(--sakura-accent)] border border-[var(--border-paper)] shrink-0">
                      {sec.count}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed font-sans">
                    {sec.desc}
                  </p>
                </Link>
              ))}
            </div>
          </section>

          {allDiaries.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-baseline justify-between border-b border-[var(--border-paper)] pb-2">
                <h2 className="font-serif text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                  第二编 · 散落日常与生活手记
                </h2>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {allDiaries.length} 篇
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-1.5">
                {allDiaries.map((diary) => (
                  <Link
                    key={diary.slug}
                    href={`/diaries/${diary.slug}`}
                    className="group flex items-baseline justify-between py-1.5 px-2 -mx-2 rounded-xs hover:bg-[var(--sakura-wash)] transition-colors"
                  >
                    <span className="font-serif text-xs sm:text-sm text-slate-800 dark:text-slate-200 group-hover:text-sakura-700 dark:group-hover:text-[var(--sakura-accent)] transition-colors truncate pr-3 group-hover:underline underline-offset-2">
                      {diary.title}
                    </span>
                    <span className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                      {formatDateShort(diary.date)}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <footer className="pt-6 border-t border-[var(--border-paper)]">
            <div className="paper-card p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
              <div className="space-y-0.5">
                <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-sakura-700 dark:text-[var(--sakura-accent)]" aria-hidden="true" />
                  <span>机器可读索引与订阅源</span>
                </div>
                <p className="text-[11px] font-sans text-slate-500 dark:text-slate-400">
                  提供 Sitemap、RSS 2.0、LLMs 索引以及技术博客 Atom 订阅。
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 font-mono text-xs shrink-0">
                <a
                  href="/sitemap.xml"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xs border border-[var(--border-paper)] hover:bg-[var(--sakura-wash)] text-slate-700 dark:text-slate-200 transition-colors"
                >
                  <span>sitemap.xml</span>
                  <ExternalLink className="w-3 h-3 opacity-60" aria-hidden="true" />
                </a>
                <a
                  href="/llms.txt"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xs border border-[var(--border-paper)] hover:bg-[var(--sakura-wash)] text-slate-700 dark:text-slate-200 transition-colors"
                >
                  <span>llms.txt</span>
                  <ExternalLink className="w-3 h-3 opacity-60" aria-hidden="true" />
                </a>
                <a
                  href="/feed.xml"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xs bg-[var(--sakura-wash)] border border-[var(--border-paper)] text-sakura-700 dark:text-[var(--sakura-accent)] hover:border-sakura-300/80 dark:hover:border-sakura-400/50 transition-colors"
                >
                  <span>feed.xml</span>
                  <ExternalLink className="w-3 h-3 opacity-60" aria-hidden="true" />
                </a>
                <a
                  href="https://blog.xran.uk/atom.xml"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xs bg-[var(--sakura-wash)] border border-[var(--border-paper)] text-sakura-700 dark:text-[var(--sakura-accent)] hover:border-sakura-300/80 dark:hover:border-sakura-400/50 transition-colors"
                >
                  <span>blog atom.xml</span>
                  <ExternalLink className="w-3 h-3 opacity-60" aria-hidden="true" />
                </a>
              </div>
            </div>
          </footer>
        </article>
      </Container>
    </PageShell>
  );
};
