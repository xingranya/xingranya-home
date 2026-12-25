import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Link } from 'wouter';
import {
  ArrowDown,
  ArrowUpRight,
  BookOpen,
  Brain,
  ClipboardList,
  Code2,
  Database,
  GitBranch,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  PenTool,
  Search,
  Server,
  Smartphone,
  Terminal,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { PageShell } from '../components/layout/PageShell';
import { Container } from '../components/layout/Container';
import { getBlogPosts, getNowData } from '../content';
import wallpapersJson from '../content/pages/wallpapers.json';

type WorkflowTabId = 'mcps' | 'skills' | 'principles';

interface MagpieShot {
  id: string;
  lightSrc: string;
  lightWidth: number;
  lightHeight: number;
  darkSrc: string;
  darkWidth: number;
  darkHeight: number;
  alt: string;
  captionLight: string;
  captionDark: string;
}

const MAGPIE_SHOTS: Record<'usage' | 'redact' | 'memory', MagpieShot> = {
  usage: {
    id: 'usage',
    lightSrc: '/images/now/magpie-usage-light.webp',
    lightWidth: 1109,
    lightHeight: 782,
    darkSrc: '/images/now/magpie-usage.webp',
    darkWidth: 1105,
    darkHeight: 768,
    alt: 'Magpie 用量请求面板：约 846.5 亿 Token、43.3 万请求、95.80% 缓存命中率、已省 $5,687.72',
    captionLight: '用量面板：846.51 亿 Token，缓存命中 95.80%，已省 $5,687.72',
    captionDark: '用量面板：846.48 亿 Token，缓存命中 95.80%，已省 $5,687.72',
  },
  redact: {
    id: 'redact',
    lightSrc: '/images/now/magpie-redact-light.webp',
    lightWidth: 895,
    lightHeight: 780,
    darkSrc: '/images/now/magpie-redact.webp',
    darkWidth: 896,
    darkHeight: 779,
    alt: 'Magpie 本机脱敏面板：7,106,972 处已脱敏，请求离开本机前替换并在回复中还原',
    captionLight: '本机脱敏：7,106,972 处敏感词离机前替换',
    captionDark: '本机脱敏：7,106,972 处敏感词离机前替换',
  },
  memory: {
    id: 'memory',
    lightSrc: '/images/now/magpie-memory-light.webp',
    lightWidth: 895,
    lightHeight: 660,
    darkSrc: '/images/now/magpie-memory.webp',
    darkWidth: 895,
    darkHeight: 660,
    alt: 'Magpie 共享记忆面板：创建率 20.6 条/天、召回率 87.1%、跨客户端共用记忆',
    captionLight: '共享记忆：召回率 87.1%，跨客户端共用 68 条',
    captionDark: '共享记忆：召回率 87.1%，跨客户端共用 64 条',
  },
};

function MagpieShotImage({
  shot,
  eager = false,
  className,
}: {
  shot: MagpieShot;
  eager?: boolean;
  className: string;
}) {
  const loading = eager ? 'eager' : 'lazy';
  const fetchPriority = eager ? 'high' : undefined;
  return (
    <>
      <img
        src={shot.lightSrc}
        alt={shot.alt}
        width={shot.lightWidth}
        height={shot.lightHeight}
        loading={loading}
        fetchPriority={fetchPriority}
        decoding="async"
        className={`block dark:hidden ${className}`}
      />
      <img
        src={shot.darkSrc}
        alt={shot.alt}
        width={shot.darkWidth}
        height={shot.darkHeight}
        loading={loading}
        fetchPriority={fetchPriority}
        decoding="async"
        className={`hidden dark:block ${className}`}
      />
    </>
  );
}

function MagpieShotCaption({ shot }: { shot: MagpieShot }) {
  if (shot.captionLight === shot.captionDark) {
    return <>{shot.captionLight}</>;
  }
  return (
    <>
      <span className="dark:hidden">{shot.captionLight}</span>
      <span className="hidden dark:inline">{shot.captionDark}</span>
    </>
  );
}

const FEATURED_ANIME_IDS = ['3856', '3928', '3892'];

const MCP_ICON_MAP: Record<string, LucideIcon> = {
  anysearch: Search,
  context7: BookOpen,
  codegraph: GitBranch,
  dbx: Database,
  'magpie-memory': Brain,
  'magpie-artifacts': LayoutTemplate,
  'magpie-image': ImageIcon,
  stitch: Layers,
  motty: Terminal,
  pastememo: ClipboardList,
  andromeld: Smartphone,
  mslx: Server,
};

const TOOL_ICON_MAP: Record<string, LucideIcon> = {
  主力技术栈: Code2,
  编辑器与终端: Terminal,
  创作与效率: PenTool,
  系统与运维: Server,
};

const WORKFLOW_TABS: { id: WorkflowTabId; label: string }[] = [
  { id: 'mcps', label: '常用 MCP' },
  { id: 'skills', label: '精选 Skills' },
  { id: 'principles', label: '协作准则' },
];

export function Now() {
  const data = useMemo(() => getNowData(), []);
  const workflow = data.aiWorkflow;
  const [activeTab, setActiveTab] = useState<WorkflowTabId>('mcps');
  const [activeShot, setActiveShot] = useState<MagpieShot | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (activeShot) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [activeShot]);

  const recentPosts = useMemo(() => getBlogPosts(4), []);
  const featuredAnime = useMemo(() => {
    const byId = new Map(wallpapersJson.items.map((item) => [item.id, item]));
    return FEATURED_ANIME_IDS.map((id) => byId.get(id)).filter(
      (item): item is (typeof wallpapersJson.items)[number] => Boolean(item),
    );
  }, []);

  const stats = [
    { value: 14, label: 'MCP 服务' },
    { value: 72, label: 'Skills 技能库' },
    { value: 18, label: '同步客户端' },
    { value: wallpapersJson.items.length, label: '番剧收藏' },
  ];

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex = index;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % WORKFLOW_TABS.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + WORKFLOW_TABS.length) % WORKFLOW_TABS.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = WORKFLOW_TABS.length - 1;
    else return;
    event.preventDefault();
    const nextTab = WORKFLOW_TABS[nextIndex];
    setActiveTab(nextTab.id);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <PageShell>
      <Container size="default">
        <article className="paper-sheet-realistic p-6 sm:p-10 md:p-14 my-4 sm:my-8 space-y-16 sm:space-y-20 font-sans text-slate-800 dark:text-slate-200">
          {/* 1. Stage Hero：左文右图，1280x800 首屏完整呈现标题、一句话、主行动与实拍感插图 */}
          <header className="grid grid-cols-1 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] gap-8 lg:gap-12 items-center">
            <div className="space-y-6 min-w-0">
              <div className="space-y-3.5">
                <h1 className="font-serif text-4xl sm:text-5xl font-bold text-slate-950 dark:text-slate-50 tracking-[-0.025em] leading-[1.12] break-words min-w-0">
                  近况与工作流
                </h1>
                {data.intro && (
                  <p className="text-[15.5px] sm:text-base text-slate-600 dark:text-slate-300 leading-[1.75] max-w-[38ch]">
                    {data.intro}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <a
                  href="#workflow"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-sakura-700 text-white dark:bg-[var(--sakura-accent)] dark:text-slate-950 text-[13.5px] font-medium transition-[transform,opacity,background-color] duration-200 hover:-translate-y-0.5 hover:opacity-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sakura-accent)]"
                >
                  <span>查看工作流</span>
                  <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
                <a
                  href="https://blog.xran.uk"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded border border-[var(--border-paper)] bg-[var(--card-paper)] text-[13.5px] font-medium text-slate-800 dark:text-slate-100 transition-[transform,border-color,background-color] duration-200 hover:-translate-y-0.5 hover:bg-[var(--sakura-wash)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sakura-accent)]"
                >
                  <span>技术博客</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-sakura-700 dark:text-[var(--sakura-accent)]" aria-hidden="true" />
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-4 border-t border-[var(--border-paper)] text-xs text-slate-500 dark:text-slate-400">
                {data.updatedAt && (
                  <time dateTime={data.updatedAt} className="font-mono tabular-nums">
                    更新于 {data.updatedAt}
                  </time>
                )}
                {data.device?.map((spec) => (
                  <span key={spec} className="font-mono tabular-nums">
                    {spec}
                  </span>
                ))}
              </div>
            </div>

            <figure className="min-w-0 space-y-2.5">
              <button
                type="button"
                onClick={() => setActiveShot(MAGPIE_SHOTS.usage)}
                aria-label="放大查看 Magpie 用量面板截图"
                className="group block w-full overflow-hidden rounded border border-[var(--border-paper)] bg-[var(--sakura-wash)] cursor-zoom-in transition-[border-color,transform] duration-200 hover:border-[var(--sakura-accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sakura-accent)] motion-reduce:transition-none"
              >
                <MagpieShotImage
                  shot={MAGPIE_SHOTS.usage}
                  eager
                  className="w-full h-auto transition-transform duration-300 ease-out group-hover:scale-[1.012] motion-reduce:transform-none"
                />
              </button>
              <figcaption className="text-xs text-slate-500 dark:text-slate-400">
                <MagpieShotCaption shot={MAGPIE_SHOTS.usage} />
              </figcaption>
            </figure>
          </header>

          {/* 2. 真实计数细线索引带（均取自实测配置与快照，无虚构数字） */}
          <dl
            aria-label="当前快照统计"
            className="grid grid-cols-2 sm:grid-cols-4 border-y border-[var(--border-paper)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-paper)]"
          >
            {stats.map((stat) => (
              <div
                key={stat.label}
                className="py-5 sm:px-6 first:sm:pl-0 last:sm:pr-0 flex flex-col gap-1"
              >
                <dt className="text-xs text-slate-500 dark:text-slate-400 order-2">
                  {stat.label}
                </dt>
                <dd className="font-serif text-3xl sm:text-[2.1rem] font-bold text-slate-950 dark:text-slate-50 tabular-nums leading-none order-1">
                  {stat.value}
                </dd>
              </div>
            ))}
          </dl>

          {/* 3. 近期在忙什么：静物画幅 + 无边框十字细线编辑排版 */}
          {data.focus.length > 0 && (
            <section className="space-y-8" aria-labelledby="now-focus-heading">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <h2
                  id="now-focus-heading"
                  className="font-serif text-2xl sm:text-3xl font-bold text-slate-950 dark:text-slate-50 tracking-[-0.02em]"
                >
                  近期在忙什么
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  围绕双站、工具链与开源协作推进
                </span>
              </div>

              <dl className="grid grid-cols-1 md:grid-cols-2 border-t border-[var(--border-paper)]">
                {data.focus.map((item, idx) => (
                  <div
                    key={item.title}
                    className={`py-6 border-b border-[var(--border-paper)] space-y-2.5 ${
                      idx % 2 === 0 ? 'md:pr-10 md:border-r' : 'md:pl-10'
                    }`}
                  >
                    <dt className="font-serif text-lg font-bold text-slate-900 dark:text-slate-100">
                      {item.title}
                    </dt>
                    <dd className="text-[14px] text-slate-600 dark:text-slate-300 leading-[1.82] max-w-[54ch]">
                      {item.detail}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {/* 4. AI 协作工作流：Magpie 极简拓扑图 + 无障碍 3 标签切换 */}
          {workflow && (
            <section id="workflow" className="space-y-8 scroll-mt-24" aria-labelledby="now-workflow-heading">
              <div className="space-y-2.5">
                <h2
                  id="now-workflow-heading"
                  className="font-serif text-2xl sm:text-3xl font-bold text-slate-950 dark:text-slate-50 tracking-[-0.02em]"
                >
                  AI 协作工作流
                </h2>
                {workflow.summary && (
                  <p className="text-[14.5px] text-slate-600 dark:text-slate-300 leading-[1.75]">
                    {workflow.summary}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                {[MAGPIE_SHOTS.redact, MAGPIE_SHOTS.memory].map((shot) => (
                  <figure key={shot.id} className="min-w-0 space-y-2.5">
                    <button
                      type="button"
                      onClick={() => setActiveShot(shot)}
                      aria-label={`放大查看 ${shot.captionLight}`}
                      className="group block w-full overflow-hidden rounded border border-[var(--border-paper)] bg-[var(--sakura-wash)] cursor-zoom-in transition-[border-color,transform] duration-200 hover:border-[var(--sakura-accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sakura-accent)] motion-reduce:transition-none"
                    >
                      <MagpieShotImage
                        shot={shot}
                        className="w-full h-auto transition-transform duration-300 ease-out group-hover:scale-[1.012] motion-reduce:transform-none"
                      />
                    </button>
                    <figcaption className="text-xs text-slate-500 dark:text-slate-400">
                      <MagpieShotCaption shot={shot} />
                    </figcaption>
                  </figure>
                ))}
              </div>

              {/* 极简 Magpie 分发拓扑（纯线条与可点击节点，零厚重嵌套卡） */}
              <div
                aria-label="Magpie 工作流拓扑示意图"
                className="py-6 border-y border-[var(--border-paper)] grid grid-cols-1 md:grid-cols-[minmax(0,0.9fr)_44px_minmax(0,1fr)_44px_minmax(0,1.2fr)] gap-4 md:gap-0 items-center"
              >
                <div className="space-y-1">
                  <div className="font-serif text-lg font-bold text-slate-950 dark:text-slate-50">
                    Magpie 中枢
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    统一配置、全局准则与隐私脱敏
                  </p>
                </div>

                <svg
                  aria-hidden="true"
                  viewBox="0 0 44 24"
                  className="hidden md:block w-11 h-6"
                  fill="none"
                >
                  <line x1="2" y1="12" x2="36" y2="12" stroke="var(--sakura-accent)" strokeOpacity="0.45" strokeWidth="1.25" />
                  <polyline
                    points="31,7 37,12 31,17"
                    stroke="var(--sakura-accent)"
                    strokeWidth="1.25"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>

                <div className="flex flex-wrap md:flex-col gap-2">
                  {WORKFLOW_TABS.map((tab, i) => {
                    const isSelected = activeTab === tab.id;
                    const countText =
                      tab.id === 'mcps'
                        ? '14 项'
                        : tab.id === 'skills'
                          ? '72 项'
                          : `${workflow.principles?.length ?? 0} 条`;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(tab.id);
                          tabRefs.current[i]?.focus();
                        }}
                        className={`inline-flex items-center justify-between gap-3 px-3 py-1.5 rounded border text-xs font-medium transition-[background-color,border-color,color] duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sakura-accent)] ${
                          isSelected
                            ? 'border-[var(--sakura-accent)] bg-[var(--sakura-wash)] text-sakura-700 dark:text-[var(--sakura-accent)]'
                            : 'border-[var(--border-paper)] text-slate-700 dark:text-slate-300 hover:bg-[var(--sakura-wash)]'
                        }`}
                      >
                        <span>{tab.label}</span>
                        <span className="font-mono tabular-nums opacity-80">{countText}</span>
                      </button>
                    );
                  })}
                </div>

                <svg
                  aria-hidden="true"
                  viewBox="0 0 44 24"
                  className="hidden md:block w-11 h-6"
                  fill="none"
                >
                  <line x1="2" y1="12" x2="36" y2="12" stroke="var(--sakura-accent)" strokeOpacity="0.45" strokeWidth="1.25" />
                  <polyline
                    points="31,7 37,12 31,17"
                    stroke="var(--sakura-accent)"
                    strokeWidth="1.25"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>

                {workflow.clients && workflow.clients.length > 0 && (
                  <div className="space-y-2 min-w-0">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      主力同步客户端（共 18 个）
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {workflow.clients.map((client) => (
                        <span
                          key={client}
                          className="px-2.5 py-1 rounded border border-[var(--border-paper)] text-xs text-slate-700 dark:text-slate-200"
                        >
                          {client}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 交互式 3 标签页 */}
              <div className="space-y-6">
                <div
                  role="tablist"
                  aria-label="工作流详情切换"
                  className="flex items-center gap-6 border-b border-[var(--border-paper)]"
                >
                  {WORKFLOW_TABS.map((tab, idx) => {
                    const selected = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        ref={(el) => {
                          tabRefs.current[idx] = el;
                        }}
                        id={`now-tab-${tab.id}`}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        aria-controls={`now-panel-${tab.id}`}
                        tabIndex={selected ? 0 : -1}
                        onClick={() => setActiveTab(tab.id)}
                        onKeyDown={(e) => handleTabKeyDown(e, idx)}
                        className={`relative pb-3 text-sm font-medium transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--sakura-accent)] ${
                          selected
                            ? 'text-sakura-700 dark:text-[var(--sakura-accent)]'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        {tab.label}
                        {selected && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-x-0 bottom-[-1px] h-[2px] bg-[var(--sakura-accent)]"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                {activeTab === 'mcps' && workflow.mcps && (
                  <div
                    id="now-panel-mcps"
                    role="tabpanel"
                    aria-labelledby="now-tab-mcps"
                    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-5"
                  >
                    {workflow.mcps.map((mcp) => {
                      const Icon = MCP_ICON_MAP[mcp.name] ?? Layers;
                      return (
                        <div
                          key={mcp.name}
                          className="pb-4 border-b border-[var(--border-paper)] flex items-start gap-3 min-w-0"
                        >
                          <Icon
                            className="w-4 h-4 mt-0.5 shrink-0 text-sakura-700 dark:text-[var(--sakura-accent)]"
                            strokeWidth={1.6}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 space-y-0.5">
                            <code className="block font-mono text-[13px] font-medium text-slate-900 dark:text-slate-100 truncate">
                              {mcp.name}
                            </code>
                            <p className="text-[12.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
                              {mcp.desc}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {activeTab === 'skills' && workflow.skillGroups && (
                  <dl
                    id="now-panel-skills"
                    role="tabpanel"
                    aria-labelledby="now-tab-skills"
                    className="divide-y divide-[var(--border-paper)]"
                  >
                    {workflow.skillGroups.map((group) => (
                      <div
                        key={group.category}
                        className="py-4 grid grid-cols-1 sm:grid-cols-[8.5rem_1fr] gap-2.5 sm:gap-8 items-baseline"
                      >
                        <dt className="font-serif text-[15px] font-bold text-slate-900 dark:text-slate-100">
                          {group.category}
                        </dt>
                        <dd className="flex flex-wrap gap-2">
                          {group.items.map((skill) => (
                            <code
                              key={skill}
                              className="px-2.5 py-0.5 rounded bg-[var(--sakura-wash)] border border-[var(--border-paper)] font-mono text-xs text-slate-700 dark:text-slate-200"
                            >
                              {skill}
                            </code>
                          ))}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}

                {activeTab === 'principles' && workflow.principles && (
                  <ol
                    id="now-panel-principles"
                    role="tabpanel"
                    aria-labelledby="now-tab-principles"
                    className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-5"
                  >
                    {workflow.principles.map((rule, index) => (
                      <li
                        key={rule}
                        className="pb-4 border-b border-[var(--border-paper)] flex items-baseline gap-4"
                      >
                        <span className="font-serif text-xl font-bold tabular-nums text-sakura-700 dark:text-[var(--sakura-accent)] shrink-0">
                          {index + 1}
                        </span>
                        <span className="text-[14px] text-slate-700 dark:text-slate-200 leading-[1.78]">
                          {rule}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </section>
          )}

          {/* 5. 工具与环境：干净的规格横排表 */}
          {data.tools.length > 0 && (
            <section className="space-y-6" aria-labelledby="now-tools-heading">
              <h2
                id="now-tools-heading"
                className="font-serif text-2xl sm:text-3xl font-bold text-slate-950 dark:text-slate-50 tracking-[-0.02em]"
              >
                工具与环境
              </h2>
              <dl className="divide-y divide-[var(--border-paper)] border-y border-[var(--border-paper)]">
                {data.tools.map((group) => {
                  const GroupIcon = TOOL_ICON_MAP[group.category] ?? Code2;
                  return (
                    <div
                      key={group.category}
                      className="py-5 sm:py-6 grid grid-cols-1 sm:grid-cols-[11rem_1fr] gap-3 sm:gap-8 items-start"
                    >
                      <dt className="font-serif text-[15.5px] font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 sm:pt-0.5">
                        <GroupIcon
                          className="w-4 h-4 shrink-0 text-sakura-700 dark:text-[var(--sakura-accent)]"
                          strokeWidth={1.6}
                          aria-hidden="true"
                        />
                        <span>{group.category}</span>
                      </dt>
                      <dd>
                        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3.5">
                          {group.items.map((tool) => {
                            const isSafeUrl = Boolean(tool.url && /^https:\/\//.test(tool.url));
                            return (
                              <li key={tool.name} className="min-w-0 space-y-0.5">
                                {isSafeUrl ? (
                                  <a
                                    href={tool.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="group inline-flex items-center gap-1 text-[13.5px] font-medium text-sakura-700 dark:text-[var(--sakura-accent)] hover:underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sakura-accent)] rounded-sm"
                                  >
                                    <span className="truncate">{tool.name}</span>
                                    <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-75 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transform-none" aria-hidden="true" />
                                  </a>
                                ) : (
                                  <div className="text-[13.5px] font-medium text-slate-900 dark:text-slate-100">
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
                  );
                })}
              </dl>
            </section>
          )}

          {/* 6. 图文双栏：近期番剧实拍封面 + 最新博客文章索引 */}
          <section
            className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] gap-10 lg:gap-12 items-start"
            aria-labelledby="now-recent-heading"
          >
            <div className="space-y-4 min-w-0">
              <div className="flex items-baseline justify-between gap-3">
                <h2
                  id="now-recent-heading"
                  className="font-serif text-xl sm:text-2xl font-bold text-slate-950 dark:text-slate-50"
                >
                  最近在追
                </h2>
                <Link
                  href="/wallpapers"
                  className="inline-flex items-center gap-1 text-xs font-medium text-sakura-700 dark:text-[var(--sakura-accent)] hover:underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sakura-accent)] rounded-sm"
                >
                  <span>全部 {wallpapersJson.items.length} 部</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
              <div className="grid grid-cols-3 gap-3 sm:gap-4">
                {featuredAnime.map((anime) => (
                  <Link
                    key={anime.id}
                    href="/wallpapers"
                    className="group min-w-0 space-y-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sakura-accent)] rounded"
                  >
                    <div className="overflow-hidden rounded border border-[var(--border-paper)] bg-[var(--sakura-wash)] aspect-[3/4]">
                      <img
                        src={anime.image}
                        alt={`${anime.title} 封面`}
                        width={anime.width}
                        height={anime.height}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03] motion-reduce:transform-none"
                      />
                    </div>
                    <p className="text-xs font-medium text-slate-800 dark:text-slate-200 line-clamp-2 leading-snug group-hover:text-sakura-700 dark:group-hover:text-[var(--sakura-accent)] transition-colors">
                      {anime.title}
                    </p>
                  </Link>
                ))}
              </div>
            </div>

            <div className="space-y-4 min-w-0">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="font-serif text-xl sm:text-2xl font-bold text-slate-950 dark:text-slate-50">
                  最新笔记
                </h2>
                <a
                  href="https://blog.xran.uk"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-sakura-700 dark:text-[var(--sakura-accent)] hover:underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sakura-accent)] rounded-sm"
                >
                  <span>前往博客</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
              <ul className="divide-y divide-[var(--border-paper)] border-t border-b border-[var(--border-paper)]">
                {recentPosts.map((post) => (
                  <li key={post.slug}>
                    <a
                      href={post.url}
                      target="_blank"
                      rel="noreferrer"
                      className="group py-3.5 flex items-baseline justify-between gap-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sakura-accent)] rounded-sm"
                    >
                      <span className="text-[13.5px] font-medium text-slate-800 dark:text-slate-100 group-hover:text-sakura-700 dark:group-hover:text-[var(--sakura-accent)] transition-colors line-clamp-2 leading-snug min-w-0">
                        {post.title}
                      </span>
                      <time
                        dateTime={post.date}
                        className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 shrink-0"
                      >
                        {post.date}
                      </time>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <footer className="pt-6 border-t border-[var(--border-paper)] flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span>延伸阅读</span>
            <nav aria-label="延伸阅读" className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <Link
                href="/about"
                className="text-sakura-700 dark:text-[var(--sakura-accent)] hover:underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sakura-accent)] rounded-sm"
              >
                关于我
              </Link>
              <Link
                href="/says"
                className="text-sakura-700 dark:text-[var(--sakura-accent)] hover:underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sakura-accent)] rounded-sm"
              >
                日常说说
              </Link>
              <Link
                href="/friends"
                className="text-sakura-700 dark:text-[var(--sakura-accent)] hover:underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sakura-accent)] rounded-sm"
              >
                朋友
              </Link>
            </nav>
          </footer>
        </article>

        <dialog
          ref={dialogRef}
          aria-labelledby="magpie-shot-dialog-caption"
          onClose={() => setActiveShot(null)}
          onClick={(event) => {
            if (event.target === event.currentTarget) setActiveShot(null);
          }}
          className="m-auto w-fit max-w-[94vw] max-h-[92dvh] p-0 rounded border border-[var(--border-paper)] bg-[var(--card-paper)] text-slate-900 dark:text-slate-100 overflow-hidden backdrop:bg-slate-950/75"
        >
          {activeShot && (
            <div className="flex flex-col max-h-[92dvh]">
              <div className="flex items-center justify-between gap-4 px-4 py-2.5 border-b border-[var(--border-paper)]">
                <p id="magpie-shot-dialog-caption" className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 truncate">
                  <MagpieShotCaption shot={activeShot} />
                </p>
                <button
                  type="button"
                  onClick={() => setActiveShot(null)}
                  aria-label="关闭放大预览"
                  className="shrink-0 p-1.5 rounded text-slate-600 dark:text-slate-300 hover:bg-[var(--sakura-wash)] hover:text-sakura-700 dark:hover:text-[var(--sakura-accent)] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sakura-accent)]"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              <div className="overflow-auto p-2">
                <MagpieShotImage
                  shot={activeShot}
                  className="w-auto max-w-[min(92vw,1160px)] h-auto max-h-[calc(92dvh-4.5rem)] object-contain mx-auto rounded-sm"
                />
              </div>
            </div>
          )}
        </dialog>
      </Container>
    </PageShell>
  );
}

export default Now;
