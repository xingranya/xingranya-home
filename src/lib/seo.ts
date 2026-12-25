import { getDiaryBySlug, siteConfig } from '../content';

export const sections = [
  { label: '归档', paths: ['/archives', '/timeline', '/archive'] },
  { label: '手记', paths: ['/diaries', '/journal', '/shouji'] },
  { label: '动态', paths: ['/says', '/record'] },
  { label: '近况', paths: ['/now'] },
  { label: '友链', paths: ['/friends', '/friend'] },
  { label: '番剧墙', paths: ['/wallpapers'] },
  { label: '站点地图', paths: ['/sitemap'] },
  { label: '关于', paths: ['/about'] },
];

const OG_IMAGE_MAP: Record<string, string> = {
  '/': '/og/home.png',
  '/about': '/og/about.png',
  '/archives': '/og/archives.png',
  '/diaries': '/og/diaries.png',
  '/says': '/og/says.png',
  '/friends': '/og/friends.png',
  '/wallpapers': '/og/wallpapers.png',
  '/now': '/og/now.png',
};

const HOME_TITLE = `${siteConfig.title} — 全栈开发、AI 工程与数字花园`;
const HOME_DESCRIPTION =
  '星苒鸭的个人主页与数字花园，聚焦 Java、Vue 3、React 与 Node.js 全栈开发及 AI 工程实践，记录手记、动态、番剧墙与友链；技术长文在 blog.xran.uk。';

const SECTION_META: Record<string, { title: string; description: string }> = {
  '/about': {
    title: `关于 · ${siteConfig.title} — 全栈开发与开源贡献者`,
    description:
      '关于星苒鸭：计算机科学与技术本科生与全栈开发爱好者，常用 Java、Vue 3、React、Node.js 构建项目并参与开源贡献，汇总个人简介、荣誉奖项与精选作品。',
  },
  '/archives': {
    title: `时光归档 · ${siteConfig.title} — 手记与博客时间线`,
    description:
      '按时间脉络汇总星苒鸭的个人手记、日常记录与 blog.xran.uk 技术长文更新索引，方便快速回顾不同阶段的学习轨迹、折腾笔记与开发足迹。',
  },
  '/diaries': {
    title: `手记 · ${siteConfig.title} — 代码之外的随笔与思考`,
    description:
      '星苒鸭的个人手记与随笔合集，记录编程与日常之外的片段观察、生活切片、深夜思考与创作心境，保留真实克制的文字与时间印记。',
  },
  '/says': {
    title: `动态 · ${siteConfig.title} — 日常碎碎念与近况短记`,
    description:
      '星苒鸭的短动态时间线，用来记录一闪而过的灵感、工具折腾心得、日常切片与正在发生的小事，比长篇博客更轻量、更即时。',
  },
  '/now': {
    title: `近况 · ${siteConfig.title} — 此刻专注与常用开发工具`,
    description:
      '了解星苒鸭此刻正在专注的全栈工程实践、AI 开发工作流、双站维护与开源修复方向，以及日常使用的技术栈、系统运维与协作工具清单。',
  },
  '/friends': {
    title: `友链 · ${siteConfig.title} — 独立博客与同好站点导航`,
    description:
      '山海相逢，灵感共振。这里收录星苒鸭常读的独立博客与同好站点，支持按名称、技术栈或简介筛选，并附本站信息方便邮件交换友链。',
  },
  '/wallpapers': {
    title: `番剧墙 · ${siteConfig.title} — 追番收藏与封面索引`,
    description:
      '星苒鸭的个人番剧墙，收录喜欢的动画封面、中文简介与剧情梗概，支持按片名、年份或类型自由筛选浏览，记录看过的故事与审美偏好。',
  },
  '/sitemap': {
    title: `站点地图 · ${siteConfig.title} — 全站栏目与内容索引`,
    description:
      '星苒鸭个人主页（xran.uk）的完整导航与内容索引，集中列出全部公开栏目、可索引手记及 RSS 与博客订阅入口，便于访客与搜索引擎浏览。',
  },
};

function getPersonSameAs(): string[] {
  return Array.from(
    new Set(
      (siteConfig.author?.socials || [])
        .map((item) => item.url?.trim() || '')
        .filter((url) => url.startsWith('https://'))
        .map((url) => (url === 'https://blog.xran.uk' ? 'https://blog.xran.uk/' : url)),
    ),
  );
}

function visualWidth(text: string): number {
  let width = 0;
  for (const ch of text) {
    width += ch.charCodeAt(0) > 127 ? 2 : 1;
  }
  return width;
}

export function getPageMeta(pathname: string) {
  const normalized = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
  const section = sections.find((item) => item.paths.includes(normalized));
  const diaryMatch = normalized.match(/^\/(?:diaries|journal|shouji)\/([^/]+)$/);
  const diary = diaryMatch ? getDiaryBySlug(decodeURIComponent(diaryMatch[1])) : null;
  let title = HOME_TITLE;
  let description = HOME_DESCRIPTION;
  let canonicalPath = normalized;
  let indexable = true;
  let notFound = false;
  let ogType = 'website';

  if (diary) {
    title = `${diary.title} · 手记 · ${siteConfig.title}`;
    const rawSummary = (diary.summary || '').trim();
    if (rawSummary) {
      description =
        visualWidth(rawSummary) < 70
          ? `${rawSummary} —— ${siteConfig.title}个人手记（${diary.date}），记录代码与技术之外的简短随想与生活片段。`
          : rawSummary;
    }
    canonicalPath = `/diaries/${diary.slug}`;
    indexable = diary.indexable !== false && !diary.draft;
    ogType = 'article';
  } else if (section) {
    canonicalPath = section.paths[0];
    if (canonicalPath === '/about') ogType = 'profile';
    const sectionMeta = SECTION_META[canonicalPath];
    title = sectionMeta?.title || `${section.label} · ${siteConfig.title}`;
    description = sectionMeta?.description || description;
  } else if (normalized !== '/') {
    title = `页面未找到 · ${siteConfig.title}`;
    description = '请求的页面不存在或已归档。';
    indexable = false;
    notFound = true;
  }

  const canonical = notFound ? null : new URL(canonicalPath, siteConfig.url).href;
  const hreflang = indexable && canonical ? canonical : null;
  const ogPath = diary ? '/og/diaries.png' : (OG_IMAGE_MAP[canonicalPath] || '/og/home.png');
  const ogImage = new URL(ogPath, siteConfig.url).href;
  const ogImageAlt = `${title} · 分享卡片`;
  const personId = `${siteConfig.url}/#person`;
  const graph: Record<string, unknown>[] = [
    { '@type': 'WebSite', '@id': `${siteConfig.url}/#website`, url: `${siteConfig.url}/`, name: siteConfig.title, description: HOME_DESCRIPTION, inLanguage: 'zh-CN', publisher: { '@id': personId } },
    { '@type': 'Person', '@id': personId, name: siteConfig.author.name, alternateName: 'xingranya', url: `${siteConfig.url}/`, image: `${siteConfig.url}/avatar.webp`, sameAs: getPersonSameAs() },
  ];
  if (diary && indexable) {
    graph.push({ '@type': 'BlogPosting', '@id': `${canonical}#article`, headline: diary.title, description, image: ogImage, datePublished: diary.date, dateModified: diary.date, author: { '@id': personId }, mainEntityOfPage: canonical, url: canonical, inLanguage: 'zh-CN' });
    graph.push({ '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: '首页', item: `${siteConfig.url}/` },
      { '@type': 'ListItem', position: 2, name: '手记', item: `${siteConfig.url}/diaries` },
      { '@type': 'ListItem', position: 3, name: diary.title, item: canonical },
    ] });
  } else if (section && indexable && canonical) {
    if (canonicalPath === '/about') {
      graph.push({ '@type': 'ProfilePage', '@id': `${canonical}#profile`, url: canonical, name: title, description, inLanguage: 'zh-CN', mainEntity: { '@id': personId } });
    }
    graph.push({ '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: '首页', item: `${siteConfig.url}/` },
      { '@type': 'ListItem', position: 2, name: section.label, item: canonical },
    ] });
  }
  return { title, description, canonical, hreflang, ogType, ogImage, ogImageAlt, robots: indexable ? 'index,follow' : 'noindex,follow', notFound, markdown: diary && indexable ? `${canonical}/index.md` : null, jsonLd: { '@context': 'https://schema.org', '@graph': graph } };
}

export function applyPageMeta(pathname: string) {
  const meta = getPageMeta(pathname);
  document.title = meta.title;
  for (const [selector, value] of Object.entries({
    'meta[name="description"]': meta.description,
    'meta[name="robots"]': meta.robots,
    'meta[property="og:type"]': meta.ogType,
    'meta[property="og:title"]': meta.title,
    'meta[property="og:description"]': meta.description,
    'meta[property="og:url"]': meta.canonical || '',
    'meta[property="og:image"]': meta.ogImage,
    'meta[property="og:image:alt"]': meta.ogImageAlt,
    'meta[name="twitter:title"]': meta.title,
    'meta[name="twitter:description"]': meta.description,
    'meta[name="twitter:image"]': meta.ogImage,
    'meta[name="twitter:image:alt"]': meta.ogImageAlt,
  })) document.querySelector(selector)?.setAttribute('content', value);
  const headLinks: Array<[string, string, string | null, string, string]> = [
    ['link[rel="canonical"]', 'canonical', meta.canonical, '', ''],
    ['link[type="text/markdown"]', 'alternate', meta.markdown, 'text/markdown', ''],
    ['link[rel="alternate"][hreflang="zh-CN"]', 'alternate', meta.hreflang, '', 'zh-CN'],
    ['link[rel="alternate"][hreflang="x-default"]', 'alternate', meta.hreflang, '', 'x-default'],
  ];
  for (const [selector, rel, href, type, hreflangAttr] of headLinks) {
    const existing = document.querySelector<HTMLLinkElement>(selector);
    if (!href) { existing?.remove(); continue; }
    const link = existing || document.createElement('link');
    link.rel = rel;
    link.href = href;
    if (type) link.type = type;
    if (hreflangAttr) link.hreflang = hreflangAttr;
    if (!existing) document.head.appendChild(link);
  }
  const structured = document.querySelector('script[data-page-schema]');
  if (structured) structured.textContent = JSON.stringify(meta.jsonLd);
}
