#!/usr/bin/env node
/**
 * 脱敏证书图床上传 + SHA-256 幂等缓存 + awards.json 自动写回脚本（Node 24）
 *
 * 用法：
 *   node scripts/cert-pipeline/upload_certs.mjs --dry-run
 *   node scripts/cert-pipeline/upload_certs.mjs --folder 4320
 *   node scripts/cert-pipeline/upload_certs.mjs --dry-run --base-dir tmp/cert-pipeline/_selftest
 */

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { imageSize } from 'image-size';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const defaultBaseDir = path.join(repoRoot, 'tmp/cert-pipeline');
const defaultCachePath = path.join(repoRoot, '.cache/cert-sync/uploads.json');
const defaultAwardsOutPath = path.join(repoRoot, 'src/content/pages/awards.json');
const animeCredentialsPath = path.join(repoRoot, '.cache/anime-sync/credentials.env');
const blogTucangYamlPath = path.resolve(repoRoot, '../xingranya-blog/.admin-tucang.yml');

const DEFAULT_FOLDER_ID = '4320';
const TUCANG_UPLOAD_URL = 'https://api.tucang.cc/api/v1/upload';
const TUCANG_URL_PATTERN = /^https:\/\/.*tucang\.cc\//i;
const VERIFY_BACKOFF_MS = [1000, 2000, 3000];

async function readJsonSafe(filePath, fallback = null) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    if (err && err.code === 'ENOENT') return fallback;
    throw err;
  }
}

async function writeJsonAtomic(filePath, data) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp`;
  await fs.writeFile(tmpPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  await fs.rename(tmpPath, filePath);
}

function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseEnvToken(content, keyName = 'TUCANG_TOKEN') {
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const match = trimmed.match(/^(?:export\s+)?([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$/);
    if (!match || match[1] !== keyName) continue;
    let val = match[2].trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    } else {
      val = val.replace(/\s+#.*$/, '').trim();
    }
    if (val) return val;
  }
  return '';
}

function parseYamlToken(content) {
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const match = trimmed.match(/^token\s*:\s*(.+)$/);
    if (!match) continue;
    let val = match[1].trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    } else {
      val = val.replace(/\s+#.*$/, '').trim();
    }
    if (val) return val;
  }
  return '';
}

/**
 * 凭据加载顺序（绝不打印 token）：
 * 1. process.env.TUCANG_TOKEN
 * 2. .cache/anime-sync/credentials.env
 * 3. ../xingranya-blog/.admin-tucang.yml
 */
export async function resolveTucangCredentials() {
  const fromEnv = String(process.env.TUCANG_TOKEN || '').trim();
  if (fromEnv) {
    return { token: fromEnv, source: 'env:TUCANG_TOKEN' };
  }

  try {
    const envRaw = await fs.readFile(animeCredentialsPath, 'utf8');
    const token = parseEnvToken(envRaw, 'TUCANG_TOKEN');
    if (token) {
      return { token, source: '.cache/anime-sync/credentials.env' };
    }
  } catch (err) {
    if (!err || err.code !== 'ENOENT') throw err;
  }

  try {
    const yamlRaw = await fs.readFile(blogTucangYamlPath, 'utf8');
    const token = parseYamlToken(yamlRaw);
    if (token) {
      return { token, source: '../xingranya-blog/.admin-tucang.yml' };
    }
  } catch (err) {
    if (!err || err.code !== 'ENOENT') throw err;
  }

  return { token: '', source: null };
}

/**
 * 校验图仓返回 URL，并对 HTTP 420 / 短暂不可读执行 1s / 2s / 3s 退避校验。
 */
export async function verifyRemoteImageWithBackoff(url) {
  if (!TUCANG_URL_PATTERN.test(url)) {
    throw new Error('图仓返回了非预期的图片地址格式。');
  }
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || !/(^|\.)tucang\.cc$/i.test(parsed.hostname)) {
    throw new Error('图仓返回的图片域名不符合安全校验。');
  }

  let lastErr = null;
  for (let attempt = 0; attempt <= VERIFY_BACKOFF_MS.length; attempt++) {
    try {
      const resp = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (resp.status === 420 || resp.status >= 500 || !resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const bytes = new Uint8Array(await resp.arrayBuffer());
      const dim = imageSize(bytes);
      if (!dim.width || !dim.height) {
        throw new Error('远端返回内容不是有效图片');
      }
      return { width: dim.width, height: dim.height, bytes: bytes.byteLength };
    } catch (err) {
      lastErr = err;
      if (attempt < VERIFY_BACKOFF_MS.length) {
        await sleep(VERIFY_BACKOFF_MS[attempt]);
      }
    }
  }
  throw new Error(
    `图床图片就绪校验失败（已完成 1s/2s/3s 退避重试）：${lastErr?.message || '未知错误'}`
  );
}

/**
 * 预留多图床适配器工厂（当前内置 tucang，后续切换 Cloudflare R2 时仅需补全 r2 适配器实现）。
 */
export function createUploader(providerName, options = {}) {
  if (providerName === 'tucang') {
    const folderId = String(options.folderId || DEFAULT_FOLDER_ID);
    return {
      name: 'tucang',
      folderId,
      async checkCredentials() {
        return resolveTucangCredentials();
      },
      async uploadFile({ buffer, filename, mimeType = 'image/webp' }, creds) {
        if (!creds?.token) {
          throw new Error(
            '缺少图仓凭据 TUCANG_TOKEN（已依次检查环境变量、.cache/anime-sync/credentials.env、../xingranya-blog/.admin-tucang.yml）。'
          );
        }
        let lastErr = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const form = new globalThis.FormData();
            form.set('token', creds.token);
            form.set('type', 'image');
            form.set('folderId', folderId);
            const blob = new globalThis.Blob([buffer], { type: mimeType });
            form.set('file', blob, filename);

            const resp = await fetch(TUCANG_UPLOAD_URL, {
              method: 'POST',
              body: form,
              signal: AbortSignal.timeout(90000),
            });
            const rawText = await resp.text();
            let payload;
            try {
              payload = JSON.parse(rawText);
            } catch {
              throw new Error(`图仓响应无法解析 JSON（HTTP ${resp.status}）`);
            }

            if (resp.status >= 500 && attempt < 2) {
              lastErr = new Error(`图仓服务端临时异常 HTTP ${resp.status}`);
              await sleep(1000 * (attempt + 1));
              continue;
            }
            if (!resp.ok || !payload?.success || !payload?.data?.url) {
              const code = payload?.code ?? resp.status;
              const msg = payload?.msg || payload?.error || '上传失败';
              throw new Error(`图仓上传失败（code=${code}）：${msg}`);
            }

            const remoteUrl = String(payload.data.url).trim();
            if (!TUCANG_URL_PATTERN.test(remoteUrl)) {
              throw new Error('图仓返回的 URL 未匹配 ^https://.*tucang\\.cc/ 校验规则。');
            }
            const verified = await verifyRemoteImageWithBackoff(remoteUrl);
            return {
              url: remoteUrl,
              width: verified.width,
              height: verified.height,
              md5: String(payload.data.md5 || ''),
            };
          } catch (err) {
            lastErr = err;
            const retryable = /timeout|abort|ECONNRESET|ETIMEDOUT|fetch failed|HTTP 5\d\d/i.test(
              String(err?.message || '')
            );
            if (!retryable || attempt >= 2) break;
            await sleep(1000 * (attempt + 1));
          }
        }
        throw lastErr || new Error('图仓上传失败。');
      },
    };
  }

  if (providerName === 'r2') {
    return {
      name: 'r2',
      folderId: String(options.folderId || 'certs'),
      async checkCredentials() {
        const hasEnv = Boolean(
          process.env.R2_ACCOUNT_ID &&
            process.env.R2_ACCESS_KEY_ID &&
            process.env.R2_SECRET_ACCESS_KEY &&
            process.env.R2_BUCKET &&
            process.env.R2_PUBLIC_BASE_URL
        );
        return { token: hasEnv ? 'configured' : '', source: hasEnv ? 'env:R2_*' : null };
      },
      async uploadFile() {
        throw new Error('R2 适配器接口已预留，如需启用请补充 S3 SigV4 PUT 实现。');
      },
    };
  }

  throw new Error(`不支持的上传适配器：${providerName}`);
}

function extractCatalogItems(catalog) {
  if (!catalog) return [];
  if (Array.isArray(catalog)) return catalog;
  if (Array.isArray(catalog.items)) return catalog.items;
  if (Array.isArray(catalog.awards)) return catalog.awards;
  return [];
}

function resolveCertKeysForAward(rawAward, allCertKeys, workNameToCertKey) {
  const result = [];
  const push = (certKey, label = '', alt = '') => {
    if (!certKey || !allCertKeys.has(certKey)) return;
    if (result.some((item) => item.certKey === certKey)) return;
    result.push({ certKey, label, alt });
  };

  const rawCerts = Array.isArray(rawAward.certificates)
    ? rawAward.certificates
    : Array.isArray(rawAward.certs)
      ? rawAward.certs
      : [];
  for (const c of rawCerts) {
    if (typeof c === 'string') {
      push(c, '', '');
    } else if (c && typeof c === 'object') {
      const key =
        c.certKey ||
        c.key ||
        (c.workFile ? workNameToCertKey.get(path.basename(c.workFile)) : '') ||
        (c.image ? workNameToCertKey.get(path.basename(c.image)) : '');
      push(key, String(c.label || ''), String(c.alt || ''));
    }
  }

  if (Array.isArray(rawAward.certKeys)) {
    for (const k of rawAward.certKeys) {
      if (typeof k === 'string') push(k, '');
    }
  }

  if (Array.isArray(rawAward.workFiles)) {
    for (const wf of rawAward.workFiles) {
      if (typeof wf === 'string') {
        const base = path.basename(wf);
        const byWork = workNameToCertKey.get(base);
        const stem = base.replace(/\.[^.]+$/, '');
        push(byWork || (allCertKeys.has(stem) ? stem : ''), '');
      } else if (wf && typeof wf === 'object') {
        const fname = wf.file || wf.workFile || wf.image || '';
        const byWork = fname ? workNameToCertKey.get(path.basename(fname)) : '';
        push(wf.certKey || byWork, String(wf.label || ''));
      }
    }
  }

  if (result.length === 0 && rawAward.id) {
    const id = String(rawAward.id);
    for (const key of [...allCertKeys].sort()) {
      if (key === id || key.startsWith(`${id}_`) || key.startsWith(`${id}-cert`)) {
        push(key, '');
      }
    }
  }
  return result;
}

function formatTodayLocal() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizeForLeakCheck(str) {
  return String(str || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s+/g, '');
}

async function checkAwardsJsonNoPii(baseDir, awardsJsonObj) {
  const kwPath = path.join(baseDir, 'pii-keywords.local.txt');
  let raw;
  try {
    raw = await fs.readFile(kwPath, 'utf8');
  } catch (err) {
    if (err && err.code === 'ENOENT') return;
    throw err;
  }
  const normDoc = normalizeForLeakCheck(JSON.stringify(awardsJsonObj));
  const hitLines = [];
  raw.split(/\r?\n/).forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const norm = normalizeForLeakCheck(trimmed);
    if (norm.length >= 2 && normDoc.includes(norm)) {
      hitLines.push(idx + 1);
    }
  });
  if (hitLines.length > 0) {
    throw new Error(
      `安全门禁拦截：待写入 awards.json 的公开文本命中 pii-keywords.local.txt 行号 ${hitLines.join(',')}，已中止写入！`
    );
  }
}

export async function main() {
  const { values } = parseArgs({
    options: {
      'dry-run': { type: 'boolean', default: false },
      folder: { type: 'string', default: DEFAULT_FOLDER_ID },
      uploader: { type: 'string', default: 'tucang' },
      'base-dir': { type: 'string' },
      out: { type: 'string' },
      cache: { type: 'string' },
      'exclude-school': { type: 'boolean', default: false },
      'exclude-cert': { type: 'string', multiple: true, default: [] },
      'skip-verify-check': { type: 'boolean', default: false },
    },
  });

  const excludedCertKeys = new Set();
  for (const raw of values['exclude-cert'] || []) {
    for (const part of String(raw).split(',')) {
      const k = part.trim();
      if (k) excludedCertKeys.add(k);
    }
  }

  const dryRun = Boolean(values['dry-run']);
  const folderId = String(values.folder || DEFAULT_FOLDER_ID).trim();
  const baseDir = values['base-dir']
    ? path.resolve(repoRoot, values['base-dir'])
    : defaultBaseDir;
  const outPath = values.out ? path.resolve(repoRoot, values.out) : defaultAwardsOutPath;
  const cachePath = values.cache ? path.resolve(repoRoot, values.cache) : defaultCachePath;

  const uploader = createUploader(values.uploader, { folderId });
  const creds = await uploader.checkCredentials();

  console.log(`[upload] 模式：${dryRun ? 'DRY-RUN（演练，不发网络请求、不改写文件）' : '正式上传'}`);
  console.log(`[upload] 适配器：${uploader.name} · 目标目录 folderId=${folderId}`);
  console.log(
    `[upload] 凭据状态：${creds.token ? `已就绪（来源：${creds.source}，token 已隐藏）` : '未检测到凭据'}`
  );
  if (!creds.token && !dryRun) {
    throw new Error(
      '正式上传前缺少图仓凭据 TUCANG_TOKEN，请配置环境变量、.cache/anime-sync/credentials.env 或 ../xingranya-blog/.admin-tucang.yml。'
    );
  }

  // 读取 manifest / verify-report / catalog / cache
  const distDir = path.join(baseDir, 'dist');
  const manifest = await readJsonSafe(path.join(distDir, 'manifest.json'), null);
  const verifyReport = await readJsonSafe(path.join(distDir, 'verify-report.json'), null);
  const catalog = await readJsonSafe(path.join(baseDir, 'catalog.json'), null);

  if (!manifest || !Object.keys(manifest.items || {}).length) {
    throw new Error(`未找到脱敏成品清单：${path.join(distDir, 'manifest.json')}`);
  }

  if (!values['skip-verify-check']) {
    if (!verifyReport) {
      throw new Error(
        `未找到二次 OCR 核验报告（${path.join(distDir, 'verify-report.json')}），请先运行 verify_redacted.swift。`
      );
    }
    if (!verifyReport.allPassed) {
      throw new Error(
        `二次 OCR 核验未通过（failedCount=${verifyReport.failedCount}），拒绝上传未通过核验的证书！`
      );
    }
    console.log(
      `[upload] 二次 OCR 门禁：PASS（${verifyReport.passedCount}/${verifyReport.total} 通过，警告 ${verifyReport.warningCount || 0}）`
    );
  }

  const cacheData = (await readJsonSafe(cachePath, null)) || {
    version: 1,
    updatedAt: null,
    entries: {},
  };
  if (!cacheData.entries || typeof cacheData.entries !== 'object') {
    cacheData.entries = {};
  }

  const manifestItems = manifest.items;
  const allCertKeys = new Set(Object.keys(manifestItems));
  const workNameToCertKey = new Map();
  for (const [k, mf] of Object.entries(manifestItems)) {
    if (mf?.sourceImage) {
      workNameToCertKey.set(path.basename(mf.sourceImage), k);
    }
  }

  const rawCatalogItems = extractCatalogItems(catalog);
  const includedAwards = rawCatalogItems.filter((item) => {
    if (!item || typeof item !== 'object') return false;
    if (item.excludeFromPublic === true || item.include === false) return false;
    if (values['exclude-school'] && (item.isSchoolLevel || item.level === 'school')) {
      return false;
    }
    return true;
  });

  // 汇总所有待传证书文件（full + thumb）
  const awardPlans = [];
  const filesToUpload = [];
  const seenFileKeys = new Set();

  const enqueueFile = async (certKey, variant, fileName) => {
    const absPath = path.join(distDir, fileName);
    const buf = await fs.readFile(absPath);
    const sha256 = sha256Buffer(buf);
    const cacheKey = `${uploader.name}:${folderId}:${sha256}`;
    const cached = cacheData.entries[cacheKey] || cacheData.entries[sha256] || null;
    if (!seenFileKeys.has(cacheKey)) {
      seenFileKeys.add(cacheKey);
      filesToUpload.push({
        certKey,
        variant,
        filename: fileName,
        absPath,
        buffer: buf,
        bytes: buf.byteLength,
        sha256,
        cacheKey,
        cached,
      });
    }
    return { sha256, cacheKey, filename: fileName };
  };

  if (includedAwards.length > 0) {
    for (const rawAward of includedAwards) {
      const certRefs = resolveCertKeysForAward(rawAward, allCertKeys, workNameToCertKey).filter(
        (ref) => !excludedCertKeys.has(ref.certKey)
      );
      const certPlans = [];
      for (let i = 0; i < certRefs.length; i++) {
        const ref = certRefs[i];
        const mf = manifestItems[ref.certKey];
        if (!mf) continue;
        const fullMeta = await enqueueFile(ref.certKey, 'full', mf.fullFile);
        const thumbMeta = await enqueueFile(ref.certKey, 'thumb', mf.thumbFile);
        certPlans.push({
          certKey: ref.certKey,
          label:
            ref.label ||
            (certRefs.length > 1
              ? `获奖证书 ${i + 1}`
              : rawAward.levelLabel
                ? `${rawAward.levelLabel}证书`
                : '获奖证书'),
          alt: ref.alt || `${rawAward.title || ref.certKey}证书（已脱敏）`,
          width: mf.width,
          height: mf.height,
          fullMeta,
          thumbMeta,
        });
      }
      awardPlans.push({ rawAward, certPlans });
    }
  } else {
    // 若无 catalog.json，则按 manifest 全部证书演练
    for (const key of [...allCertKeys].sort()) {
      if (excludedCertKeys.has(key)) continue;
      const mf = manifestItems[key];
      await enqueueFile(key, 'full', mf.fullFile);
      await enqueueFile(key, 'thumb', mf.thumbFile);
    }
  }

  const cachedCount = filesToUpload.filter((f) => Boolean(f.cached)).length;
  const pendingCount = filesToUpload.length - cachedCount;
  console.log(
    `[upload] 待处理文件总计：${filesToUpload.length} 个（缓存命中跳过 ${cachedCount}，需新上传 ${pendingCount}）`
  );

  for (const f of filesToUpload) {
    const tag = f.cached ? 'CACHE-HIT' : dryRun ? 'WOULD-UPLOAD' : 'PENDING';
    console.log(
      `  - [${tag}] ${f.filename} (${(f.bytes / 1024).toFixed(1)} KB, sha256=${f.sha256.slice(0, 12)})`
    );
  }

  if (dryRun) {
    console.log(
      `[upload] DRY-RUN 完成：将关联 ${awardPlans.length} 项奖项，目标写回路径 ${outPath}（本次未修改任何文件）。`
    );
    return;
  }

  // 正式逐张上传并实时持久化缓存（中断可断点续传）
  const uploadedByCacheKey = new Map();
  for (let i = 0; i < filesToUpload.length; i++) {
    const item = filesToUpload[i];
    if (item.cached && TUCANG_URL_PATTERN.test(item.cached.url || '')) {
      uploadedByCacheKey.set(item.cacheKey, item.cached);
      continue;
    }

    console.log(`[upload] (${i + 1}/${filesToUpload.length}) 正在上传 ${item.filename} ...`);
    const res = await uploader.uploadFile(
      {
        buffer: item.buffer,
        filename: item.filename,
        mimeType: 'image/webp',
      },
      creds
    );

    const record = {
      url: res.url,
      width: res.width,
      height: res.height,
      bytes: item.bytes,
      sha256: item.sha256,
      md5: res.md5 || '',
      folderId,
      uploader: uploader.name,
      file: item.filename,
      uploadedAt: new Date().toISOString(),
    };
    cacheData.entries[item.cacheKey] = record;
    cacheData.updatedAt = record.uploadedAt;
    await writeJsonAtomic(cachePath, cacheData);
    uploadedByCacheKey.set(item.cacheKey, record);
    console.log(`  -> 已上传并校验就绪：${res.url} (${res.width}x${res.height})`);
  }

  if (awardPlans.length === 0) {
    console.log('[upload] 未提供 catalog.json，所有图片已上传并记录缓存，跳过 awards.json 写回。');
    return;
  }

  // 组装严格符合契约的 awards.json 并执行隐私门禁检查后原子写回
  const existingAwards = await readJsonSafe(outPath, null);
  const existingById = new Map(
    (Array.isArray(existingAwards?.items) ? existingAwards.items : []).map((it) => [it.id, it])
  );

  const nextItems = awardPlans.map(({ rawAward, certPlans }) => {
    const prev = existingById.get(rawAward.id) || {};
    const certificates = certPlans.map((cp) => {
      const fullRec = uploadedByCacheKey.get(cp.fullMeta.cacheKey);
      const thumbRec = uploadedByCacheKey.get(cp.thumbMeta.cacheKey);
      if (!fullRec?.url || !thumbRec?.url) {
        throw new Error(`证书 ${cp.certKey} 缺少上传后的 URL 记录，已中止写回 awards.json。`);
      }
      return {
        label: cp.label,
        thumb: thumbRec.url,
        full: fullRec.url,
        width: fullRec.width || cp.width,
        height: fullRec.height || cp.height,
        alt: cp.alt,
      };
    });

    const isSchoolLevel = Boolean(
      rawAward.isSchoolLevel || rawAward.level === 'school' || prev.isSchoolLevel
    );
    const level = isSchoolLevel ? 'school' : String(rawAward.level || prev.level || 'other');
    const item = {
      id: String(rawAward.id),
      year: Number(rawAward.year || prev.year || 0),
      date: String(rawAward.date || prev.date || ''),
      title: String(rawAward.title || prev.title || rawAward.id),
      competition: String(rawAward.competition || prev.competition || ''),
      ...(rawAward.track || prev.track ? { track: String(rawAward.track || prev.track) } : {}),
      level,
      levelLabel: String(rawAward.levelLabel || prev.levelLabel || ''),
      featured: isSchoolLevel
        ? false
        : typeof rawAward.featured === 'boolean'
          ? rawAward.featured
          : typeof prev.featured === 'boolean'
            ? prev.featured
            : level === 'national',
      category: String(rawAward.category || prev.category || '学科与科创竞赛'),
      ...(isSchoolLevel ? { isSchoolLevel: true } : {}),
      certificates,
    };
    return item;
  });

  const awardsDoc = {
    updatedAt: formatTodayLocal(),
    items: nextItems,
  };

  await checkAwardsJsonNoPii(baseDir, awardsDoc);
  await writeJsonAtomic(outPath, awardsDoc);
  console.log(
    `[upload] 全部完成！已将 ${nextItems.length} 项奖项（共 ${nextItems.reduce((acc, it) => acc + it.certificates.length, 0)} 张脱敏证书外链）写回：${outPath}`
  );
}

const isEntry =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntry) {
  main().catch((err) => {
    console.error(`[ERROR] ${err.message || err}`);
    process.exit(1);
  });
}
