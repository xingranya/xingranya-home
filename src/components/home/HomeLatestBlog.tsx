import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { getBlogPosts } from '../../content';

export const HomeLatestBlog: React.FC = () => {
  const allPosts = getBlogPosts();
  const latestPosts = allPosts.slice(0, 3);

  if (latestPosts.length === 0) return null;

  return (
    <section
      aria-labelledby="home-latest-blog-heading"
      className="home-hero-soft-reveal mt-7 sm:mt-8 pt-6 border-t border-[var(--border-paper)] max-w-3xl mx-auto w-full px-1"
    >
      <div className="flex items-baseline justify-between gap-3 mb-3.5 px-0.5">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h2
            id="home-latest-blog-heading"
            className="font-serif text-base font-bold tracking-[-0.015em] text-slate-900 dark:text-slate-100"
          >
            近期长文
          </h2>
          <span className="text-xs font-sans text-slate-500 dark:text-slate-400">
            blog.xran.uk
          </span>
        </div>
        <a
          href="https://blog.xran.uk"
          target="_blank"
          rel="noreferrer"
          className="group inline-flex items-center gap-0.5 text-[13px] font-sans tabular-nums text-sakura-700 dark:text-[var(--sakura-accent)] hover:text-sakura-800 dark:hover:text-sakura-200 transition-colors duration-200"
        >
          <span>全部 {allPosts.length} 篇</span>
          <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </a>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {latestPosts.map((post) => (
          <a
            key={post.slug}
            href={post.url}
            target="_blank"
            rel="noreferrer"
            className="paper-card group flex flex-col justify-between gap-3 p-4 rounded border border-[var(--border-paper)] bg-[var(--card-paper)] text-left transition-[transform,border-color,background-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-[1.5px] hover:border-sakura-300/85 dark:hover:border-sakura-400/45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sakura-400"
          >
            <div className="space-y-2 min-w-0">
              <div className="flex items-center justify-between gap-2 text-xs font-sans tabular-nums text-slate-500 dark:text-slate-400">
                <span className="truncate font-medium text-sakura-700/90 dark:text-sakura-300/90">
                  {post.category}
                </span>
                <time dateTime={post.date} className="shrink-0 opacity-85">
                  {post.date}
                </time>
              </div>
              <h3 className="font-serif text-[14.5px] font-semibold leading-snug tracking-[-0.01em] text-slate-900 dark:text-slate-100 group-hover:text-sakura-700 dark:group-hover:text-[var(--sakura-accent)] transition-colors duration-200 line-clamp-2">
                {post.title}
              </h3>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/45 dark:border-white/[0.06] text-xs font-sans text-slate-500 dark:text-slate-400">
              <span className="truncate opacity-90">
                {post.summary || post.tags.slice(0, 2).join(' · ')}
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-55 transition-[transform,opacity,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:opacity-100 group-hover:text-sakura-600 dark:group-hover:text-sakura-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </div>
          </a>
        ))}
      </div>
    </section>
  );
};
