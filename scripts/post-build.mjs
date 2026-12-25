import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import matter from 'gray-matter';

const require = createRequire(import.meta.url);
const { renderPage, getPageMeta } = require('../.ssg/ssg.cjs');
const site = JSON.parse(fs.readFileSync('src/content/config/site.config.json', 'utf8'));
const index = JSON.parse(fs.readFileSync('src/content/generated/public-index.json', 'utf8'));
const rawTemplate = fs.readFileSync('dist/index.html', 'utf8');
const now = Date.parse(index.generatedAt);
const hasNowPage = fs.existsSync('src/pages/Now.tsx');
const routes = ['/', '/about', '/archives', '/diaries', '/says', '/friends', '/wallpapers', ...(hasNowPage ? ['/now'] : []), '/sitemap'];
const escape = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const serialize = (value) => JSON.stringify(value).replace(/</g, '\\u003c');
const write = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
const diaryBodies = new Map();

function deferClientScripts(html) {
  const sources = [];
  const documentWithoutScripts = html.replace(/<script defer src="([^"]+)"><\/script>/g, (_tag, source) => {
    sources.push(source);
    return '';
  });
  if (sources.length === 0) return html;

  // 在保持首屏渲染速度的同时缩短水合等待，并缓冲水合前的首击（如搜索、主题切换），避免移动端首次点击无响应
  const loader = `<script>(function(){var sources=${JSON.stringify(sources)};var started=false;var hydrated=false;var pendingEl=null;function load(){if(started)return;started=true;var remain=sources.length;function finish(){remain-=1;if(remain<=0){hydrated=true;if(pendingEl&&pendingEl.isConnected){var el=pendingEl;pendingEl=null;window.requestAnimationFrame(function(){el.click();});}}}sources.forEach(function(source){var script=document.createElement('script');script.src=source;script.async=false;script.onload=finish;script.onerror=finish;document.head.appendChild(script);});}function schedule(){window.setTimeout(load,450);}if(document.readyState==='complete'){schedule();}else{window.addEventListener('load',schedule,{once:true});}window.addEventListener('pointermove',load,{once:true,passive:true});window.addEventListener('pointerdown',load,{once:true,passive:true});window.addEventListener('touchstart',load,{once:true,passive:true});window.addEventListener('keydown',load,{once:true});document.addEventListener('click',function(e){if(hydrated)return;var btn=e.target&&e.target.closest&&e.target.closest('button');if(!btn)return;pendingEl=btn;load();},true);})();</script>`;
  return documentWithoutScripts.replace('</body>', `${loader}</body>`);
}

const template = deferClientScripts(rawTemplate);

for (const diary of index.diaries) {
  const { content } = matter(fs.readFileSync(`src/content/diaries/${diary.slug}.md`, 'utf8'));
  const full = { ...diary, content };
  diaryBodies.set(`/diaries/${diary.slug}`, full);
  routes.push(`/diaries/${diary.slug}`);
  write(`dist/content/diaries/${diary.slug}.json`, JSON.stringify({ content }));
  if (diary.indexable !== false) {
    const canonical = `${site.url}/diaries/${diary.slug}`;
    const body = content.replace(/^\s*#\s+[^\n]+\n/, '').trim();
    write(`dist/diaries/${diary.slug}/index.md`, `# ${diary.title}\n\n> ${diary.summary}\n\n作者：${site.author.name}  \n日期：${diary.date}  \n原文：[${diary.title}](${canonical})\n\n${body}\n`);
  }
}

for (const route of [...routes, '/404.html']) {
  const snapshot = { now, ...(diaryBodies.has(route) ? { diary: diaryBodies.get(route) } : {}) };
  const body = await renderPage(route, snapshot);
  const meta = getPageMeta(route);
  // 番剧墙首屏就有筛选与图片懒加载，需要立即启用交互。
  let html = (route === '/wallpapers' ? rawTemplate : template)
    .replace(/<title>[^<]*<\/title>/, `<title>${escape(meta.title)}</title>`)
    .replace(/<script[^>]*type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/g, '')
    .replace(/<link[^>]*rel="canonical"[^>]*>/g, '')
    .replace(/<link[^>]*rel="alternate"[^>]*hreflang="[^"]*"[^>]*>/g, '')
    .replace('<div id="root"></div>', () => `<div id="root">${body}</div><script id="page-snapshot" type="application/json">${serialize(snapshot)}</script>`);
  const metaFields = {
    description: meta.description,
    robots: meta.robots,
    'og:type': meta.ogType || 'website',
    'og:title': meta.title,
    'og:description': meta.description,
    'og:url': meta.canonical || '',
    'twitter:title': meta.title,
    'twitter:description': meta.description,
    ...(meta.ogImage ? { 'og:image': meta.ogImage, 'twitter:image': meta.ogImage } : {}),
    ...(meta.ogImageAlt ? { 'og:image:alt': meta.ogImageAlt, 'twitter:image:alt': meta.ogImageAlt } : {}),
  };
  for (const [name, value] of Object.entries(metaFields)) {
    const attr = name.startsWith('og:') ? 'property' : 'name';
    const pattern = new RegExp(`<meta\\s+${attr}="${name}"[^>]*>`, 'g');
    html = html.replace(pattern, () => `<meta ${attr}="${name}" content="${escape(value)}">`);
  }
  const hreflangTags = meta.hreflang
    ? `<link rel="alternate" hreflang="zh-CN" href="${escape(meta.hreflang)}"><link rel="alternate" hreflang="x-default" href="${escape(meta.hreflang)}">`
    : '';
  const extra = `${meta.canonical ? `<link rel="canonical" href="${escape(meta.canonical)}">` : ''}${hreflangTags}${meta.markdown ? `<link rel="alternate" type="text/markdown" href="${escape(meta.markdown)}">` : ''}<script data-page-schema type="application/ld+json">${serialize(meta.jsonLd)}</script>`;
  html = html.replace('</head>', `${extra}</head>`);
  write(route === '/404.html' ? 'dist/404.html' : `dist${route === '/' ? '' : route}/index.html`, html);
}

const confirmed = index.diaries.filter((diary) => diary.indexable !== false);
let blogHighlights = [];
if (fs.existsSync('src/content/pages/blog-posts.json')) {
  try {
    const blogPosts = JSON.parse(fs.readFileSync('src/content/pages/blog-posts.json', 'utf8'));
    if (Array.isArray(blogPosts)) {
      blogHighlights = blogPosts.slice(0, 6);
    }
  } catch {
    // 博客快照异常时不阻断主站目录生成
  }
}
const llms = [
  '# 星苒鸭个人主页',
  '',
  `> ${site.description}`,
  '',
  '这里介绍星苒鸭（xingranya）、公开项目、日常动态、番剧墙、近况与手记。技术长文发布在独立博客。公开内容允许搜索、引用与模型训练访问，请保留作者与原文出处。',
  '',
  '## 主要入口',
  '',
  `- [首页](${site.url}/)：身份介绍与博客入口`,
  `- [关于](${site.url}/about)：个人介绍、奖项和精选项目`,
  `- [归档](${site.url}/archives)：按时间回看手记与双站动态`,
  `- [手记](${site.url}/diaries)：随笔与思考记录`,
  `- [动态](${site.url}/says)：日常近况`,
  `- [友链](${site.url}/friends)：朋友的站点`,
  `- [番剧墙](${site.url}/wallpapers)：追过的番剧封面、简介与年份筛选`,
  `- [近况](${site.url}/now)：此刻专注与常用工具`,
  '- [技术博客](https://blog.xran.uk/)：技术教程与实践文章',
  '',
  '## 近期博客精选',
  '',
  blogHighlights.length > 0
    ? blogHighlights.map((post) => `- [${post.title}](${post.url})（${post.date}）：${post.summary}`).join('\n')
    : '详见 https://blog.xran.uk/。',
  '',
  '## 公开手记',
  '',
  confirmed.map((diary) => `- [${diary.title}](${site.url}/diaries/${diary.slug}/index.md)：${diary.summary}`).join('\n') || '暂无已确认的公开手记。',
  '',
  '## 索引与订阅',
  '',
  `- [网站地图](${site.url}/sitemap.xml)`,
  `- [RSS 订阅](${site.url}/feed.xml)`,
  '- [博客 Atom 订阅](https://blog.xran.uk/atom.xml)',
  '- [博客智能体目录](https://blog.xran.uk/llms.txt)',
  '- [博客全文语料索引](https://blog.xran.uk/llms-full.txt)',
  '',
].join('\n');
write('dist/llms.txt', llms);
const indexnowUrls = routes
  .filter((route) => getPageMeta(route).robots === 'index,follow')
  .map((route) => `${site.url}${route}`);
write('.ssg/indexnow-urls.json', `${JSON.stringify({ urls: indexnowUrls }, null, 2)}\n`);
console.log(`[ssg] 已输出 ${routes.length} 个页面、真实 404、${confirmed.length} 篇 Markdown 和智能体目录。`);
