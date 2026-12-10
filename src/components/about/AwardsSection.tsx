import React, { useMemo, useState, useEffect, useRef } from 'react';
import { Award, ChevronDown, Images } from 'lucide-react';
import type { AwardCertificate, AwardItem } from '../../types';
import { MediaLightbox, type MediaLightboxImage } from '../says/MediaLightbox';

interface AwardsSectionProps {
  title?: string;
  items: AwardItem[];
}

interface CertImagePreviewProps {
  cert: AwardCertificate;
  className?: string;
  imgClassName?: string;
}

const CATEGORY_ORDER = [
  '学科与科创竞赛',
  '知识产权与软件著作权',
  '专业技能认证',
];

const LEVEL_PRIORITY: Record<string, number> = {
  national: 0,
  provincial: 1,
  regional: 2,
  municipal: 3,
  other: 4,
  school: 5,
  university: 5,
};

function isSchoolAward(item: AwardItem): boolean {
  return item.level === 'school' || item.isSchoolLevel === true;
}

function compareAwards(a: AwardItem, b: AwardItem): number {
  const pa = LEVEL_PRIORITY[a.level] ?? 4;
  const pb = LEVEL_PRIORITY[b.level] ?? 4;
  if (pa !== pb) return pa - pb;
  if (a.year !== b.year) return b.year - a.year;
  const da = a.date || String(a.year);
  const db = b.date || String(b.year);
  if (da !== db) return db.localeCompare(da);
  return 0;
}

const CertImagePreview: React.FC<CertImagePreviewProps> = ({
  cert,
  className = '',
  imgClassName = '',
}) => {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading');

  useEffect(() => {
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setStatus('loaded');
    } else {
      setStatus('loading');
    }
  }, [cert.thumb]);

  if (status === 'error') {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-1 bg-sakura-50/40 dark:bg-white/[0.03] text-slate-400 dark:text-slate-500 ${className}`}
      >
        <Award className="w-5 h-5 opacity-70" aria-hidden="true" />
        <span className="text-[11px] font-sans">证书预览暂不可用</span>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-sakura-50/35 dark:bg-white/[0.03] ${className}`}>
      {status === 'loading' && (
        <div
          aria-hidden="true"
          className="absolute inset-0 animate-pulse bg-gradient-to-r from-sakura-50/60 via-sakura-100/50 to-sakura-50/60 dark:from-white/[0.03] dark:via-white/[0.07] dark:to-white/[0.03]"
        />
      )}
      <img
        ref={imgRef}
        src={cert.thumb}
        alt={cert.alt}
        width={cert.width}
        height={cert.height}
        loading="lazy"
        decoding="async"
        onLoad={() => setStatus('loaded')}
        onError={() => setStatus('error')}
        className={`block w-full h-full object-cover object-center transition-[opacity,filter,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          status === 'loaded' ? 'opacity-100 blur-0' : 'opacity-0 blur-[4px]'
        } ${imgClassName}`}
      />
    </div>
  );
};

function getLevelBadgeClass(level: string): string {
  if (level === 'national') {
    return 'text-sakura-700 dark:text-[var(--sakura-accent)] bg-sakura-50/90 dark:bg-[var(--sakura-wash)] border-sakura-300/75 dark:border-sakura-400/35';
  }
  return 'text-slate-600 dark:text-slate-300 bg-slate-900/[0.04] dark:bg-white/[0.06] border-slate-900/10 dark:border-white/[0.11]';
}

interface CategoryGroup {
  category: string;
  primaryItems: AwardItem[];
  schoolItems: AwardItem[];
}

export const AwardsSection: React.FC<AwardsSectionProps> = ({
  title = '荣誉与奖项',
  items,
}) => {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [selectedCertByAward, setSelectedCertByAward] = useState<Record<string, number>>({});
  const [expandedSchoolCats, setExpandedSchoolCats] = useState<Record<string, boolean>>({});

  const featuredItems = useMemo(() => items.filter((item) => item.featured), [items]);
  const otherItems = useMemo(() => items.filter((item) => !item.featured), [items]);

  // 按固定三大类顺序组织（学科与科创竞赛 → 知识产权与软件著作权 → 专业技能认证 → 其余）
  const categoryGroups = useMemo<CategoryGroup[]>(() => {
    const map = new Map<string, AwardItem[]>();
    for (const item of otherItems) {
      const cat = (item.category || '其他荣誉').trim();
      const bucket = map.get(cat) ?? [];
      bucket.push(item);
      map.set(cat, bucket);
    }

    const keys = [...map.keys()].sort((a, b) => {
      const ia = CATEGORY_ORDER.indexOf(a);
      const ib = CATEGORY_ORDER.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return 0;
    });

    return keys.map((category) => {
      const catItems = map.get(category) ?? [];
      const primaryItems = catItems
        .filter((item) => !isSchoolAward(item))
        .sort(compareAwards);
      const schoolItems = catItems
        .filter((item) => isSchoolAward(item))
        .sort(compareAwards);
      return { category, primaryItems, schoolItems };
    });
  }, [otherItems]);

  // 汇总当前可见的已配图证书（未展开校级时不混入校级证书，展开后即时加入无缝切换）
  const { lightboxImages, certIndexMap, totalCertCount } = useMemo(() => {
    const images: MediaLightboxImage[] = [];
    const indexMap = new Map<string, number>();

    const visibleAwards: AwardItem[] = [...featuredItems];
    for (const group of categoryGroups) {
      visibleAwards.push(...group.primaryItems);
      if (expandedSchoolCats[group.category]) {
        visibleAwards.push(...group.schoolItems);
      }
    }

    for (const award of visibleAwards) {
      award.certificates.forEach((cert, certIdx) => {
        const key = `${award.id}:${certIdx}`;
        indexMap.set(key, images.length);
        const subtitleParts = [
          award.levelLabel,
          award.date || String(award.year),
          cert.label,
        ].filter(Boolean);
        images.push({
          url: cert.full,
          thumbnail: cert.thumb,
          alt: cert.alt,
          caption: award.title,
          subtitle: subtitleParts.join(' · '),
          badge: '隐私已脱敏',
        });
      });
    }

    const total = items.reduce((acc, item) => acc + item.certificates.length, 0);
    return { lightboxImages: images, certIndexMap: indexMap, totalCertCount: total };
  }, [featuredItems, categoryGroups, expandedSchoolCats, items]);

  const openCert = (awardId: string, certIdx = 0) => {
    const globalIdx = certIndexMap.get(`${awardId}:${certIdx}`);
    if (typeof globalIdx === 'number') {
      setLightboxIndex(globalIdx);
    }
  };

  const toggleSchoolCategory = (category: string) => {
    setExpandedSchoolCats((prev) => ({
      ...prev,
      [category]: !prev[category],
    }));
  };

  if (items.length === 0) return null;

  const featuredGridClass =
    featuredItems.length === 1
      ? 'grid-cols-1 max-w-md'
      : featuredItems.length === 2
        ? 'grid-cols-1 md:grid-cols-2'
        : 'grid-cols-1 md:grid-cols-3';

  const renderCompactRow = (award: AwardItem) => {
    const certs = award.certificates;
    const hasCerts = certs.length > 0;
    const isMulti = certs.length > 1;
    const firstCert = certs[0];

    return (
      <div
        key={award.id}
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-3 hover:bg-sakura-50/40 dark:hover:bg-white/[0.03] transition-colors duration-200"
      >
        <div className="min-w-0 flex-1 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
            {award.date || award.year}
          </span>
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-[4px] text-[11.5px] font-medium border shrink-0 ${getLevelBadgeClass(award.level)}`}
          >
            {award.levelLabel}
          </span>
          <span className="text-[13.5px] sm:text-sm font-sans text-slate-800 dark:text-slate-100 leading-relaxed">
            {award.title}
          </span>
        </div>

        {hasCerts && firstCert ? (
          <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-center">
            <button
              type="button"
              onClick={() => openCert(award.id, 0)}
              aria-label={`预览 ${award.title} 证书`}
              className="group/thumb relative block w-12 h-[34px] p-0 rounded-[3px] border border-[var(--border-paper)] hover:border-sakura-400 dark:hover:border-sakura-300 transition-[border-color,transform] duration-150 hover:scale-[1.04] cursor-zoom-in"
            >
              {isMulti && (
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-[3px] border border-amber-900/25 dark:border-white/15 bg-amber-50/80 dark:bg-slate-800/80 translate-x-[3px] -translate-y-[3px] rotate-[2deg] transition-transform duration-150 group-hover/thumb:translate-x-[4px] group-hover/thumb:-translate-y-[4px]"
                />
              )}
              <CertImagePreview
                cert={firstCert}
                className="relative z-10 w-full h-full rounded-[2px]"
              />
              {isMulti && (
                <span className="absolute right-0.5 bottom-0.5 z-20 px-1 rounded-[2px] text-[9px] font-mono font-semibold leading-tight text-white bg-slate-950/80">
                  {certs.length}张
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => openCert(award.id, 0)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-[11.5px] font-medium text-sakura-700 dark:text-[var(--sakura-accent)] bg-sakura-50 dark:bg-[var(--sakura-wash)] border border-sakura-300/80 dark:border-sakura-400/35 hover:bg-sakura-100/75 dark:hover:bg-sakura-400/20 transition-colors whitespace-nowrap"
            >
              {isMulti ? (
                <Images className="w-3 h-3 shrink-0" aria-hidden="true" />
              ) : (
                <Award className="w-3 h-3 shrink-0" aria-hidden="true" />
              )}
              <span>{isMulti ? `查看 ${certs.length} 张` : '查看证书'}</span>
            </button>
          </div>
        ) : (
          award.track && (
            <span className="text-[11.5px] font-sans text-slate-400 dark:text-slate-500 shrink-0 self-start sm:self-center">
              {award.track}
            </span>
          )
        )}
      </div>
    );
  };

  return (
    <section className="space-y-6">
      {/* 章节标题 */}
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-paper)] pb-2.5">
        <h2 className="font-serif text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-[-0.015em]">
          {title}
        </h2>
        <span className="text-xs font-sans tabular-nums text-slate-500 dark:text-slate-400">
          共 {items.length} 项{totalCertCount > 0 ? ` · ${totalCertCount} 张证书可预览` : ''}
        </span>
      </div>

      {/* 一、代表性荣誉 · 国家级精选展台 */}
      {featuredItems.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[13px] font-sans font-semibold text-slate-700 dark:text-slate-300">
              代表性荣誉 · 国家级精选展台
            </h3>
            <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500">
              {featuredItems.length} 项
            </span>
          </div>

          <div className={`grid ${featuredGridClass} gap-3.5`}>
            {featuredItems.map((award) => {
              const certs = award.certificates;
              const hasCerts = certs.length > 0;
              const activeIdx = Math.min(selectedCertByAward[award.id] ?? 0, Math.max(0, certs.length - 1));
              const activeCert = certs[activeIdx];

              return (
                <article
                  key={award.id}
                  className="paper-card group flex flex-col overflow-hidden hover:-translate-y-[1.5px] hover:border-sakura-300/85 dark:hover:border-sakura-400/45"
                >
                  {hasCerts && activeCert ? (
                    <button
                      type="button"
                      onClick={() => openCert(award.id, activeIdx)}
                      aria-label={`查看 ${award.title} ${activeCert.label}`}
                      className="relative block w-full p-3 border-b border-[var(--border-paper)] bg-gradient-to-b from-sakura-50/75 to-sakura-50/20 dark:from-sakura-400/[0.08] dark:to-white/[0.02] text-left cursor-zoom-in"
                    >
                      <div className="relative w-full aspect-[4/3] rounded-[4px] overflow-hidden border border-amber-900/15 dark:border-white/10 shadow-[0_8px_20px_-10px_rgba(15,23,42,0.28)]">
                        <CertImagePreview
                          cert={activeCert}
                          className="w-full h-full"
                          imgClassName="group-hover:scale-[1.02]"
                        />
                        {certs.length > 1 && (
                          <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-[3px] text-[10.5px] font-mono font-semibold text-white bg-slate-950/75 backdrop-blur-sm">
                            {certs.length} 张
                          </span>
                        )}
                      </div>
                    </button>
                  ) : (
                    /* 无图文字凭证卡：与带图国赛卡共享 4:3 顶部舞台，保持视觉等高平衡 */
                    <div className="w-full p-3 border-b border-[var(--border-paper)] bg-gradient-to-b from-sakura-50/75 to-sakura-50/20 dark:from-sakura-400/[0.08] dark:to-white/[0.02]">
                      <div className="relative w-full aspect-[4/3] rounded-[4px] border border-[var(--border-paper)] bg-[#fdf9fa] dark:bg-[#271e30] px-4 py-3.5 flex flex-col items-center justify-center text-center gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
                        <div className="w-8 h-8 rounded-[4px] bg-sakura-50 dark:bg-[var(--sakura-wash)] border border-sakura-300/70 dark:border-sakura-400/35 flex items-center justify-center text-sakura-700 dark:text-[var(--sakura-accent)]">
                          <Award className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <p className="font-serif text-[15px] font-bold tracking-wide text-slate-900 dark:text-slate-100">
                          {award.levelLabel}
                        </p>
                        {award.competition && (
                          <p className="text-[11.5px] font-sans text-slate-600 dark:text-slate-300 line-clamp-2 leading-snug max-w-[24ch]">
                            {award.competition}
                          </p>
                        )}
                        <span className="mt-0.5 text-[10.5px] font-mono tabular-nums tracking-wider text-slate-400 dark:text-slate-500">
                          {award.date || award.year} · 国家级竞赛荣誉
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="flex-1 flex flex-col gap-2 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-[4px] text-[11.5px] font-medium border ${getLevelBadgeClass(award.level)}`}
                      >
                        {award.levelLabel}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {award.date || award.year}
                      </span>
                    </div>

                    <h4 className="font-sans text-[13.5px] font-semibold text-slate-900 dark:text-slate-100 leading-relaxed">
                      {award.title}
                    </h4>

                    {hasCerts ? (
                      <div className="mt-auto pt-2 flex flex-wrap items-center gap-1.5">
                        {certs.length > 1 ? (
                          certs.map((cert, idx) => {
                            const isSelected = idx === activeIdx;
                            return (
                              <button
                                key={`${award.id}-btn-${idx}`}
                                type="button"
                                onClick={() => {
                                  if (isSelected) {
                                    openCert(award.id, idx);
                                  } else {
                                    setSelectedCertByAward((prev) => ({
                                      ...prev,
                                      [award.id]: idx,
                                    }));
                                  }
                                }}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-[11.5px] font-medium border transition-colors ${
                                  isSelected
                                    ? 'text-sakura-700 dark:text-[var(--sakura-accent)] bg-sakura-50 dark:bg-[var(--sakura-wash)] border-sakura-300/80 dark:border-sakura-400/40 hover:bg-sakura-100/75 dark:hover:bg-sakura-400/20'
                                    : 'text-slate-600 dark:text-slate-300 bg-transparent border-[var(--border-paper)] hover:border-sakura-300/75 dark:hover:border-sakura-400/40'
                                }`}
                              >
                                <Award className="w-3 h-3 shrink-0" aria-hidden="true" />
                                <span>{cert.label}</span>
                              </button>
                            );
                          })
                        ) : (
                          <button
                            type="button"
                            onClick={() => openCert(award.id, 0)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-[11.5px] font-medium text-sakura-700 dark:text-[var(--sakura-accent)] bg-sakura-50 dark:bg-[var(--sakura-wash)] border border-sakura-300/80 dark:border-sakura-400/35 hover:bg-sakura-100/75 dark:hover:bg-sakura-400/20 transition-colors"
                          >
                            <Award className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>查看高清证书</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      award.track && (
                        <p className="mt-auto pt-2 text-xs font-sans text-slate-500 dark:text-slate-400 leading-relaxed">
                          {award.track}
                        </p>
                      )
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* 二、完整获奖清单（按固定三大类分节，学科竞赛默认优先省级并折叠校级） */}
      {categoryGroups.length > 0 && (
        <div className="space-y-5">
          {categoryGroups.map((group, groupIdx) => {
            const isSchoolExpanded = Boolean(expandedSchoolCats[group.category]);
            const schoolPanelId = `awards-school-panel-${groupIdx}`;
            const hasPrimary = group.primaryItems.length > 0;
            const hasSchool = group.schoolItems.length > 0;

            return (
              <div key={group.category} className="space-y-2.5">
                <div className="flex items-center gap-2.5">
                  <h3 className="text-[13px] font-sans font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                    {group.category}
                  </h3>
                  <span className="flex-1 h-px bg-[var(--border-paper)]" aria-hidden="true" />
                  <span className="text-[11.5px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                    {group.primaryItems.length} 项{hasSchool ? ` · 另含校级 ${group.schoolItems.length} 项` : ''}
                  </span>
                </div>

                {hasPrimary && (
                  <div className="paper-card overflow-hidden divide-y divide-slate-200/55 dark:divide-white/[0.06]">
                    {group.primaryItems.map((award) => renderCompactRow(award))}
                  </div>
                )}

                {hasSchool && (
                  <div className="space-y-2">
                    <button
                      type="button"
                      aria-expanded={isSchoolExpanded}
                      aria-controls={schoolPanelId}
                      onClick={() => toggleSchoolCategory(group.category)}
                      className="w-full flex items-center justify-between gap-2 px-4 py-2.5 rounded border border-[var(--border-paper)] bg-[var(--card-paper)] hover:bg-sakura-50/45 dark:hover:bg-white/[0.04] hover:border-sakura-300/80 dark:hover:border-sakura-400/40 text-xs font-sans font-medium text-slate-600 dark:text-slate-300 transition-colors duration-200"
                    >
                      <span>
                        {isSchoolExpanded
                          ? `收起校级竞赛荣誉（${group.schoolItems.length} 项）`
                          : `展开查看校级竞赛荣誉（${group.schoolItems.length} 项）`}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-slate-400 dark:text-slate-500 transition-transform duration-200 ${
                          isSchoolExpanded ? 'rotate-180 text-sakura-600 dark:text-[var(--sakura-accent)]' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>

                    {isSchoolExpanded && (
                      <div
                        id={schoolPanelId}
                        className="paper-card overflow-hidden divide-y divide-slate-200/55 dark:divide-white/[0.06]"
                      >
                        {group.schoolItems.map((award) => renderCompactRow(award))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {lightboxIndex !== null && lightboxImages.length > 0 && (
        <MediaLightbox
          images={lightboxImages}
          index={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onChange={setLightboxIndex}
        />
      )}
    </section>
  );
};
