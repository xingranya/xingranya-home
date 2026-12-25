import { useMemo } from 'react';
import { Link } from 'wouter';
import { ArrowUpRight } from 'lucide-react';
import { PageShell } from '../components/layout/PageShell';
import { Container } from '../components/layout/Container';
import { getNowData } from '../content';

export function Now() {
  const data = useMemo(() => getNowData(), []);

  return (
    <PageShell>
      <Container size="narrow">
        <article className="paper-sheet-realistic p-6 sm:p-10 md:p-12 my-4 sm:my-8 space-y-10 font-sans text-slate-800 dark:text-slate-200">
          <header className="pb-6 border-b border-[var(--border-paper)] flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-2">
              <h1 className="font-serif text-2xl sm:text-4xl font-bold text-slate-950 dark:text-slate-50 tracking-[-0.02em]">
                近况与常用工具
              </h1>
              {data.intro && (
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-[60ch]">
                  {data.intro}
                </p>
              )}
            </div>
            {data.updatedAt && (
              <time
                dateTime={data.updatedAt}
                className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 shrink-0"
              >
                更新于 {data.updatedAt}
              </time>
            )}
          </header>

          {data.focus.length > 0 && (
            <section className="space-y-4">
              <h2 className="font-serif text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-[-0.015em]">
                当前专注
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {data.focus.map((item) => (
                  <div
                    key={item.title}
                    className="paper-card p-4 sm:p-5 space-y-1.5"
                  >
                    <h3 className="font-serif text-[15px] font-bold text-slate-900 dark:text-slate-100">
                      {item.title}
                    </h3>
                    <p className="text-[13.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.detail}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {data.tools.length > 0 && (
            <section className="space-y-4">
              <h2 className="font-serif text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-[-0.015em]">
                常用工具与环境
              </h2>
              <div className="space-y-3.5">
                {data.tools.map((group) => (
                  <div key={group.category} className="paper-card p-4 sm:p-5 space-y-3">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 pb-2 border-b border-[var(--border-paper)]">
                      {group.category}
                    </h3>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5">
                      {group.items.map((tool) => {
                        const isSafeUrl = Boolean(tool.url && /^https:\/\//.test(tool.url));
                        return (
                          <li key={tool.name} className="min-w-0 space-y-0.5">
                            {isSafeUrl ? (
                              <a
                                href={tool.url}
                                target="_blank"
                                rel="noreferrer"
                                className="group inline-flex items-center gap-1 text-[13.5px] font-medium text-sakura-700 dark:text-[var(--sakura-accent)] hover:underline underline-offset-4"
                              >
                                <span className="truncate">{tool.name}</span>
                                <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-70 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                              </a>
                            ) : (
                              <div className="text-[13.5px] font-medium text-slate-800 dark:text-slate-100 truncate">
                                {tool.name}
                              </div>
                            )}
                            {tool.desc && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                                {tool.desc}
                              </p>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}

          <footer className="pt-5 border-t border-[var(--border-paper)] flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span>更多经历与作品见</span>
            <div className="flex items-center gap-4">
              <Link
                href="/about"
                className="text-sakura-700 dark:text-[var(--sakura-accent)] hover:underline underline-offset-4"
              >
                关于我
              </Link>
              <Link
                href="/says"
                className="text-sakura-700 dark:text-[var(--sakura-accent)] hover:underline underline-offset-4"
              >
                日常说说
              </Link>
              <a
                href="https://blog.xran.uk"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-0.5 text-sakura-700 dark:text-[var(--sakura-accent)] hover:underline underline-offset-4"
              >
                <span>技术博客</span>
                <ArrowUpRight className="w-3 h-3" />
              </a>
            </div>
          </footer>
        </article>
      </Container>
    </PageShell>
  );
}

export default Now;
