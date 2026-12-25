import fs from 'node:fs';
import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { createAdminApiMiddleware } from './scripts/admin-api';

const siteConfig = JSON.parse(
  fs.readFileSync('./src/content/config/site.config.json', 'utf8'),
) as {
  url: string;
  title: string;
  description: string;
  author: { socials?: Array<{ url?: string }> };
};

const siteUrl = siteConfig.url.replace(/\/+$/, '');
const siteTitle = siteConfig.title;
const homeTitle = `${siteTitle} — 全栈开发、AI 工程与数字花园`;
const homeDescription =
  '星苒鸭的个人主页与数字花园，聚焦 Java、Vue 3、React 与 Node.js 全栈开发及 AI 工程实践，记录手记、动态、番剧墙与友链；技术长文在 blog.xran.uk。';
const personImage = `${siteUrl}/avatar.webp`;
const socialImage = `${siteUrl}/og/home.png`;
const socialImageAlt = `${siteTitle} · 个人主页分享卡片`;
const personSameAs = Array.from(
  new Set(
    (siteConfig.author?.socials || [])
      .map((item) => item.url?.trim() || '')
      .filter((url) => url.startsWith('https://'))
      .map((url) => (url === 'https://blog.xran.uk' ? 'https://blog.xran.uk/' : url)),
  ),
);

export default defineConfig({
  server: { strictPort: true },
  plugins: [pluginReact()],
  html: {
    template: './index.html',
    title: homeTitle,
    meta: {
      description: homeDescription,
      viewport: 'width=device-width, initial-scale=1.0',
      robots: 'index,follow',
      'twitter:card': 'summary_large_image',
      'twitter:title': homeTitle,
      'twitter:description': homeDescription,
      'twitter:image': socialImage,
      'twitter:image:alt': socialImageAlt,
    },
    tags: [
      {
        tag: 'meta',
        attrs: {
          name: 'theme-color',
          content: '#FDF6F8',
          media: '(prefers-color-scheme: light)',
        },
      },
      {
        tag: 'meta',
        attrs: {
          name: 'theme-color',
          content: '#17131e',
          media: '(prefers-color-scheme: dark)',
        },
      },
      {
        tag: 'meta',
        attrs: {
          property: 'og:site_name',
          content: siteTitle,
        },
      },
      {
        tag: 'meta',
        attrs: {
          property: 'og:locale',
          content: 'zh_CN',
        },
      },
      {
        tag: 'meta',
        attrs: {
          property: 'og:title',
          content: homeTitle,
        },
      },
      {
        tag: 'meta',
        attrs: {
          property: 'og:description',
          content: homeDescription,
        },
      },
      {
        tag: 'meta',
        attrs: {
          property: 'og:type',
          content: 'website',
        },
      },
      {
        tag: 'meta',
        attrs: {
          property: 'og:url',
          content: `${siteUrl}/`,
        },
      },
      {
        tag: 'meta',
        attrs: {
          property: 'og:image',
          content: socialImage,
        },
      },
      {
        tag: 'meta',
        attrs: {
          property: 'og:image:alt',
          content: socialImageAlt,
        },
      },
      {
        tag: 'script',
        attrs: {
          type: 'application/ld+json',
        },
        children: JSON.stringify({
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'WebSite',
              '@id': `${siteUrl}/#website`,
              url: `${siteUrl}/`,
              name: siteTitle,
              description: homeDescription,
              inLanguage: 'zh-CN',
              publisher: { '@id': `${siteUrl}/#person` },
            },
            {
              '@type': 'Person',
              '@id': `${siteUrl}/#person`,
              name: siteTitle,
              alternateName: 'xingranya',
              url: `${siteUrl}/`,
              image: personImage,
              sameAs: personSameAs,
            },
          ],
        }),
      },
      {
        tag: 'link',
        attrs: {
          rel: 'apple-touch-icon',
          href: '/apple-touch-icon.png',
        },
      },
      {
        tag: 'link',
        attrs: {
          rel: 'icon',
          type: 'image/png',
          sizes: '32x32',
          href: '/favicon-32x32.png',
        },
      },
      {
        tag: 'link',
        attrs: {
          rel: 'icon',
          type: 'image/png',
          sizes: '16x16',
          href: '/favicon-16x16.png',
        },
      },
      {
        tag: 'link',
        attrs: {
          rel: 'manifest',
          href: '/site.webmanifest',
        },
      },
      {
        tag: 'link',
        attrs: {
          rel: 'stylesheet',
          href: '/fonts/chinese/serif-fonts.css',
          media: 'print',
          onload: "this.media='all'",
        },
      },
      {
        tag: 'noscript',
        children: '<link rel="stylesheet" href="/fonts/chinese/serif-fonts.css">',
      },
      {
        tag: 'link',
        attrs: {
          rel: 'alternate',
          type: 'application/rss+xml',
          title: '星苒鸭 - RSS 订阅源',
          href: '/feed.xml',
        },
      },
      {
        tag: 'link',
        attrs: {
          rel: 'alternate',
          type: 'application/atom+xml',
          title: '星苒博客',
          href: 'https://blog.xran.uk/atom.xml',
        },
      },
    ],
  },
  resolve: {
    alias: {
      '@': './src',
    },
  },
  tools: {
    rspack: {
      module: {
        rules: [
          {
            test: /\.md$/,
            type: 'asset/source',
          },
        ],
      },
    },
  },
  output: {
    // 主页只有一份约 18 KiB gzip 的关键样式，直接内联可省去首屏阻塞请求。
    inlineStyles: true,
    distPath: {
      root: 'dist',
    },
  },
  dev: {
    setupMiddlewares: (middlewares) => {
      middlewares.unshift(createAdminApiMiddleware());
    },
  },
});
