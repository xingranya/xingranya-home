import React, { useMemo } from 'react';
import { Link } from 'wouter';
import { PageShell } from '../components/layout/PageShell';
import { Container } from '../components/layout/Container';
import { getAllDiaries, siteConfig } from '../content';
import { formatDate } from '../lib/date';
import {
  Calendar,
  MapPin,
} from 'lucide-react';

export const Diaries: React.FC = () => {
  const allDiaries = useMemo(() => getAllDiaries(), []);

  const diariesPage = siteConfig.diariesPage;
  const pageTitle = diariesPage?.title || '散落的日常与手记';
  const pageSubtitle = diariesPage?.subtitle || '捕捉那些代码之外的日暮微风、深夜随笔与生活切片。';

  return (
    <PageShell>
      <Container size="wide">
        {/* 顶部标题区 */}
        <header className="mb-6 pb-5 sm:mb-10 sm:pb-6 border-b border-[var(--border-paper)] text-center">
          <h1 className="font-serif text-2xl sm:text-4xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
            {pageTitle}
          </h1>
          {pageSubtitle && (
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-2 font-sans max-w-md mx-auto">
              {pageSubtitle}
            </p>
          )}
        </header>

        {/* 手记多列卡片网格布局 */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {allDiaries.map((diary) => (
            <Link
              key={diary.slug}
              href={`/diaries/${diary.slug}`}
              className="paper-card p-4 sm:p-5 group flex flex-col justify-between block"
            >
              <div>
                {/* 顶部元数据头：日期、天气、心情与地点 */}
                <div className="flex items-center justify-between gap-2 text-xs font-mono text-slate-500 dark:text-slate-400 pb-2.5 border-b border-[var(--border-paper)] mb-3">
                  <div className="flex items-center space-x-1.5 font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                    <Calendar className="w-3.5 h-3.5 text-[var(--sakura-accent)] shrink-0" />
                    <time dateTime={diary.date}>{formatDate(diary.date)}</time>
                    {diary.time && <span className="text-[11px] opacity-75 font-mono">· {diary.time}</span>}
                  </div>

                  <div className="flex items-center space-x-1.5 text-[10.5px] shrink-0">
                    {diary.weather && (
                      <span className="px-1.5 py-0.5 rounded-sm bg-black/[0.04] dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 font-sans">
                        {diary.weather}
                      </span>
                    )}
                    {diary.mood && (
                      <span className="px-1.5 py-0.5 rounded-sm bg-[var(--sakura-wash)] text-[var(--sakura-accent)] font-sans">
                        {diary.mood}
                      </span>
                    )}
                    {diary.location && (
                      <span className="hidden sm:inline-flex items-center space-x-0.5 text-slate-400 dark:text-slate-500 font-sans">
                        <MapPin className="w-3 h-3" />
                        <span>{diary.location}</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* 标题与摘要导言 */}
                <div className="space-y-1.5">
                  <h2 className="font-serif text-base sm:text-[17px] font-semibold text-slate-900 dark:text-slate-100 group-hover:text-[var(--sakura-accent)] transition-colors duration-200 leading-snug line-clamp-2">
                    {diary.title}
                  </h2>
                  {diary.summary && (
                    <p className="text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 leading-relaxed font-sans line-clamp-3">
                      {diary.summary}
                    </p>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </div>

        {allDiaries.length === 0 && (
          <div className="py-16 text-center text-xs font-mono text-slate-400">
            暂无匹配手记
          </div>
        )}

        {/* 底部手札卷尾 · 纸上印记与感言 */}
        <footer className="mt-12 paper-card relative overflow-hidden p-5 sm:p-6">
          <div className="absolute right-5 -bottom-5 text-[var(--sakura-accent)] opacity-10 select-none pointer-events-none font-serif text-8xl leading-none">
            &rdquo;
          </div>

          <div className="relative z-10 flex flex-col items-center text-center space-y-3 max-w-xl mx-auto">
            <blockquote className="font-serif text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed font-normal italic">
              &ldquo;日记是自己写给自己最好的情书，也是时间长河里唯一的停靠桩。&rdquo;
            </blockquote>

            <div className="pt-2.5 flex flex-wrap items-center justify-center gap-3 text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500 border-t border-[var(--border-paper)] w-full">
              <span className="font-sans font-medium text-slate-600 dark:text-slate-300">
                &mdash; {siteConfig.author.name}
              </span>
              <span>&bull;</span>
              <span className="font-sans">共收录 {allDiaries.length} 篇手记</span>
            </div>
          </div>
        </footer>
      </Container>
    </PageShell>
  );
};
