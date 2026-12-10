import fs from 'node:fs';
import path from 'node:path';

/**
 * 双站荣誉奖项单源核对与同步工具
 * 单源真值：xingranya-home/src/content/pages/awards.json
 * 派生目标：
 *   1. xingranya-home/src/content/config/site.config.json -> about.awards（向后兼容纯字符串数组）
 *   2. ../xingranya-blog/source/about/index.md -> <!-- shared:awards:start/end -->（方案 C 语义 HTML，含多分类与校级默认折叠）
 *
 * 用法：
 *   npm run sync:shared            # 等同 --check，仅校验与比对
 *   npm run sync:shared -- --check # 仅校验与比对
 *   npm run sync:shared -- --apply # 执行同步写入
 */
const applyMode = process.argv.includes('--apply');
const homeRoot = process.cwd();
const blogRoot = path.resolve(process.env.XINGRANYA_BLOG_ROOT || path.join(homeRoot, '../xingranya-blog'));

const awardsJsonPath = path.join(homeRoot, 'src/content/pages/awards.json');
const siteConfigPath = path.join(homeRoot, 'src/content/config/site.config.json');
const blogAboutPath = path.join(blogRoot, 'source/about/index.md');

const CATEGORY_ORDER = [
  '学科与科创竞赛',
  '知识产权与软件著作权',
  '专业技能认证',
];

const LEVEL_PRIORITY = {
  national: 0,
  provincial: 1,
  regional: 2,
  municipal: 3,
  other: 4,
  school: 5,
  university: 5,
};

const ICON_AWARD_SVG =
  '<svg class="about-award-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8.5" r="5.5"/><path d="M8.5 13.5 7 21l5-2.5L17 21l-1.5-7.5"/></svg>';

const ICON_AWARD_LG_SVG =
  '<svg class="about-award-plate-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8.5" r="5.5"/><path d="M8.5 13.5 7 21l5-2.5L17 21l-1.5-7.5"/></svg>';

const ICON_CHEVRON_SVG =
  '<svg class="about-awards-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isValidHttpsUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

function isPositiveInt(value) {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function isSchoolAward(item) {
  return item.level === 'school' || item.isSchoolLevel === true;
}

function compareAwards(a, b) {
  const pa = LEVEL_PRIORITY[a.level] ?? 4;
  const pb = LEVEL_PRIORITY[b.level] ?? 4;
  if (pa !== pb) return pa - pb;
  if (a.year !== b.year) return b.year - a.year;
  const da = a.date || String(a.year);
  const db = b.date || String(b.year);
  if (da !== db) return db.localeCompare(da);
  return 0;
}

function validateAwardsData(data) {
  const errors = [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return ['awards.json 根节点必须为 JSON 对象。'];
  }
  if (!Array.isArray(data.items) || data.items.length === 0) {
    return ['awards.json 的 items 必须为非空数组。'];
  }

  const seenIds = new Set();
  data.items.forEach((item, index) => {
    const prefix = `items[${index}]`;
    if (!item || typeof item !== 'object') {
      errors.push(`${prefix} 必须为对象。`);
      return;
    }
    if (typeof item.id !== 'string' || !item.id.trim()) {
      errors.push(`${prefix}.id 必须为非空字符串。`);
    } else if (seenIds.has(item.id)) {
      errors.push(`${prefix}.id 重复：${item.id}`);
    } else {
      seenIds.add(item.id);
    }

    if (typeof item.year !== 'number' || !Number.isInteger(item.year) || item.year < 1990 || item.year > 2100) {
      errors.push(`${prefix}.year 必须为合法年份整数。`);
    }
    if (typeof item.title !== 'string' || !item.title.trim()) {
      errors.push(`${prefix}.title 必须为非空字符串。`);
    }
    if (typeof item.level !== 'string' || !item.level.trim()) {
      errors.push(`${prefix}.level 必须为非空字符串。`);
    }
    if (typeof item.levelLabel !== 'string' || !item.levelLabel.trim()) {
      errors.push(`${prefix}.levelLabel 必须为非空字符串。`);
    }
    if (typeof item.featured !== 'boolean') {
      errors.push(`${prefix}.featured 必须为布尔值。`);
    }
    if (item.isSchoolLevel !== undefined && typeof item.isSchoolLevel !== 'boolean') {
      errors.push(`${prefix}.isSchoolLevel 必须为布尔值。`);
    }
    if (!Array.isArray(item.certificates)) {
      errors.push(`${prefix}.certificates 必须为数组。`);
      return;
    }

    item.certificates.forEach((cert, certIdx) => {
      const cPrefix = `${prefix}.certificates[${certIdx}]`;
      if (!cert || typeof cert !== 'object') {
        errors.push(`${cPrefix} 必须为对象。`);
        return;
      }
      if (typeof cert.label !== 'string' || !cert.label.trim()) {
        errors.push(`${cPrefix}.label 必须为非空字符串。`);
      }
      if (!isValidHttpsUrl(cert.thumb)) {
        errors.push(`${cPrefix}.thumb 必须为合法 HTTPS 链接：${cert.thumb}`);
      }
      if (!isValidHttpsUrl(cert.full)) {
        errors.push(`${cPrefix}.full 必须为合法 HTTPS 链接：${cert.full}`);
      }
      if (!isPositiveInt(cert.width) || !isPositiveInt(cert.height)) {
        errors.push(`${cPrefix}.width / height 必须为正整数（当前：${cert.width} x ${cert.height}）。`);
      }
      if (typeof cert.alt !== 'string' || !cert.alt.trim()) {
        errors.push(`${cPrefix}.alt 必须为非空字符串。`);
      }
    });
  });

  return errors;
}

function getLevelClass(level) {
  return level === 'national' ? 'is-national' : 'is-provincial';
}

function renderCertImg(cert, className) {
  return `<img src="${escapeHtml(cert.thumb)}" data-src="${escapeHtml(cert.full)}" alt="${escapeHtml(cert.alt)}" width="${cert.width}" height="${cert.height}" loading="lazy" decoding="async" data-viewer-group="awards-cert" class="${className}" />`;
}

function groupByCategories(otherItems) {
  const map = new Map();
  for (const item of otherItems) {
    const category = String(item.category || '其他荣誉').trim();
    if (!map.has(category)) map.set(category, []);
    map.get(category).push(item);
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
    const catItems = map.get(category) || [];
    const primaryItems = catItems.filter((item) => !isSchoolAward(item)).sort(compareAwards);
    const schoolItems = catItems.filter((item) => isSchoolAward(item)).sort(compareAwards);
    return { category, primaryItems, schoolItems };
  });
}

function renderCompactRowLines(award, lines) {
  const certs = award.certificates;
  const hasCerts = certs.length > 0;
  const dateText = escapeHtml(award.date || String(award.year));
  const levelClass = getLevelClass(award.level);

  lines.push('<div class="about-award-row">');
  lines.push('<div class="about-award-row-main">');
  lines.push(`<span class="about-award-date">${dateText}</span>`);
  lines.push(`<span class="about-award-badge ${levelClass}">${escapeHtml(award.levelLabel)}</span>`);
  lines.push(`<span class="about-award-row-title">${escapeHtml(award.title)}</span>`);
  lines.push('</div>');

  if (hasCerts) {
    const isMulti = certs.length > 1;
    lines.push('<div class="about-award-row-certs">');
    certs.forEach((cert, idx) => {
      lines.push(`<span class="about-award-thumb-wrap${isMulti && idx === 0 ? ' is-multi' : ''}">`);
      lines.push(renderCertImg(cert, 'about-award-thumb-img'));
      if (isMulti && idx === 0) {
        lines.push(`<span class="about-award-thumb-count">${certs.length}张</span>`);
      }
      lines.push('</span>');
    });
    lines.push('</div>');
  } else if (award.track) {
    lines.push(`<span class="about-award-row-track">${escapeHtml(award.track)}</span>`);
  }

  lines.push('</div>');
}

function renderBlogAwardsHtml(items) {
  const featuredItems = items.filter((item) => item.featured);
  const otherItems = items.filter((item) => !item.featured);
  const categoryGroups = groupByCategories(otherItems);

  const lines = [];
  lines.push('<!-- shared:awards:start -->');
  lines.push('<div class="about-awards-section">');

  if (featuredItems.length > 0) {
    const colClass =
      featuredItems.length === 1
        ? 'about-awards-showcase--1col'
        : featuredItems.length === 2
          ? 'about-awards-showcase--2col'
          : 'about-awards-showcase--3col';

    lines.push('<div class="about-awards-subhead">');
    lines.push('<span>代表性荣誉 · 国家级精选展台</span>');
    lines.push(`<span class="about-awards-count">${featuredItems.length} 项</span>`);
    lines.push('</div>');
    lines.push(`<div class="about-awards-showcase ${colClass}">`);

    for (const award of featuredItems) {
      const certs = award.certificates;
      const hasCerts = certs.length > 0;
      const dateText = escapeHtml(award.date || String(award.year));
      const levelClass = getLevelClass(award.level);

      lines.push('<article class="about-glass-card about-award-hero">');
      if (hasCerts) {
        const primary = certs[0];
        lines.push('<div class="about-award-stage">');
        lines.push('<div class="about-award-paper">');
        lines.push(renderCertImg(primary, 'about-award-img'));
        if (certs.length > 1) {
          lines.push(`<span class="about-award-multi-badge">${certs.length} 张</span>`);
        }
        lines.push('</div>');
        lines.push('</div>');
      } else {
        /* 无图文字凭证卡：与带图国赛卡共享 4:3 顶部舞台，保持视觉等高平衡 */
        lines.push('<div class="about-award-stage">');
        lines.push('<div class="about-award-plate">');
        lines.push(`<div class="about-award-plate-emblem">${ICON_AWARD_LG_SVG}</div>`);
        lines.push(`<div class="about-award-plate-rank">${escapeHtml(award.levelLabel)}</div>`);
        if (award.competition) {
          lines.push(`<div class="about-award-plate-comp">${escapeHtml(award.competition)}</div>`);
        }
        lines.push(`<div class="about-award-plate-meta">${dateText} · 国家级竞赛荣誉</div>`);
        lines.push('</div>');
        lines.push('</div>');
      }

      lines.push('<div class="about-award-hero-body">');
      lines.push('<div class="about-award-meta">');
      lines.push(`<span class="about-award-badge ${levelClass}">${escapeHtml(award.levelLabel)}</span>`);
      lines.push(`<span class="about-award-date">${dateText}</span>`);
      lines.push('</div>');
      lines.push(`<h4 class="about-award-title">${escapeHtml(award.title)}</h4>`);

      if (hasCerts) {
        if (certs.length > 1) {
          lines.push('<div class="about-award-extra-certs">');
          certs.slice(1).forEach((extraCert) => {
            lines.push('<div class="about-award-extra-item">');
            lines.push(renderCertImg(extraCert, 'about-award-extra-img'));
            lines.push(`<span class="about-award-extra-label">${escapeHtml(extraCert.label)}</span>`);
            lines.push('</div>');
          });
          lines.push('</div>');
        } else {
          lines.push(`<div class="about-award-hint">${ICON_AWARD_SVG}<span>点击证书查看大图</span></div>`);
        }
      } else if (award.track) {
        lines.push(`<p class="about-award-track">${escapeHtml(award.track)}</p>`);
      }

      lines.push('</div>');
      lines.push('</article>');
    }

    lines.push('</div>');
  }

  for (const group of categoryGroups) {
    const hasPrimary = group.primaryItems.length > 0;
    const hasSchool = group.schoolItems.length > 0;
    const countLabel = hasSchool
      ? `${group.primaryItems.length} 项 · 另含校级 ${group.schoolItems.length} 项`
      : `${group.primaryItems.length} 项`;

    lines.push('<div class="about-awards-group">');
    lines.push('<div class="about-awards-group-head">');
    lines.push(`<span class="about-awards-group-label">${escapeHtml(group.category)}</span>`);
    lines.push('<span class="about-awards-group-line" aria-hidden="true"></span>');
    lines.push(`<span class="about-awards-count">${countLabel}</span>`);
    lines.push('</div>');

    if (hasPrimary) {
      lines.push('<div class="about-glass-card about-awards-list">');
      for (const award of group.primaryItems) {
        renderCompactRowLines(award, lines);
      }
      lines.push('</div>');
    }

    if (hasSchool) {
      lines.push('<details class="about-awards-school-fold">');
      lines.push('<summary class="about-awards-school-summary">');
      lines.push(`<span class="about-awards-school-summary-label">展开查看校级竞赛荣誉（${group.schoolItems.length} 项）</span>`);
      lines.push(ICON_CHEVRON_SVG);
      lines.push('</summary>');
      lines.push('<div class="about-glass-card about-awards-list about-awards-school-list">');
      for (const award of group.schoolItems) {
        renderCompactRowLines(award, lines);
      }
      lines.push('</div>');
      lines.push('</details>');
    }

    lines.push('</div>');
  }

  lines.push('</div>');
  lines.push('<!-- shared:awards:end -->');
  return lines.join('\n');
}

// 1. 读取并校验单源真值 awards.json
if (!fs.existsSync(awardsJsonPath)) {
  console.error(`未找到单源奖项数据文件：${awardsJsonPath}`);
  process.exit(1);
}
if (!fs.existsSync(siteConfigPath)) {
  console.error(`未找到主页配置文件：${siteConfigPath}`);
  process.exit(1);
}
if (!fs.existsSync(blogAboutPath)) {
  console.error(`未找到博客关于页：${blogAboutPath}`);
  process.exit(1);
}

const awardsData = JSON.parse(fs.readFileSync(awardsJsonPath, 'utf8'));
const validationErrors = validateAwardsData(awardsData);
if (validationErrors.length > 0) {
  console.error('awards.json 数据校验失败：');
  validationErrors.forEach((err) => console.error(`  - ${err}`));
  process.exit(1);
}

const items = awardsData.items;
const totalCerts = items.reduce((acc, item) => acc + item.certificates.length, 0);
const derivedStringAwards = items.map((item) => item.title.trim());

// 2. 比对 site.config.json -> about.awards
const siteConfigRaw = fs.readFileSync(siteConfigPath, 'utf8');
const siteConfig = JSON.parse(siteConfigRaw);
const currentConfigAwards = Array.isArray(siteConfig.about?.awards) ? siteConfig.about.awards : [];
const siteConfigMatches =
  currentConfigAwards.length === derivedStringAwards.length &&
  currentConfigAwards.every((val, idx) => val === derivedStringAwards[idx]);

// 3. 比对博客 source/about/index.md 锚点区块
const blogAboutRaw = fs.readFileSync(blogAboutPath, 'utf8');
const pattern = /<!-- shared:awards:start -->[\s\S]*?<!-- shared:awards:end -->/;
if (!pattern.test(blogAboutRaw)) {
  console.error('博客关于页缺少 <!-- shared:awards:start --> / <!-- shared:awards:end --> 标记。');
  process.exit(1);
}

const expectedBlogBlock = renderBlogAwardsHtml(items);
const currentBlogBlock = blogAboutRaw.match(pattern)[0];
const blogMatches = currentBlogBlock === expectedBlogBlock;

if (siteConfigMatches && blogMatches) {
  console.log(`双站荣誉奖项已完全一致（共 ${items.length} 项，已配图证书 ${totalCerts} 张）。`);
  process.exit(0);
}

if (!applyMode) {
  console.log('检测到双站荣誉奖项存在差异：');
  if (!siteConfigMatches) {
    console.log('  - xingranya-home/src/content/config/site.config.json (about.awards) 与 awards.json 不一致');
  }
  if (!blogMatches) {
    console.log('  - xingranya-blog/source/about/index.md (shared:awards) 与 awards.json 派生 HTML 不一致');
  }
  console.log('运行 `npm run sync:shared -- --apply` 即可自动同步。');
  process.exit(1);
}

const changedTargets = [];

if (!siteConfigMatches) {
  siteConfig.about = siteConfig.about || {};
  siteConfig.about.awards = derivedStringAwards;
  const trailingNewline = siteConfigRaw.endsWith('\n') ? '\n' : '';
  fs.writeFileSync(siteConfigPath, JSON.stringify(siteConfig, null, 2) + trailingNewline, 'utf8');
  changedTargets.push('xingranya-home/src/content/config/site.config.json');
}

if (!blogMatches) {
  const updatedBlogAbout = blogAboutRaw.replace(pattern, () => expectedBlogBlock);
  fs.writeFileSync(blogAboutPath, updatedBlogAbout, 'utf8');
  changedTargets.push(blogAboutPath);
}

console.log(
  `已完成单源同步（共 ${items.length} 项，已配图证书 ${totalCerts} 张），已更新：\n${changedTargets.map((t) => `  - ${t}`).join('\n')}`,
);
