import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import matter from 'gray-matter';

const SITE_CONFIG_PATH = path.resolve('src/content/config/site.config.json');
const DIARIES_DIR = path.resolve('src/content/diaries');
const PUBLIC_DIR = path.resolve('public');
const DIST_DIR = path.resolve('dist');

function getBaseUrl() {
  if (fs.existsSync(SITE_CONFIG_PATH)) {
    try {
      const config = JSON.parse(fs.readFileSync(SITE_CONFIG_PATH, 'utf-8'));
      if (config.url) {
        return config.url.replace(/\/+$/, '');
      }
    } catch {
      // ignore
    }
  }
  return 'https://xran.uk';
}

function formatDate(value, fallbackDate) {
  if (value) {
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value.trim())) {
      return value.trim().slice(0, 10);
    }
    try {
      const d = new Date(value);
      if (!isNaN(d.getTime())) {
        return d.toISOString().split('T')[0];
      }
    } catch {
      // ignore
    }
  }
  if (fallbackDate) {
    try {
      const d = new Date(fallbackDate);
      if (!isNaN(d.getTime())) {
        return d.toISOString().split('T')[0];
      }
    } catch {
      // ignore
    }
  }
  return null;
}

function getGitDate(relPath) {
  if (!fs.existsSync(relPath)) return null;
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%cs', '--', relPath], {
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(out)) return out;
  } catch {
    // 忽略 git 不可用情形，继续回退文件 mtime
  }
  return formatDate(fs.statSync(relPath).mtime);
}

function readJson(relPath) {
  if (!fs.existsSync(relPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(relPath, 'utf-8'));
  } catch {
    return null;
  }
}

function maxDate(...dates) {
  const valid = dates
    .map((d) => formatDate(d))
    .filter((d) => d && /^\d{4}-\d{2}-\d{2}$/.test(d));
  return valid.length > 0 ? valid.sort().at(-1) : null;
}

function getMaxItemDate(relPath, field) {
  const data = readJson(relPath);
  const items = Array.isArray(data) ? data : (Array.isArray(data?.items) ? data.items : []);
  return maxDate(...items.map((item) => (item && typeof item === 'object' ? item[field] : null)));
}

function getUpdatedAt(relPath) {
  const data = readJson(relPath);
  return formatDate(data?.updatedAt);
}

function generateSitemap() {
  const baseUrl = getBaseUrl();

  // 1. 提取所有公开手记
  const diaryEntries = [];
  if (fs.existsSync(DIARIES_DIR)) {
    const diaryFiles = fs.readdirSync(DIARIES_DIR).filter((f) => f.endsWith('.md'));
    for (const file of diaryFiles) {
      const filePath = path.join(DIARIES_DIR, file);
      const fileStat = fs.statSync(filePath);
      const fileContent = fs.readFileSync(filePath, 'utf-8');
      const { data } = matter(fileContent);
      if (data.draft === true || data.indexable === false) continue;

      const slug = data.slug || file.replace(/\.md$/, '');
      const lastmod = formatDate(data.date, fileStat.mtime);

      diaryEntries.push({
        loc: `${baseUrl}/diaries/${slug}`,
        lastmod,
      });
    }
  }

  // 2. 基于真实内容数据源与 git 记录推导固定路由 lastmod（不使用构建时刻）
  const latestDiaryDate = maxDate(...diaryEntries.map((d) => d.lastmod));
  const latestRecordDate = maxDate(
    getMaxItemDate('src/content/records/records.json', 'createTime'),
    getGitDate('src/content/records/records.json'),
  );
  const latestBlogDate = getMaxItemDate('src/content/pages/blog-posts.json', 'date');
  const siteConfigDate = getGitDate('src/content/config/site.config.json');

  const aboutLastmod = maxDate(
    getUpdatedAt('src/content/pages/awards.json'),
    getUpdatedAt('src/content/pages/github-activity.json'),
    getMaxItemDate('src/content/pages/projects.json', 'pushedAt'),
    siteConfigDate,
  );
  const archivesLastmod = maxDate(latestDiaryDate, latestBlogDate, latestRecordDate);
  const diariesLastmod = maxDate(latestDiaryDate, getGitDate('src/content/diaries'));
  const saysLastmod = latestRecordDate;
  const friendsLastmod = getGitDate('src/content/pages/friends.json');
  const wallpapersLastmod = maxDate(
    getUpdatedAt('src/content/pages/wallpapers.json'),
    getGitDate('src/content/pages/wallpapers.json'),
  );
  const nowLastmod = maxDate(
    getUpdatedAt('src/content/pages/now.json'),
    getGitDate('src/content/pages/now.json'),
  );
  const homeLastmod = maxDate(latestDiaryDate, latestRecordDate, siteConfigDate);
  const sitemapLastmod = maxDate(
    homeLastmod,
    aboutLastmod,
    archivesLastmod,
    diariesLastmod,
    saysLastmod,
    friendsLastmod,
    wallpapersLastmod,
    nowLastmod,
    latestDiaryDate,
  );

  const urls = [
    { loc: `${baseUrl}/`, lastmod: homeLastmod },
    { loc: `${baseUrl}/about`, lastmod: aboutLastmod },
    { loc: `${baseUrl}/archives`, lastmod: archivesLastmod },
    { loc: `${baseUrl}/diaries`, lastmod: diariesLastmod },
    { loc: `${baseUrl}/says`, lastmod: saysLastmod },
    { loc: `${baseUrl}/friends`, lastmod: friendsLastmod },
    { loc: `${baseUrl}/wallpapers`, lastmod: wallpapersLastmod },
    { loc: `${baseUrl}/now`, lastmod: nowLastmod },
    { loc: `${baseUrl}/sitemap`, lastmod: sitemapLastmod },
    ...diaryEntries,
  ];

  // 3. 构建 XML
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${u.loc}</loc>
${u.lastmod ? `    <lastmod>${u.lastmod}</lastmod>\n` : ''}  </url>`
  )
  .join('\n')}
</urlset>
`;

  // 写入 public 目录
  if (!fs.existsSync(PUBLIC_DIR)) {
    fs.mkdirSync(PUBLIC_DIR, { recursive: true });
  }
  const publicTarget = path.join(PUBLIC_DIR, 'sitemap.xml');
  fs.writeFileSync(publicTarget, xml, 'utf-8');
  console.log(`[sitemap] Generated ${urls.length} URLs to public/sitemap.xml`);

  // 如果 dist 目录存在，同步写入 dist 目录
  if (fs.existsSync(DIST_DIR)) {
    const distTarget = path.join(DIST_DIR, 'sitemap.xml');
    fs.writeFileSync(distTarget, xml, 'utf-8');
    console.log(`[sitemap] Synced sitemap.xml to dist/sitemap.xml`);
  }
}

generateSitemap();
