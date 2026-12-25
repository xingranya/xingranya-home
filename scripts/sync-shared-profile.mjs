import fs from 'node:fs';
import path from 'node:path';

/**
 * 双站单源核对与同步工具
 * 单源真值：
 *   1. xingranya-home/src/content/pages/awards.json -> site.config.json (about.awards) + blog source/about/index.md (shared:awards)
 *   2. xingranya-home/src/content/pages/friends.json -> blog source/_data/links.yml（保留独立分组并将推荐博客头像统一为 /images/avatar-0.webp）
 *   3. xingranya-home/src/content/pages/projects.json (featured: true) -> blog source/about/index.md (shared:projects)
 *
 * 用法：
 *   pnpm sync:shared            # 等同 --check，仅校验与比对
 *   pnpm sync:shared -- --check # 仅校验与比对
 *   pnpm sync:shared -- --apply # 执行同步写入
 */
const applyMode = process.argv.includes('--apply');
const homeRoot = process.cwd();
const blogRoot = path.resolve(process.env.XINGRANYA_BLOG_ROOT || path.join(homeRoot, '../xingranya-blog'));

const awardsJsonPath = path.join(homeRoot, 'src/content/pages/awards.json');
const friendsJsonPath = path.join(homeRoot, 'src/content/pages/friends.json');
const projectsJsonPath = path.join(homeRoot, 'src/content/pages/projects.json');
const siteConfigPath = path.join(homeRoot, 'src/content/config/site.config.json');
const blogAboutPath = path.join(blogRoot, 'source/about/index.md');
const blogLinksPath = path.join(blogRoot, 'source/_data/links.yml');
const optionalLocalKeywordsPath = path.join(homeRoot, 'tmp/cert-pipeline/pii-keywords.local.txt');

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

const STATIC_SECRET_PATTERNS = [
  { label: 'GitHub Token', regex: /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/ },
  { label: 'OpenAI/API Key', regex: /\bsk-[A-Za-z0-9_-]{20,}\b/ },
  { label: 'Google API Key', regex: /\bAIza[0-9A-Za-z_-]{30,}\b/ },
  { label: '私钥片段', regex: /BEGIN [A-Z ]*PRIVATE KEY/ },
  { label: '图床令牌赋值', regex: /TUCANG_TOKEN\s*=/ },
  { label: '身份证号疑似明文', regex: /\b[1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx]\b/ },
  { label: '敏感证件字段标签', regex: /(?:身份证号|准考证号|学号)\s*[:：]/ },
];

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

function isSafeAvatarOrHttps(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return false;
  const trimmed = raw.trim();
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  return isValidHttpsUrl(trimmed);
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
    const prefix = `awards.items[${index}]`;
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

function validateFriendsData(data) {
  const errors = [];
  if (!Array.isArray(data)) {
    return ['friends.json 根节点必须为数组。'];
  }
  const seenIds = new Set();
  const seenLinks = new Set();
  data.forEach((item, index) => {
    const prefix = `friends[${index}]`;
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
    if (typeof item.name !== 'string' || !item.name.trim()) {
      errors.push(`${prefix}.name 必须为非空字符串。`);
    }
    if (typeof item.desc !== 'string' || !item.desc.trim()) {
      errors.push(`${prefix}.desc 必须为非空字符串。`);
    }
    if (!isValidHttpsUrl(item.link)) {
      errors.push(`${prefix}.link 必须为合法 HTTPS 链接：${item.link}`);
    } else {
      const normalized = item.link.trim().replace(/\/+$/, '');
      if (seenLinks.has(normalized)) {
        errors.push(`${prefix}.link 重复：${item.link}`);
      } else {
        seenLinks.add(normalized);
      }
    }
    if (item.avatar !== undefined && item.avatar !== '' && !isSafeAvatarOrHttps(item.avatar)) {
      errors.push(`${prefix}.avatar 必须为合法 HTTPS 链接或站内路径：${item.avatar}`);
    }
  });
  return errors;
}

function validateProjectsData(data) {
  const errors = [];
  if (!Array.isArray(data)) {
    return ['projects.json 根节点必须为数组。'];
  }
  const seenNames = new Set();
  data.forEach((item, index) => {
    const prefix = `projects[${index}]`;
    if (!item || typeof item !== 'object') {
      errors.push(`${prefix} 必须为对象。`);
      return;
    }
    if (typeof item.name !== 'string' || !item.name.trim()) {
      errors.push(`${prefix}.name 必须为非空字符串。`);
    } else if (seenNames.has(item.name)) {
      errors.push(`${prefix}.name 重复：${item.name}`);
    } else {
      seenNames.add(item.name);
    }
    if (typeof item.desc !== 'string' || !item.desc.trim()) {
      errors.push(`${prefix}.desc 必须为非空字符串。`);
    }
    if (!isValidHttpsUrl(item.url)) {
      errors.push(`${prefix}.url 必须为合法 HTTPS 链接：${item.url}`);
    }
    if (typeof item.featured !== 'boolean') {
      errors.push(`${prefix}.featured 必须为布尔值。`);
    }
    if (item.homepage && !isValidHttpsUrl(item.homepage)) {
      // 保留警告级提示而非硬阻断历史 HTTP 上游主页，但会在渲染时回退到 HTTPS 仓库链接
      console.warn(`[sync-shared] 提示：${prefix}.homepage 非 HTTPS（${item.homepage}），同步卡片将自动改链至 HTTPS 仓库地址。`);
    }
  });
  return errors;
}

function runPrivacyChecks(targets) {
  const errors = [];
  for (const [label, content] of targets) {
    for (const pattern of STATIC_SECRET_PATTERNS) {
      if (pattern.regex.test(content)) {
        errors.push(`静态安全检查拦截：${label} 命中 ${pattern.label}。`);
      }
    }
  }

  // 若本地存在离线脱敏词表则额外执行全量核验；清理 tmp/ 后不强依赖该文件
  if (fs.existsSync(optionalLocalKeywordsPath)) {
    const keywords = fs
      .readFileSync(optionalLocalKeywordsPath, 'utf8')
      .split(/\r?\n/)
      .map((line) => line.trim());
    for (const [label, content] of targets) {
      const hitLines = [];
      keywords.forEach((kw, idx) => {
        if (kw && !kw.startsWith('#') && content.includes(kw)) {
          hitLines.push(idx + 1);
        }
      });
      if (hitLines.length > 0) {
        errors.push(`本地隐私词表拦截：${label} 命中行号 ${hitLines.join(',')}（已隐藏原文）。`);
      }
    }
  }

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

function getProjectHrefAndLabel(project) {
  const hasHttpsHome = project.homepage && isValidHttpsUrl(project.homepage);
  if (hasHttpsHome) {
    try {
      const host = new URL(project.homepage).hostname.replace(/^www\./, '');
      if (host !== 'blog.xran.uk') {
        return { href: project.homepage.trim(), label: `${host} ↗` };
      }
    } catch {
      // ignore
    }
  }
  return { href: project.url.trim(), label: 'GitHub ↗' };
}

function renderBlogProjectsHtml(projects) {
  const featured = projects.filter((project) => project.featured);
  const lines = [];
  lines.push('<!-- shared:projects:start -->');
  lines.push('<div class="about-enhanced-grid">');
  for (const project of featured) {
    const { href, label } = getProjectHrefAndLabel(project);
    const language = String(project.language || 'Code').trim();
    const stars = Number.isFinite(project.stars) ? project.stars : 0;
    const isContrib = project.role === 'contributor';
    const metaLeft = isContrib
      ? `${language} · 贡献`
      : stars > 0
        ? `${language} · ⭐ ${stars}`
        : `${language} · 原创`;

    lines.push(`<a class="about-glass-card about-project-card-link" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">`);
    lines.push('<div>');
    lines.push(`<h4>${escapeHtml(project.name)}</h4>`);
    lines.push(`<p>${escapeHtml(project.desc)}</p>`);
    lines.push('</div>');
    lines.push(`<div class="about-project-meta"><span>${escapeHtml(metaLeft)}</span><span>${escapeHtml(label)}</span></div>`);
    lines.push('</a>');
  }
  lines.push('</div>');
  lines.push('<!-- shared:projects:end -->');
  return lines.join('\n');
}

function parseYamlScalar(raw) {
  const value = raw.trim();
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) {
    return value.slice(1, -1).replace(/''/g, "'");
  }
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
    return value.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }
  return value;
}

function parseLinksYaml(raw) {
  const groups = [];
  let currentGroup = null;
  let currentItem = null;
  let inList = false;

  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;

    const groupMatch = line.match(/^- ([a-z_]+):\s*(.*)$/);
    if (groupMatch) {
      currentGroup = { [groupMatch[1]]: parseYamlScalar(groupMatch[2]), list: [] };
      groups.push(currentGroup);
      currentItem = null;
      inList = false;
      continue;
    }

    if (!currentGroup) continue;

    const groupFieldMatch = line.match(/^ {2}([a-z_]+):\s*(.*)$/);
    if (groupFieldMatch) {
      const [, key, val] = groupFieldMatch;
      if (key === 'list') {
        inList = true;
      } else {
        inList = false;
        currentGroup[key] = parseYamlScalar(val);
      }
      continue;
    }

    if (!inList) continue;

    const itemStartMatch = line.match(/^ {4}- ([a-z_]+):\s*(.*)$/);
    if (itemStartMatch) {
      currentItem = { [itemStartMatch[1]]: parseYamlScalar(itemStartMatch[2]) };
      currentGroup.list.push(currentItem);
      continue;
    }

    const itemFieldMatch = line.match(/^ {6}([a-z_]+):\s*(.*)$/);
    if (itemFieldMatch && currentItem) {
      currentItem[itemFieldMatch[1]] = parseYamlScalar(itemFieldMatch[2]);
    }
  }

  return groups;
}

function formatYamlString(value) {
  const str = String(value ?? '');
  if (str === '') return "''";
  if (
    /^\s|\s$/.test(str) ||
    /[:#[\]{}&*!|>'"%@`]/.test(str) ||
    /^(?:true|false|null|~|-|\?)$/i.test(str) ||
    /\n/.test(str)
  ) {
    // 对包含冒号路径（如 https://）且无特殊 YAML 分隔符的纯 URL 保持无引号风格
    if (/^https?:\/\/[^\s'"#]+$/.test(str)) {
      return str;
    }
    return `'${str.replace(/'/g, "''")}'`;
  }
  return str;
}

function serializeLinksYaml(groups) {
  const lines = [];
  for (const group of groups) {
    lines.push(`- links_category: ${formatYamlString(group.links_category)}`);
    lines.push(`  has_thumbnail: ${group.has_thumbnail ? 'true' : 'false'}`);
    lines.push('  list:');
    for (const item of group.list || []) {
      lines.push(`    - name: ${formatYamlString(item.name)}`);
      lines.push(`      link: ${formatYamlString(item.link)}`);
      lines.push(`      description: ${formatYamlString(item.description)}`);
      lines.push(`      avatar: ${formatYamlString(item.avatar)}`);
      lines.push(`      thumbnail: ${formatYamlString(item.thumbnail ?? '')}`);
    }
  }
  return `${lines.join('\n')}\n`;
}

function buildExpectedLinksYaml(currentRaw, friends) {
  const existingGroups = parseLinksYaml(currentRaw);
  const existingFriendThumbs = new Map();
  const independentGroups = [];

  for (const group of existingGroups) {
    if (group.links_category === '友情链接') {
      for (const entry of group.list || []) {
        if (entry.link && entry.thumbnail) {
          existingFriendThumbs.set(String(entry.link).trim().replace(/\/+$/, ''), String(entry.thumbnail));
        }
      }
      continue;
    }

    const list = (group.list || []).map((entry) => {
      let avatar = String(entry.avatar ?? '');
      if (group.links_category === '推荐博客' && /\/images\/avatar-0\.(?:png|jpe?g|webp)$/i.test(avatar)) {
        avatar = '/images/avatar-0.webp';
      }
      return {
        name: String(entry.name ?? ''),
        link: String(entry.link ?? ''),
        description: String(entry.description ?? ''),
        avatar,
        thumbnail: String(entry.thumbnail ?? ''),
      };
    });

    independentGroups.push({
      links_category: String(group.links_category ?? ''),
      has_thumbnail: Boolean(group.has_thumbnail),
      list,
    });
  }

  const sortedFriends = friends
    .map((friend, idx) => ({ friend, idx }))
    .sort((a, b) => {
      const oa = Number.isFinite(a.friend.order) ? a.friend.order : 9999;
      const ob = Number.isFinite(b.friend.order) ? b.friend.order : 9999;
      if (oa !== ob) return oa - ob;
      return a.idx - b.idx;
    })
    .map(({ friend }) => {
      const normalizedLink = String(friend.link).trim().replace(/\/+$/, '');
      const thumbnail = existingFriendThumbs.get(normalizedLink) || '';
      return {
        name: String(friend.name).trim(),
        link: String(friend.link).trim(),
        description: String(friend.desc).trim(),
        avatar: String(friend.avatar || '').trim(),
        thumbnail,
      };
    });

  const friendGroup = {
    links_category: '友情链接',
    has_thumbnail: sortedFriends.some((item) => Boolean(item.thumbnail)),
    list: sortedFriends,
  };

  return {
    yaml: serializeLinksYaml([...independentGroups, friendGroup]),
    independentCount: independentGroups.length,
    friendCount: sortedFriends.length,
  };
}

// 1. 校验必要文件
const requiredFiles = [
  ['单源奖项数据', awardsJsonPath],
  ['单源友链数据', friendsJsonPath],
  ['单源项目数据', projectsJsonPath],
  ['主页配置文件', siteConfigPath],
  ['博客关于页', blogAboutPath],
  ['博客友链数据', blogLinksPath],
];
for (const [label, filePath] of requiredFiles) {
  if (!fs.existsSync(filePath)) {
    console.error(`未找到${label}：${filePath}`);
    process.exit(1);
  }
}

const awardsData = JSON.parse(fs.readFileSync(awardsJsonPath, 'utf8'));
const friendsData = JSON.parse(fs.readFileSync(friendsJsonPath, 'utf8'));
const projectsData = JSON.parse(fs.readFileSync(projectsJsonPath, 'utf8'));

const validationErrors = [
  ...validateAwardsData(awardsData),
  ...validateFriendsData(friendsData),
  ...validateProjectsData(projectsData),
];
if (validationErrors.length > 0) {
  console.error('双站单源数据校验失败：');
  validationErrors.forEach((err) => console.error(`  - ${err}`));
  process.exit(1);
}

const items = awardsData.items;
const totalCerts = items.reduce((acc, item) => acc + item.certificates.length, 0);
const derivedStringAwards = items.map((item) => item.title.trim());
const featuredProjects = projectsData.filter((project) => project.featured);

// 2. 生成并比对 site.config.json -> about.awards
const siteConfigRaw = fs.readFileSync(siteConfigPath, 'utf8');
const siteConfig = JSON.parse(siteConfigRaw);
const currentConfigAwards = Array.isArray(siteConfig.about?.awards) ? siteConfig.about.awards : [];
const siteConfigMatches =
  currentConfigAwards.length === derivedStringAwards.length &&
  currentConfigAwards.every((val, idx) => val === derivedStringAwards[idx]);

// 3. 生成并比对博客 source/about/index.md 的 awards + projects 锚点
const blogAboutRaw = fs.readFileSync(blogAboutPath, 'utf8');
const awardsPattern = /<!-- shared:awards:start -->[\s\S]*?<!-- shared:awards:end -->/;
const projectsPattern = /<!-- shared:projects:start -->[\s\S]*?<!-- shared:projects:end -->/;

if (!awardsPattern.test(blogAboutRaw)) {
  console.error('博客关于页缺少 <!-- shared:awards:start --> / <!-- shared:awards:end --> 标记。');
  process.exit(1);
}
if (!projectsPattern.test(blogAboutRaw)) {
  console.error('博客关于页缺少 <!-- shared:projects:start --> / <!-- shared:projects:end --> 标记。');
  process.exit(1);
}

const expectedAwardsBlock = renderBlogAwardsHtml(items);
const expectedProjectsBlock = renderBlogProjectsHtml(projectsData);
const currentAwardsBlock = blogAboutRaw.match(awardsPattern)[0];
const currentProjectsBlock = blogAboutRaw.match(projectsPattern)[0];
const blogAwardsMatches = currentAwardsBlock === expectedAwardsBlock;
const blogProjectsMatches = currentProjectsBlock === expectedProjectsBlock;

// 4. 生成并比对博客 source/_data/links.yml
const blogLinksRaw = fs.readFileSync(blogLinksPath, 'utf8');
const { yaml: expectedLinksYaml, independentCount, friendCount } = buildExpectedLinksYaml(blogLinksRaw, friendsData);
const blogLinksMatches = blogLinksRaw === expectedLinksYaml;

// 5. 隐私与安全门禁（静态正则 + 本地可选敏感词表）
const privacyErrors = runPrivacyChecks([
  ['site.config.json(about.awards)', JSON.stringify(derivedStringAwards)],
  ['blog/about(shared:awards)', expectedAwardsBlock],
  ['blog/about(shared:projects)', expectedProjectsBlock],
  ['blog/_data/links.yml', expectedLinksYaml],
]);
if (privacyErrors.length > 0) {
  console.error('双站单源同步安全审计未通过：');
  privacyErrors.forEach((err) => console.error(`  - ${err}`));
  process.exit(1);
}

if (siteConfigMatches && blogAwardsMatches && blogProjectsMatches && blogLinksMatches) {
  console.log(
    `双站单源数据已完全一致（奖项 ${items.length} 项 / 证书 ${totalCerts} 张 · 精选项目 ${featuredProjects.length} 项 · 友链 ${friendCount} 项 + 保留分组 ${independentCount} 组）。`,
  );
  process.exit(0);
}

if (!applyMode) {
  console.log('检测到双站单源数据存在差异：');
  if (!siteConfigMatches) {
    console.log('  - xingranya-home/src/content/config/site.config.json (about.awards) 与 awards.json 不一致');
  }
  if (!blogAwardsMatches) {
    console.log('  - xingranya-blog/source/about/index.md (shared:awards) 与 awards.json 派生 HTML 不一致');
  }
  if (!blogProjectsMatches) {
    console.log('  - xingranya-blog/source/about/index.md (shared:projects) 与 projects.json 派生 HTML 不一致');
  }
  if (!blogLinksMatches) {
    console.log('  - xingranya-blog/source/_data/links.yml 与 friends.json / 头像规范不一致');
  }
  console.log('运行 `pnpm sync:shared -- --apply` 即可自动同步。');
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

if (!blogAwardsMatches || !blogProjectsMatches) {
  let updatedBlogAbout = blogAboutRaw;
  if (!blogAwardsMatches) {
    updatedBlogAbout = updatedBlogAbout.replace(awardsPattern, () => expectedAwardsBlock);
  }
  if (!blogProjectsMatches) {
    updatedBlogAbout = updatedBlogAbout.replace(projectsPattern, () => expectedProjectsBlock);
  }
  fs.writeFileSync(blogAboutPath, updatedBlogAbout, 'utf8');
  changedTargets.push(blogAboutPath);
}

if (!blogLinksMatches) {
  fs.writeFileSync(blogLinksPath, expectedLinksYaml, 'utf8');
  changedTargets.push(blogLinksPath);
}

console.log(
  `已完成双站单源同步（奖项 ${items.length} 项 / 证书 ${totalCerts} 张 · 精选项目 ${featuredProjects.length} 项 · 友链 ${friendCount} 项），已更新：\n${changedTargets.map((t) => `  - ${t}`).join('\n')}`,
);
