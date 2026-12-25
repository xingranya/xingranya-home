import { useMemo } from 'react';
import { Link } from 'wouter';
import { ArrowUpRight } from 'lucide-react';
import { PageShell } from '../components/layout/PageShell';
import { Container } from '../components/layout/Container';
import { getNowData } from '../content';

export function Now() {
  const data = useMemo(() => getNowData(), []);
  const workflow = data.aiWorkflow;

  return (
    <PageShell>
      <Container size="narrow">
        <article className="paper-sheet-realistic p-6 sm:p-10 md:p-12 my-4 sm:my-8 space-y-12 font-sans text-slate-800 dark:text-slate-200">
          {/* 页头与设备快照：出版级横线收口，克制留白 */}
          <header className="space-y-5 pb-7 border-b border-[var(--border-paper)]">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="space-y-2.5">
                <h1 className="font-serif text-3xl sm:text-4xl font-bold text-slate-950 dark:text-slate-50 tracking-[-0.02em]">
                  近况与工作流
                </h1>
                {data.intro && (
                  <p className="text-[14.5px] text-slate-600 dark:text-slate-300 leading-relaxed max-w-[68ch]">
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
            </div>

            {data.device && data.device.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-3 border-t border-dashed border-[var(--border-paper)] font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                {data.device.map((spec) => (
                  <span key={spec} className="whitespace-nowrap">
                    {spec}
                  </span>
                ))}
              </div>
            )}
          </header>

          {/* 近期专注：杂志条目清单（无嵌套方卡，靠细线与对齐呼吸） */}
          {data.focus.length > 0 && (
            <section className="space-y-4">
              <h2 className="font-serif text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-[-0.015em]">
                近期在忙什么
              </h2>
              <dl className="divide-y divide-[var(--border-paper)] border-t border-b border-[var(--border-paper)]">
                {data.focus.map((item) => (
                  <div
                    key={item.title}
                    className="py-4 sm:py-5 grid grid-cols-1 sm:grid-cols-[10rem_1fr] gap-2 sm:gap-8 items-baseline transition-colors hover:bg-[var(--sakura-wash)]/60 -mx-2 px-2 rounded"
                  >
                    <dt className="font-serif text-[15.5px] font-bold text-slate-900 dark:text-slate-100">
                      {item.title}
                    </dt>
                    <dd className="text-[14px] text-slate-600 dark:text-slate-300 leading-[1.8] max-w-[66ch]">
                      {item.detail}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {/* AI 协作工作流：Magpie 中枢 + MCP 清单 + Skills 分类 + 提示词原则 */}
          {workflow && (
            <section className="space-y-8">
              <div className="space-y-2">
                <h2 className="font-serif text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-[-0.015em]">
                  AI 协作工作流
                </h2>
                {workflow.summary && (
                  <p className="text-[14px] text-slate-600 dark:text-slate-300 leading-relaxed max-w-[68ch]">
                    {workflow.summary}
                  </p>
                )}
              </div>

              {workflow.clients && workflow.clients.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {workflow.clients.map((client) => (
                    <span
                      key={client}
                      className="px-2.5 py-1 rounded border border-[var(--border-paper)] bg-[var(--card-paper)] text-xs font-medium text-slate-700 dark:text-slate-200"
                    >
                      {client}
                    </span>
                  ))}
                </div>
              )}

              {workflow.mcps && workflow.mcps.length > 0 && (
                <div className="space-y-3">
                  <h3 className="font-serif text-base font-bold text-slate-900 dark:text-slate-100 flex items-baseline justify-between gap-2 pb-2 border-b border-[var(--border-paper)]">
                    <span>常用 MCP 服务</span>
                    <span className="font-mono text-xs font-normal tabular-nums text-slate-500 dark:text-slate-400">
                      {workflow.mcps.length} 项
                    </span>
                  </h3>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2.5">
                    {workflow.mcps.map((mcp) => (
                      <li
                        key={mcp.name}
                        className="flex items-baseline justify-between gap-3 py-1 border-b border-dashed border-[var(--border-paper)]/70 min-w-0"
                      >
                        <code className="font-mono text-[12.5px] font-medium text-sakura-700 dark:text-[var(--sakura-accent)] shrink-0">
                          {mcp.name}
                        </code>
                        <span className="text-[12.5px] text-slate-600 dark:text-slate-300 text-right truncate">
                          {mcp.desc}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {workflow.skillGroups && workflow.skillGroups.length > 0 && (
                <div className="space-y-3">
                  <h3 className="font-serif text-base font-bold text-slate-900 dark:text-slate-100 pb-2 border-b border-[var(--border-paper)]">
                    精选 Skills
                  </h3>
                  <dl className="divide-y divide-dashed divide-[var(--border-paper)]/80">
                    {workflow.skillGroups.map((group) => (
                      <div
                        key={group.category}
                        className="py-3 grid grid-cols-1 sm:grid-cols-[7.5rem_1fr] gap-2 sm:gap-6 items-baseline"
                      >
                        <dt className="text-[13px] font-semibold text-slate-800 dark:text-slate-200">
                          {group.category}
                        </dt>
                        <dd className="flex flex-wrap gap-1.5">
                          {group.items.map((skill) => (
                            <code
                              key={skill}
                              className="px-2 py-0.5 rounded bg-[var(--sakura-wash)] text-[11.5px] font-mono text-slate-700 dark:text-slate-200 border border-[var(--border-paper)]"
                            >
                              {skill}
                            </code>
                          ))}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}

              {workflow.principles && workflow.principles.length > 0 && (
                <div className="space-y-3">
                  <h3 className="font-serif text-base font-bold text-slate-900 dark:text-slate-100 pb-2 border-b border-[var(--border-paper)]">
                    提示词与协作准则
                  </h3>
                  <ul className="space-y-2.5 text-[14px] text-slate-700 dark:text-slate-200 leading-[1.75] max-w-[68ch]">
                    {workflow.principles.map((rule) => (
                      <li key={rule} className="flex items-start gap-2.5">
                        <span
                          aria-hidden="true"
                          className="mt-[0.65em] w-1.5 h-1.5 rounded-full bg-[var(--sakura-accent)] shrink-0 opacity-75"
                        />
                        <span>{rule}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {/* 常用工具与环境：分类横排清单，无厚重卡框堆叠 */}
          {data.tools.length > 0 && (
            <section className="space-y-4">
              <h2 className="font-serif text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-[-0.015em]">
                工具与环境
              </h2>
              <dl className="divide-y divide-[var(--border-paper)] border-t border-b border-[var(--border-paper)]">
                {data.tools.map((group) => (
                  <div
                    key={group.category}
                    className="py-5 grid grid-cols-1 sm:grid-cols-[10rem_1fr] gap-3 sm:gap-8 items-start"
                  >
                    <dt className="font-serif text-[15px] font-bold text-slate-900 dark:text-slate-100 sm:pt-0.5">
                      {group.category}
                    </dt>
                    <dd>
                      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3">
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
                                <div className="text-[13.5px] font-medium text-slate-800 dark:text-slate-100">
                                  {tool.name}
                                </div>
                              )}
                              {tool.desc && (
                                <p className="text-[12.5px] text-slate-500 dark:text-slate-400 leading-relaxed">
                                  {tool.desc}
                                </p>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          <footer className="pt-2 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span>更多记录</span>
            <nav aria-label="延伸阅读" className="flex flex-wrap items-center gap-x-5 gap-y-2">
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
              <Link
                href="/wallpapers"
                className="text-sakura-700 dark:text-[var(--sakura-accent)] hover:underline underline-offset-4"
              >
                番剧墙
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
            </nav>
          </footer>
        </article>
      </Container>
    </PageShell>
  );
}

export default Now;
