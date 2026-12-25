import type { AboutProject, AwardItem, AwardsData, BlogPostMeta, Diary, FriendItem, GitHubActivityData, NowData, Post, RecordItem, SearchItem, SiteConfig } from '../types';
import siteConfigJson from './config/site.config.json';
import projectsJson from './pages/projects.json';
import friendsJson from './pages/friends.json';
import blogPostsJson from './pages/blog-posts.json';
import githubActivityJson from './pages/github-activity.json';
import awardsJson from './pages/awards.json';
import nowJson from './pages/now.json';
import recordsJson from './records/records.json';
import publicIndex from './generated/public-index.json';

export interface ContentSnapshot {
  now: number;
  diary?: Diary;
}

let snapshot: ContentSnapshot = { now: Date.parse(publicIndex.generatedAt) };
let localStore: typeof import('../lib/admin-store').AdminStore | undefined;
const diaryCache = new Map<string, Diary>();

export function setContentSnapshot(value: ContentSnapshot) {
  snapshot = value;
  diaryCache.clear();
  if (value.diary) diaryCache.set(value.diary.slug, value.diary);
}

export function getSnapshotTime() { return snapshot.now; }

// 仅本地开发或后台入口注入编辑能力；公开页面使用构建数据。
export function setLocalContentStore(store: NonNullable<typeof localStore>) { localStore = store; }

export const siteConfig: SiteConfig = new Proxy(siteConfigJson as SiteConfig, {
  get(target, prop: keyof SiteConfig) {
    return localStore ? localStore.getSiteConfig()[prop] : target[prop];
  },
});

export function getAllPosts(includeDrafts = false): Post[] { return localStore?.getPosts(includeDrafts) ?? []; }
export function getFeaturedPosts(limit = 4): Post[] { return getAllPosts().slice(0, limit); }
export function getPostBySlug(slug: string): Post | null { return localStore?.getPostBySlug(slug) ?? null; }
export async function loadPostContent(slug: string): Promise<Post | null> { return localStore?.loadPostContent(slug) ?? null; }

export function getAllDiaries(): Diary[] {
  const diaries = localStore?.getDiaries() ?? publicIndex.diaries.map((meta) => ({ ...meta, content: '' }));
  return diaries.filter((diary) => !diary.draft);
}

export function getDiaryBySlug(slug: string): Diary | null {
  return diaryCache.get(slug) ?? getAllDiaries().find((diary) => diary.slug === slug) ?? null;
}

export async function loadDiaryContent(slug: string): Promise<Diary | null> {
  if (localStore) return localStore.loadDiaryContent(slug);
  const diary = getDiaryBySlug(slug);
  if (!diary || diary.content) return diary;
  const response = await fetch(`/content/diaries/${encodeURIComponent(slug)}.json`);
  if (!response.ok) throw new Error('手记暂时无法加载，请稍后重试。');
  const body = await response.json() as { content: string };
  const full: Diary = { ...diary, content: body.content };
  diaryCache.set(slug, full);
  return full;
}

export function getAllFriends(): FriendItem[] { return localStore?.getFriends() ?? friendsJson as FriendItem[]; }
export function getProjects(): AboutProject[] { return projectsJson as AboutProject[]; }
export function getGitHubActivity(): GitHubActivityData { return githubActivityJson as GitHubActivityData; }
export function getAwardsData(): AwardsData { return awardsJson as AwardsData; }
export function getAwards(): AwardItem[] { return getAwardsData().items; }
export function getNowData(): NowData { return nowJson as NowData; }
export function getAllRecords(): RecordItem[] { return localStore?.getRecords() ?? recordsJson as RecordItem[]; }
export function getBlogPosts(limit?: number): BlogPostMeta[] {
  const list = blogPostsJson as BlogPostMeta[];
  return typeof limit === 'number' ? list.slice(0, limit) : list;
}

export function getAllTags(): { name: string; count: number }[] {
  const tags = new Map<string, number>();
  for (const diary of getAllDiaries()) for (const tag of diary.tags) tags.set(tag, (tags.get(tag) ?? 0) + 1);
  return [...tags].map(([name, count]) => ({ name, count }));
}

export function getAllCategories(): { name: string; count: number }[] {
  return localStore?.getCategories() ?? [];
}

export function getSearchIndex(): SearchItem[] {
  const diaryItems: SearchItem[] = getAllDiaries()
    .filter((diary) => diary.indexable !== false)
    .map((diary) => ({
      id: `diary-${diary.slug}`,
      title: diary.title,
      summary: diary.summary,
      category: '手记',
      tags: diary.tags,
      slug: `/diaries/${diary.slug}`,
      type: 'diary',
      date: diary.date,
    }));

  const blogItems: SearchItem[] = getBlogPosts().map((post) => ({
    id: `blog-${post.slug}`,
    title: post.title,
    summary: post.summary,
    category: `博客 · ${post.category}`,
    tags: post.tags,
    slug: post.url,
    type: 'blog',
    date: post.date,
    external: true,
  }));

  const projectItems: SearchItem[] = getProjects().map((proj) => ({
    id: `project-${proj.name}`,
    title: proj.name,
    summary: proj.desc,
    category: '精选项目',
    tags: [proj.language || '开源', proj.role === 'author' ? '原创' : '贡献'],
    slug: proj.homepage || proj.url,
    type: 'project',
    date: proj.pushedAt || '',
    external: true,
  }));

  const recordItems: SearchItem[] = getAllRecords().slice(0, 30).map((record) => ({
    id: `record-${record.id}`,
    title: record.content.replace(/[#*`_\n]/g, ' ').trim().slice(0, 46),
    summary: record.content.replace(/[#*`_\n]/g, ' ').trim().slice(0, 100),
    category: '说说动态',
    tags: [record.mood, record.location].filter((item): item is string => Boolean(item)),
    slug: '/says',
    type: 'record',
    date: typeof record.createTime === 'number'
      ? new Date(record.createTime).toISOString().slice(0, 10)
      : String(record.createTime || '').slice(0, 10),
  }));

  return [...blogItems, ...diaryItems, ...projectItems, ...recordItems];
}
