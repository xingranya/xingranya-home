import React, { useMemo } from 'react';
import { PageShell } from '../components/layout/PageShell';
import { Container } from '../components/layout/Container';
import { getGitHubActivity, getProjects, siteConfig } from '../content';
import type { AboutProject } from '../types';
import { MapPin, Mail, ArrowUpRight, Star, GitPullRequest } from 'lucide-react';
import { SocialLinks } from '../components/ui/SocialLinks';
import { TechIcon } from '../components/ui/TechIcon';

function ProjectMeta({ project }: { project: AboutProject }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-sans tabular-nums text-slate-500 dark:text-slate-400">
      <span
        className={
          project.role === 'author'
            ? 'font-medium text-sakura-700 dark:text-sakura-300'
            : 'font-medium text-amber-700 dark:text-amber-300'
        }
      >
        {project.role === 'author' ? '原创' : '参与贡献'}
      </span>
      {project.language && (
        <>
          <span className="opacity-40">&bull;</span>
          <span>{project.language}</span>
        </>
      )}
      {(project.stars || 0) > 0 && (
        <>
          <span className="opacity-40">&bull;</span>
          <span className="inline-flex items-center gap-0.5">
            <Star className="w-3 h-3" />
            {project.stars}
          </span>
        </>
      )}
      {project.pushedAt && (
        <>
          <span className="opacity-40">&bull;</span>
          <span>{project.pushedAt}</span>
        </>
      )}
    </div>
  );
}

export const About: React.FC = () => {
  const about = siteConfig.about;
  const author = siteConfig.author;
  const projects = useMemo(() => getProjects().slice(0, 12), []);
  const githubActivity = useMemo(() => getGitHubActivity(), []);

  return (
    <PageShell>
      <Container size="wide">
        <article className="paper-sheet-realistic p-6 sm:p-10 md:p-12 font-sans space-y-12 my-4 sm:my-8 text-slate-800 dark:text-slate-200">
          {/* 顶部身份区：直接以 H1 开篇，去掉多余英文眉标 */}
          <header className="pb-8 border-b border-[var(--border-paper)]">
            <div className="flex flex-col md:flex-row items-center md:items-start gap-6 sm:gap-8 text-center md:text-left">
              <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full p-1 bg-gradient-to-tr from-sakura-200 to-sakura-300/40 dark:from-sakura-400/50 dark:to-sakura-700/40 shadow-sm shrink-0">
                <img
                  src={author.avatar || '/avatar.webp'}
                  alt={author.name}
                  className="w-full h-full rounded-full object-cover shadow-[inset_0_0_0_1px_rgba(0,0,0,0.06)] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]"
                />
              </div>

              <div className="flex-1 space-y-3">
                <h1 className="font-serif text-2xl sm:text-4xl font-bold text-slate-950 dark:text-slate-50 tracking-[-0.02em]">
                  {author.name}
                </h1>

                <p className="text-base sm:text-lg text-slate-700 dark:text-slate-200 leading-relaxed font-serif max-w-[65ch] text-pretty">
                  {author.description}
                </p>

                {about?.bio && (
                  <p className="text-sm sm:text-[15px] text-slate-600 dark:text-slate-300 leading-loose font-sans max-w-[65ch] text-pretty">
                    {about.bio.split(/(Java|Rust|Vue3|Node\.js|React)/g).map((part, index) =>
                      /^(Java|Rust|Vue3|Node\.js|React)$/.test(part) ? (
                        <span
                          key={index}
                          className="font-medium text-sakura-700 dark:text-[var(--sakura-accent)]"
                        >
                          {part}
                        </span>
                      ) : (
                        part
                      ),
                    )}
                  </p>
                )}

                {about?.quote && (
                  <p className="text-base text-slate-500 dark:text-slate-400 font-quote">
                    「{about.quote}」
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 pt-1 text-[13px] font-sans text-slate-500 dark:text-slate-400">
                  {author.location && (
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-sakura-600 dark:text-sakura-300" />
                      <span>{author.location}</span>
                    </span>
                  )}
                  {author.statusBadge && (
                    <>
                      {author.location && <span className="opacity-40">&bull;</span>}
                      <span>{author.statusBadge}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {author.socials && author.socials.length > 0 && (
              <div className="mt-6 pt-5 border-t border-slate-200/50 dark:border-white/[0.06] flex flex-wrap items-center justify-center md:justify-start gap-2.5 relative z-20">
                <SocialLinks items={author.socials} variant="chip" />
              </div>
            )}
          </header>

          {/* 技术栈：扁平纸面分区，去掉套娃双层边框 */}
          {about?.techCategories && about.techCategories.length > 0 && (
            <section className="space-y-5">
              <div className="flex items-baseline justify-between border-b border-[var(--border-paper)] pb-2.5">
                <h2 className="font-serif text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-[-0.015em]">
                  {about.techStackTitle || '技术栈'}
                </h2>
                <span className="text-xs font-sans tabular-nums text-slate-500 dark:text-slate-400">
                  共 {about.techCategories.reduce((acc, cur) => acc + cur.items.length, 0)} 项
                </span>
              </div>

              {about.techStackDesc && (
                <p className="text-sm text-slate-600 dark:text-slate-300 font-sans leading-relaxed max-w-[65ch]">
                  {about.techStackDesc}
                </p>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {about.techCategories.map((catGroup) => (
                  <div
                    key={catGroup.category}
                    className="p-5 rounded border border-[var(--border-paper)] bg-[var(--card-paper)] space-y-3.5"
                  >
                    <div className="flex items-baseline justify-between pb-2 border-b border-slate-200/50 dark:border-white/[0.07]">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {catGroup.category}
                      </h3>
                      <span className="text-xs tabular-nums text-slate-400 dark:text-slate-500">
                        {catGroup.items.length}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {catGroup.items.map((item) => (
                        <div
                          key={item.name}
                          className="flex flex-col justify-center gap-0.5 rounded bg-sakura-50/45 dark:bg-white/[0.03] px-3 py-2.5"
                        >
                          <div className="flex items-center gap-2">
                            <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center">
                              <TechIcon
                                name={item.icon || item.name}
                                className="h-4 w-4"
                                aria-hidden="true"
                              />
                            </span>
                            <span className="min-w-0 truncate text-[13px] font-medium text-slate-800 dark:text-slate-100">
                              {item.name}
                            </span>
                          </div>
                          {item.desc && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 font-sans line-clamp-1 leading-normal pl-6">
                              {item.desc}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 荣誉与奖项 */}
          {about?.awards && about.awards.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-baseline justify-between border-b border-[var(--border-paper)] pb-2.5">
                <h2 className="font-serif text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-[-0.015em]">
                  {about.awardsTitle || '荣誉与奖项'}
                </h2>
                <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {about.awards.length} 项
                </span>
              </div>
              <ul className="space-y-2.5 list-disc pl-5 marker:text-sakura-400 dark:marker:text-sakura-400/70">
                {about.awards.map((award) => (
                  <li
                    key={award}
                    className="text-sm sm:text-[15px] text-slate-700 dark:text-slate-300 font-sans leading-relaxed"
                  >
                    {award}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* 项目与贡献 */}
          {projects.length > 0 && (
            <section className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2 border-b border-[var(--border-paper)] pb-2.5">
                <h2 className="font-serif text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-[-0.015em]">
                  {about?.projectsTitle || '项目与贡献'}
                </h2>
                <a
                  href={author.github}
                  target="_blank"
                  rel="noreferrer"
                  className="group inline-flex items-center gap-1 text-[13px] font-sans text-sakura-700 dark:text-[var(--sakura-accent)] hover:underline underline-offset-4"
                >
                  <span>更多仓库见 GitHub</span>
                  <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </a>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {projects.map((project) => (
                  <a
                    key={project.url}
                    href={project.homepage || project.url}
                    target="_blank"
                    rel="noreferrer"
                    className="paper-card group flex flex-col justify-between gap-2.5 p-4 rounded border border-[var(--border-paper)] bg-[var(--card-paper)] hover:-translate-y-[1.5px] hover:border-sakura-300/85 dark:hover:border-sakura-400/45 transition-[transform,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-serif text-[15px] font-bold text-slate-900 dark:text-slate-100 group-hover:text-sakura-700 dark:group-hover:text-[var(--sakura-accent)] transition-colors duration-200 break-all">
                          {project.name}
                        </span>
                        <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-sakura-600 dark:group-hover:text-sakura-300 shrink-0 mt-0.5 transition-[transform,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </div>
                      <p className="text-[13.5px] text-slate-600 dark:text-slate-300 font-sans leading-relaxed">
                        {project.desc}
                      </p>
                    </div>
                    <ProjectMeta project={project} />
                  </a>
                ))}
              </div>

              {/* 近期 GitHub 开源贡献动态 */}
              {githubActivity.recentPullRequests.length > 0 && (
                <div className="pt-3 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1.5">
                    <h3 className="font-serif text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-[-0.01em] inline-flex items-center gap-2">
                      <GitPullRequest className="w-4 h-4 text-sakura-600 dark:text-[var(--sakura-accent)] shrink-0" />
                      <span>近期 GitHub 贡献动态</span>
                    </h3>
                    <span className="text-xs font-sans tabular-nums text-slate-500 dark:text-slate-400">
                      近一年 {githubActivity.summary.totalContributions.toLocaleString()} 次贡献 ·{' '}
                      {githubActivity.summary.commits.toLocaleString()} Commits ·{' '}
                      {githubActivity.summary.pullRequests} PRs（同步于 {githubActivity.updatedAt}）
                    </span>
                  </div>

                  <div className="rounded border border-[var(--border-paper)] bg-[var(--card-paper)] divide-y divide-slate-200/55 dark:divide-white/[0.06]">
                    {githubActivity.recentPullRequests.map((pr) => (
                      <a
                        key={pr.url}
                        href={pr.url}
                        target="_blank"
                        rel="noreferrer"
                        className="group flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 hover:bg-sakura-50/40 dark:hover:bg-white/[0.03] transition-colors duration-200"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-sans tabular-nums">
                            <span
                              className={
                                pr.status === 'merged'
                                  ? 'font-medium text-emerald-700 dark:text-emerald-400'
                                  : 'font-medium text-amber-700 dark:text-amber-300'
                              }
                            >
                              {pr.status === 'merged' ? '已合入' : '评审中'}
                            </span>
                            <span className="opacity-35">&bull;</span>
                            <span className="font-mono text-slate-600 dark:text-slate-300">
                              {pr.repo} #{pr.number}
                            </span>
                          </div>
                          <p className="text-[13.5px] font-sans text-slate-800 dark:text-slate-100 group-hover:text-sakura-700 dark:group-hover:text-[var(--sakura-accent)] transition-colors duration-200 leading-snug">
                            {pr.title}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 text-xs font-sans tabular-nums text-slate-500 dark:text-slate-400">
                          <time dateTime={pr.date}>{pr.date}</time>
                          <ArrowUpRight className="w-3.5 h-3.5 opacity-55 transition-[transform,opacity,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:opacity-100 group-hover:text-sakura-600 dark:group-hover:text-sakura-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                        </div>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* 关于本站：统一为温润粉笺纸色，移除冷蓝渐变 */}
          <section className="p-5 sm:p-6 rounded border border-[var(--border-paper)] bg-[var(--card-paper)] space-y-3">
            <h3 className="font-serif text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-[-0.01em]">
              {about?.designTitle || '关于本站'}
            </h3>

            <p className="text-sm text-slate-600 dark:text-slate-300 font-sans leading-relaxed max-w-[65ch]">
              {about?.designPhilosophy ||
                '主站用来放下手记、动态和朋友。技术长文放在 blog.xran.uk，两边分开，互不打扰。'}
            </p>

            <div className="pt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-sans text-slate-500 dark:text-slate-400 border-t border-slate-200/50 dark:border-white/[0.06]">
              <span>技术驱动：Rsbuild · React 19 · Tailwind CSS</span>
              <span className="opacity-40">&bull;</span>
              <span>字体体系：系统无衬线 · Noto Serif SC · JetBrains Mono</span>
            </div>
          </section>

          <div className="text-center pt-5 border-t border-[var(--border-paper)]">
            <p className="text-sm text-slate-600 dark:text-slate-300 font-sans">
              如果你也喜欢折腾技术、做有趣项目，欢迎来信交流。
            </p>
            <a
              href={`mailto:${author.email}`}
              className="mt-3 inline-flex items-center gap-2 px-4 py-2 rounded bg-sakura-50 dark:bg-[var(--sakura-wash)] text-sakura-700 dark:text-sakura-200 border border-sakura-300/80 dark:border-sakura-400/35 text-[13px] font-sans font-medium hover:bg-sakura-100/75 dark:hover:bg-sakura-400/20 transition-colors duration-200"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>{author.email}</span>
            </a>
          </div>
        </article>
      </Container>
    </PageShell>
  );
};
