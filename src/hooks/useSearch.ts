import { useMemo, useState } from 'react';
import Fuse from 'fuse.js';
import { getSearchIndex } from '../content';
import wallpapersJson from '../content/pages/wallpapers.json';
import type { SearchItem } from '../types';

export type SearchScope = 'all' | 'blog' | 'diary' | 'project' | 'anime' | 'record';

export function useSearch() {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<SearchScope>('all');

  // 番剧索引仅在按需加载的 SearchModal 中合并，不增加首页首屏主包体积
  const allItems = useMemo(() => {
    const base = getSearchIndex();
    const animeItems: SearchItem[] = (wallpapersJson.items || []).map((anime) => ({
      id: `anime-${anime.id}`,
      title: anime.title,
      summary: (anime.description || anime.subtitle || '').replace(/\s+/g, ' ').slice(0, 90),
      category: '番剧墙',
      tags: (anime.tags || []).slice(0, 4),
      slug: `/wallpapers?q=${encodeURIComponent(anime.title)}`,
      type: 'anime',
      date: anime.publishDate || (anime.year ? String(anime.year) : ''),
    }));
    return [...base, ...animeItems];
  }, []);

  const scopedItems = useMemo(() => {
    if (scope === 'all') return allItems;
    return allItems.filter((item) => item.type === scope);
  }, [allItems, scope]);

  const counts = useMemo(() => {
    const map: Record<SearchScope, number> = {
      all: allItems.length,
      blog: 0,
      diary: 0,
      project: 0,
      anime: 0,
      record: 0,
    };
    for (const item of allItems) {
      if (item.type in map) map[item.type as SearchScope] += 1;
    }
    return map;
  }, [allItems]);

  const fuse = useMemo(() => {
    return new Fuse(scopedItems, {
      keys: [
        { name: 'title', weight: 0.5 },
        { name: 'tags', weight: 0.25 },
        { name: 'category', weight: 0.15 },
        { name: 'summary', weight: 0.1 },
      ],
      threshold: 0.34,
      includeMatches: true,
      minMatchCharLength: 1,
    });
  }, [scopedItems]);

  const results: SearchItem[] = useMemo(() => {
    if (!query.trim()) {
      if (scope === 'all') {
        const latestBlogs = allItems.filter((item) => item.type === 'blog').slice(0, 4);
        const diaries = allItems.filter((item) => item.type === 'diary').slice(0, 2);
        const projects = allItems.filter((item) => item.type === 'project').slice(0, 3);
        const anime = allItems.filter((item) => item.type === 'anime').slice(0, 2);
        return [...latestBlogs, ...diaries, ...projects, ...anime];
      }
      return scopedItems.slice(0, 12);
    }
    return fuse
      .search(query.trim())
      .map((res) => res.item)
      .slice(0, 24);
  }, [query, scope, allItems, scopedItems, fuse]);

  return {
    query,
    setQuery,
    scope,
    setScope,
    counts,
    results,
  };
}
