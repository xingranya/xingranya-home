export interface PostFrontmatter {
  title: string;
  date: string;
  summary: string;
  tags: string[];
  category: string;
  draft?: boolean;
  coverImage?: string;
  cover?: string;
  images?: string[];
  author?: string;
  categories?: string[];
  recommend?: number;
}

export interface TOCItem {
  id: string;
  text: string;
  level: number;
}

export interface Post {
  slug: string;
  title: string;
  date: string;
  summary: string;
  tags: string[];
  category: string;
  readingTime: string;
  wordCount: number;
  content: string;
  toc: TOCItem[];
  draft?: boolean;
  coverImage?: string;
  recommend?: number;
}

export interface FriendItem {
  id: number | string;
  name: string;
  desc?: string;
  avatar?: string;
  link: string;
  order?: number;
  tags?: string[];
  framework?: string;
  deploy?: string;
}

export interface SocialLink {
  name: string;
  icon: 'github' | 'bilibili' | 'coolapk' | 'email' | 'weibo' | 'juejin' | 'zhihu' | 'telegram' | 'discord' | 'weixin' | 'qq' | 'custom' | string;
  url: string;
  qr?: string;
}

export interface NavLinkItem {
  id: string;
  label: string;
  href: string;
  icon: string;
  enabled?: boolean;
  isExternal?: boolean;
}

export interface FooterNavColumn {
  title: string;
  links: Array<{ label: string; href: string; isExternal?: boolean }>;
}

export interface TechStackItem {
  name: string;
  icon?: string;
  desc?: string;
}

export interface TechStackCategory {
  category: string;
  items: TechStackItem[];
}

export interface AboutProject {
  name: string;
  desc: string;
  url: string;
  homepage?: string;
  language?: string;
  stars?: number;
  role: 'author' | 'contributor';
  featured?: boolean;
  pushedAt?: string;
}

export type AwardLevel =
  | 'national'
  | 'provincial'
  | 'regional'
  | 'municipal'
  | 'school'
  | 'university'
  | 'other';

export interface AwardCertificate {
  label: string;
  thumb: string;
  full: string;
  width: number;
  height: number;
  alt: string;
}

export interface AwardItem {
  id: string;
  year: number;
  date?: string;
  title: string;
  competition?: string;
  track?: string;
  level: AwardLevel | string;
  levelLabel: string;
  featured: boolean;
  isSchoolLevel?: boolean;
  category?: string;
  certificates: AwardCertificate[];
}

export interface AwardsData {
  updatedAt: string;
  items: AwardItem[];
}

export interface GitHubPullRequestItem {
  repo: string;
  number: number;
  title: string;
  status: 'merged' | 'open';
  date: string;
  url: string;
}

export interface GitHubActivityData {
  username: string;
  updatedAt: string;
  summary: {
    totalContributions: number;
    commits: number;
    pullRequests: number;
    issues: number;
  };
  recentPullRequests: GitHubPullRequestItem[];
}

export interface NowFocusItem {
  title: string;
  detail: string;
}

export interface NowToolItem {
  name: string;
  desc?: string;
  url?: string;
}

export interface NowToolGroup {
  category: string;
  items: NowToolItem[];
}

export interface NowMcpItem {
  name: string;
  desc: string;
}

export interface NowSkillGroup {
  category: string;
  items: string[];
}

export interface NowAiWorkflow {
  summary?: string;
  clients?: string[];
  mcps?: NowMcpItem[];
  skillGroups?: NowSkillGroup[];
  principles?: string[];
}

export interface NowData {
  updatedAt: string;
  intro?: string;
  device?: string[];
  focus: NowFocusItem[];
  aiWorkflow?: NowAiWorkflow;
  tools: NowToolGroup[];
}

export interface SiteConfig {
  title: string;
  subtitle: string;
  description: string;
  url: string;
  favicon?: string;
  keywords?: string[];
  author: {
    name: string;
    avatar: string;
    description: string;
    email: string;
    github: string;
    location?: string;
    statusBadge?: string;
    socials: SocialLink[];
  };
  home?: {
    hero?: {
      greeting?: string;
      highlightRole?: string;
      skillsPills?: string;
      quote?: string;
      showMetrics?: boolean;
      showSocials?: boolean;
      onlineStatus?: 'online' | 'busy' | 'away' | 'offline';
    };
  };
  about?: {
    identityTitle?: string;
    quote?: string;
    bio?: string;
    techStackTitle?: string;
    techStackDesc?: string;
    techCategories?: TechStackCategory[];
    awardsTitle?: string;
    awards?: string[];
    projectsTitle?: string;
    projects?: AboutProject[];
    designTitle?: string;
    designPhilosophy?: string;
  };
  announcement?: {
    enabled?: boolean;
    badge?: string;
    content: string;
    linkText?: string;
    linkUrl?: string;
  };
  diariesPage?: {
    title?: string;
    subtitle?: string;
  };
  saysPage?: {
    title?: string;
    subtitle?: string;
    pageSize?: number;
  };
  archivesPage?: {
    title?: string;
    subtitle?: string;
  };
  friendsPage?: {
    title?: string;
    subtitle?: string;
    guideTitle?: string;
    guideText?: string;
    template?: {
      name?: string;
      desc?: string;
      url?: string;
      avatar?: string;
    };
  };
  header?: {
    navLinks?: NavLinkItem[];
    enableMegaMenu?: boolean;
    enableSearch?: boolean;
  };
  footer: {
    copyright: string;
    sinceYear: number;
    sinceDate?: string;
    customText: string;
    icp?: string;
    icpUrl?: string;
    motto?: string;
    navColumns?: FooterNavColumn[];
    showThemeToggle?: boolean;
    showRss?: boolean;
    showSitemap?: boolean;
  };
}

export interface Diary {
  draft?: boolean;
  indexable?: boolean;
  slug: string;
  title: string;
  date: string;
  time?: string;
  weather?: string;
  mood?: string;
  location?: string;
  tags: string[];
  summary: string;
  content: string;
  readingTime: string;
  wordCount: number;
}

export interface RecordItem {
  id: number | string;
  content: string;
  likes?: number;
  mood?: string;
  location?: string;
  createTime: number | string;
  author?: string;
  contentType?: 'plain' | 'markdown';
  media?: RecordContentBlock[];
  comments?: RecordComment[];
  pinned?: boolean;
}

export interface RecordComment {
  id: string;
  content: string;
  author: string;
  createdAt: number;
  local?: boolean;
}

export type RecordContentBlock =
  | { type: 'image'; url: string; thumbnail?: string; alt?: string; width?: number; height?: number }
  | { type: 'video'; url: string; thumbnail?: string }
  | { type: 'link'; url: string; title?: string; description?: string; image?: string }
  | { type: 'music'; title: string; artist?: string; cover?: string; url: string }
  | { type: 'douban-book' | 'douban-movie'; title: string; cover?: string; description?: string; url?: string };

export interface BlogPostMeta {
  slug: string;
  title: string;
  date: string;
  summary: string;
  category: string;
  tags: string[];
  url: string;
}

export interface SearchItem {
  id: string;
  title: string;
  summary: string;
  category: string;
  tags: string[];
  slug: string;
  type: 'blog' | 'diary' | 'project' | 'anime' | 'record' | 'post';
  date: string;
  external?: boolean;
}

export type ThemeMode = 'light' | 'dark' | 'system';
