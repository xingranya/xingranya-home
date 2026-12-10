#!/usr/bin/env node
/**
 * 证书脱敏审核页 + 单文件安全预览页生成器（Node 24，零外部依赖）
 *
 * 读取：
 *   - <baseDir>/catalog.json
 *   - <baseDir>/masks/*.mask.json
 *   - <baseDir>/dist/manifest.json
 *   - <baseDir>/dist/verify-report.json
 *
 * 产出：
 *   1) <baseDir>/review/index.html            本地离线拉帘对比 + 200%放大镜 + 红框微调 + SHA-256 签字导出
 *   2) <baseDir>/review/redacted-preview.html 纯脱敏成品单文件自包含 base64 预览页（绝不含原图与敏感词）
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { spawnSync } from 'node:child_process';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const defaultBaseDir = path.join(repoRoot, 'tmp/cert-pipeline');

function ensureTmpGitignored() {
  const res = spawnSync('git', ['check-ignore', '-q', 'tmp/'], {
    cwd: repoRoot,
    stdio: 'ignore',
  });
  if (res.status !== 0) {
    throw new Error('安全校验失败：`tmp/` 未在 .gitignore 中被忽略，已停止生成审核页。');
  }
}

async function readJsonSafe(filePath, fallback = null) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    if (err && err.code === 'ENOENT') return fallback;
    throw err;
  }
}

function safeJsonForScript(data) {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeTextForLeakCheck(str) {
  return String(str || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s+/g, '');
}

async function loadPiiKeywords(baseDir) {
  const kwPath = path.join(baseDir, 'pii-keywords.local.txt');
  try {
    const raw = await fs.readFile(kwPath, 'utf8');
    return raw
      .split(/\r?\n/)
      .map((line, idx) => ({ lineNumber: idx + 1, text: line.trim() }))
      .filter((entry) => entry.text && !entry.text.startsWith('#'))
      .map((entry) => ({
        lineNumber: entry.lineNumber,
        norm: normalizeTextForLeakCheck(entry.text),
      }))
      .filter((entry) => entry.norm.length >= 2);
  } catch (err) {
    if (err && err.code === 'ENOENT') return [];
    throw err;
  }
}

async function loadMasks(baseDir) {
  const masksDir = path.join(baseDir, 'masks');
  const map = new Map();
  let entries = [];
  try {
    entries = await fs.readdir(masksDir);
  } catch (err) {
    if (err && err.code === 'ENOENT') return map;
    throw err;
  }
  for (const name of entries.sort()) {
    if (!name.endsWith('.mask.json')) continue;
    const certKey = name.slice(0, -'.mask.json'.length);
    const data = await readJsonSafe(path.join(masksDir, name));
    if (data) map.set(certKey, data);
  }
  return map;
}

function extractCatalogItems(catalog) {
  if (!catalog) return [];
  if (Array.isArray(catalog)) return catalog;
  if (Array.isArray(catalog.items)) return catalog.items;
  if (Array.isArray(catalog.awards)) return catalog.awards;
  return [];
}

function resolveWorkRelativeUrl(imageRef) {
  const raw = String(imageRef || '').replace(/\\/g, '/');
  if (!raw) return '';
  if (raw.startsWith('../')) return raw;
  const idx = raw.lastIndexOf('/work/');
  if (idx >= 0) return `../work/${raw.slice(idx + '/work/'.length)}`;
  if (raw.startsWith('work/')) return `../${raw}`;
  return `../work/${path.basename(raw)}`;
}

function buildAwardAndCertModel({ catalog, masksMap, manifest, verifyReport }) {
  const manifestItems = manifest?.items || {};
  const verifyByKey = verifyReport?.byCertKey || {};
  if (!Object.keys(verifyByKey).length && Array.isArray(verifyReport?.results)) {
    for (const r of verifyReport.results) {
      if (r?.certKey) verifyByKey[r.certKey] = r;
    }
  }

  // 收集所有已知 certKey（来自 manifest 和 masks）
  const allCertKeys = new Set([
    ...Object.keys(manifestItems),
    ...masksMap.keys(),
  ]);

  // 建立 workFile basename -> certKey 的反查表，兼容 catalog 只写 workFiles 的情况
  const workNameToCertKey = new Map();
  for (const key of allCertKeys) {
    const mask = masksMap.get(key);
    const mf = manifestItems[key];
    const imgRef = mask?.image || mf?.sourceImage || '';
    if (imgRef) {
      workNameToCertKey.set(path.basename(imgRef), key);
    }
  }

  const assignedCertKeys = new Set();
  const catalogItems = extractCatalogItems(catalog);
  const awards = [];

  for (let i = 0; i < catalogItems.length; i++) {
    const raw = catalogItems[i] || {};
    const awardId = String(raw.id || `award-${i + 1}`);
    const matchedCerts = [];

    const tryPushCert = (certKey, labelOverride) => {
      if (!certKey || !allCertKeys.has(certKey)) return;
      if (matchedCerts.some((c) => c.certKey === certKey)) return;
      assignedCertKeys.add(certKey);
      matchedCerts.push({
        certKey,
        label: labelOverride || '',
      });
    };

    // 方式 1：显式 certificates / certs 数组
    const rawCertList = Array.isArray(raw.certificates)
      ? raw.certificates
      : Array.isArray(raw.certs)
        ? raw.certs
        : [];
    for (const entry of rawCertList) {
      if (typeof entry === 'string') {
        tryPushCert(entry, '');
      } else if (entry && typeof entry === 'object') {
        const key =
          entry.certKey ||
          entry.key ||
          (entry.workFile ? workNameToCertKey.get(path.basename(entry.workFile)) : '') ||
          (entry.image ? workNameToCertKey.get(path.basename(entry.image)) : '');
        tryPushCert(key, entry.label || '');
      }
    }

    // 方式 2：certKeys 数组
    if (Array.isArray(raw.certKeys)) {
      for (const k of raw.certKeys) {
        if (typeof k === 'string') tryPushCert(k, '');
      }
    }

    // 方式 3：workFiles 数组
    if (Array.isArray(raw.workFiles)) {
      for (const wf of raw.workFiles) {
        if (typeof wf === 'string') {
          const base = path.basename(wf);
          const byWork = workNameToCertKey.get(base);
          const stem = base.replace(/\.[^.]+$/, '');
          tryPushCert(byWork || (allCertKeys.has(stem) ? stem : ''), '');
        } else if (wf && typeof wf === 'object') {
          const fname = wf.file || wf.workFile || wf.image || '';
          const byWork = fname ? workNameToCertKey.get(path.basename(fname)) : '';
          tryPushCert(wf.certKey || byWork, wf.label || '');
        }
      }
    }

    // 方式 4：按 awardId 前缀匹配（如 2026-teddycup-nat-3 与 2026-teddycup-nat-3_2）
    if (matchedCerts.length === 0) {
      for (const key of [...allCertKeys].sort()) {
        if (
          key === awardId ||
          key.startsWith(`${awardId}_`) ||
          key.startsWith(`${awardId}-cert`)
        ) {
          tryPushCert(key, '');
        }
      }
    }

    awards.push({
      id: awardId,
      year: Number(raw.year) || 0,
      date: String(raw.date || ''),
      title: String(raw.title || awardId),
      competition: String(raw.competition || ''),
      track: String(raw.track || ''),
      level: String(raw.level || 'other'),
      levelLabel: String(raw.levelLabel || ''),
      featured: Boolean(raw.featured),
      category: String(raw.category || '学科与科创竞赛'),
      isSchoolLevel: Boolean(raw.isSchoolLevel || raw.level === 'school'),
      needsUserDecision: Boolean(raw.needsUserDecision),
      decisionNote: String(raw.decisionNote || ''),
      matchStatus: String(raw.matchStatus || raw.status || ''),
      notes: String(raw.notes || ''),
      certRefs: matchedCerts,
    });
  }

  // 未出现在 catalog 中的证书兜底收集，确保一张都不漏审
  const unassigned = [...allCertKeys].filter((k) => !assignedCertKeys.has(k)).sort();
  for (const key of unassigned) {
    awards.push({
      id: key,
      year: 0,
      date: '',
      title: key,
      competition: '',
      track: '',
      level: 'other',
      levelLabel: '未归类证书',
      featured: false,
      category: '未归类证书',
      isSchoolLevel: false,
      matchStatus: 'unmapped',
      notes: '',
      certRefs: [{ certKey: key, label: '获奖证书' }],
    });
  }

  // 构建扁平证书记录列表（审核页用）
  const certRecords = [];
  for (const award of awards) {
    for (let idx = 0; idx < award.certRefs.length; idx++) {
      const ref = award.certRefs[idx];
      const certKey = ref.certKey;
      const mask = masksMap.get(certKey) || { image: '', width: 0, height: 0, boxes: [] };
      const mf = manifestItems[certKey] || null;
      const vr = verifyByKey[certKey] || null;

      certRecords.push({
        certKey,
        awardId: award.id,
        awardTitle: award.title,
        year: award.year,
        date: award.date,
        level: award.level,
        levelLabel: award.levelLabel,
        category: award.category,
        featured: award.featured,
        isSchoolLevel: award.isSchoolLevel,
        certLabel:
          ref.label ||
          (award.certRefs.length > 1 ? `证书 ${idx + 1}` : award.levelLabel || '获奖证书'),
        workUrl: resolveWorkRelativeUrl(mask.image || mf?.sourceImage || ''),
        fullUrl: mf ? `../dist/${mf.fullFile}` : `../dist/cert-${certKey}-full.webp`,
        thumbUrl: mf ? `../dist/${mf.thumbFile}` : `../dist/cert-${certKey}-thumb.webp`,
        width: mf?.width || mask.width || 0,
        height: mf?.height || mask.height || 0,
        bytes: mf?.bytes || 0,
        thumbBytes: mf?.thumbBytes || 0,
        sha256: mf?.sha256 || '',
        mask: {
          image: mask.image || mf?.sourceImage || '',
          width: mask.width || mf?.width || 0,
          height: mask.height || mf?.height || 0,
          boxes: Array.isArray(mask.boxes) ? mask.boxes : [],
        },
        verify: vr
          ? {
              status: vr.status,
              barcodeCount: vr.barcodeCount,
              piiHitCount: vr.piiHitCount,
              piiHitLines: (vr.piiHits || []).map((h) => h.lineNumber),
              warningCount: vr.warningCount,
              warnings: (vr.suspiciousIdWarnings || []).map((w) => ({
                type: w.type,
                maskedHint: w.maskedHint,
              })),
              ocrLineCount: vr.ocrLineCount,
              decodeMethod: vr.decodeMethod,
              error: vr.error || null,
            }
          : null,
      });
    }
  }

  return { awards, certRecords };
}

function renderLocalReviewHtml({ certRecords, verifyReport, generatedAt }) {
  const payload = {
    generatedAt,
    verifySummary: verifyReport
      ? {
          total: verifyReport.total,
          passedCount: verifyReport.passedCount,
          failedCount: verifyReport.failedCount,
          warningCount: verifyReport.warningCount,
          allPassed: verifyReport.allPassed,
        }
      : null,
    certs: certRecords,
  };

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>证书离线脱敏审核与框选微调台（仅本机使用）</title>
  <style>
    :root {
      --bg: #fdf6f8;
      --paper: #ffffff;
      --paper-muted: #f8eff2;
      --border: rgba(196, 61, 97, 0.2);
      --border-strong: rgba(196, 61, 97, 0.42);
      --text: #1e293b;
      --text-sub: #64748b;
      --accent: #c43d61;
      --accent-soft: #fff1f4;
      --ok: #15803d;
      --ok-bg: #dcfce7;
      --warn: #b45309;
      --warn-bg: #fef3c7;
      --fail: #b91c1c;
      --fail-bg: #fee2e2;
      --radius: 6px;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Hiragino Sans GB", "PingFang SC", "Segoe UI", sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    .topbar {
      position: sticky;
      top: 0;
      z-index: 30;
      background: rgba(253, 246, 248, 0.94);
      backdrop-filter: blur(12px);
      border-bottom: 1px solid var(--border);
      padding: 12px 20px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .brand { display: flex; flex-direction: column; gap: 2px; }
    .brand h1 { margin: 0; font-size: 16px; font-weight: 700; color: var(--text); }
    .brand p { margin: 0; font-size: 12px; color: var(--text-sub); }
    .top-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .pill-stat {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: var(--radius);
      font-size: 12px;
      font-weight: 600;
      border: 1px solid var(--border);
      background: var(--paper);
    }
    .pill-stat.ok { color: var(--ok); background: var(--ok-bg); border-color: rgba(21,128,61,0.25); }
    .pill-stat.fail { color: var(--fail); background: var(--fail-bg); border-color: rgba(185,28,28,0.25); }
    .pill-stat.warn { color: var(--warn); background: var(--warn-bg); border-color: rgba(180,83,9,0.25); }
    button, select, input[type="text"] {
      font: inherit;
      font-size: 13px;
    }
    .btn {
      padding: 6px 12px;
      border-radius: var(--radius);
      border: 1px solid var(--border-strong);
      background: var(--paper);
      color: var(--text);
      cursor: pointer;
      transition: background 0.15s, border-color 0.15s, transform 0.15s;
    }
    .btn:hover { background: var(--accent-soft); border-color: var(--accent); }
    .btn.primary {
      background: var(--accent);
      color: #fff;
      border-color: var(--accent);
    }
    .btn.primary:hover { filter: brightness(0.94); }
    .btn.danger { color: var(--fail); border-color: rgba(185,28,28,0.35); }
    .btn.active { background: var(--accent-soft); border-color: var(--accent); color: var(--accent); font-weight: 600; }

    .layout {
      display: grid;
      grid-template-columns: 310px 1fr;
      min-height: calc(100vh - 66px);
    }
    @media (max-width: 960px) {
      .layout { grid-template-columns: 1fr; }
      .sidebar { max-height: 280px; border-right: none; border-bottom: 1px solid var(--border); }
    }
    .sidebar {
      border-right: 1px solid var(--border);
      background: var(--paper);
      overflow-y: auto;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .cert-item {
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 10px;
      cursor: pointer;
      background: var(--paper);
      display: flex;
      flex-direction: column;
      gap: 6px;
      text-align: left;
      width: 100%;
    }
    .cert-item:hover { background: var(--paper-muted); }
    .cert-item.selected {
      border-color: var(--accent);
      background: var(--accent-soft);
    }
    .cert-item-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      font-size: 12px;
    }
    .cert-item-title {
      font-size: 13px;
      font-weight: 600;
      color: var(--text);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .cert-item-meta { font-size: 11px; color: var(--text-sub); display: flex; flex-wrap: wrap; gap: 6px; }
    .badge {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 600;
    }
    .badge.pass { background: var(--ok-bg); color: var(--ok); }
    .badge.fail { background: var(--fail-bg); color: var(--fail); }
    .badge.warn { background: var(--warn-bg); color: var(--warn); }
    .badge.confirmed { background: #e0e7ff; color: #3730a3; }

    .workspace {
      padding: 16px 20px 40px;
      display: flex;
      flex-direction: column;
      gap: 14px;
      min-width: 0;
    }
    .card {
      background: var(--paper);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 14px 16px;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .toolbar-group { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .stage-wrap {
      position: relative;
      background: #1a1820;
      border-radius: var(--radius);
      padding: 14px;
      display: flex;
      justify-content: center;
      align-items: center;
      overflow: hidden;
      min-height: 420px;
    }
    .stage {
      position: relative;
      display: inline-block;
      max-width: 100%;
      user-select: none;
      touch-action: none;
    }
    .stage img {
      display: block;
      max-width: 100%;
      max-height: 70vh;
      width: auto;
      height: auto;
      pointer-events: none;
    }
    .stage .after-layer {
      position: absolute;
      inset: 0;
      overflow: hidden;
      pointer-events: none;
    }
    .stage .after-layer img {
      width: 100%;
      height: 100%;
      max-height: none;
      object-fit: fill;
    }
    .curtain-line {
      position: absolute;
      top: 0;
      bottom: 0;
      width: 2px;
      background: #fff;
      box-shadow: 0 0 0 1px rgba(0,0,0,0.45);
      pointer-events: none;
      z-index: 5;
    }
    .curtain-knob {
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 30px;
      height: 30px;
      border-radius: 50%;
      background: var(--accent);
      color: #fff;
      font-size: 12px;
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 2px 10px rgba(0,0,0,0.45);
    }
    .curtain-tag {
      position: absolute;
      top: 10px;
      padding: 3px 8px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 600;
      background: rgba(15, 23, 42, 0.78);
      color: #fff;
      pointer-events: none;
      z-index: 6;
    }
    .curtain-tag.left { left: 10px; }
    .curtain-tag.right { right: 10px; }

    .boxes-layer {
      position: absolute;
      inset: 0;
      z-index: 8;
      pointer-events: none;
    }
    .boxes-layer.editing { pointer-events: auto; cursor: crosshair; }
    .mask-box {
      position: absolute;
      border: 2px solid #ef4444;
      background: rgba(239, 68, 68, 0.14);
      cursor: pointer;
    }
    .mask-box.mode-paper {
      border-color: #0ea5e9;
      background: rgba(14, 165, 233, 0.14);
    }
    .mask-box.active {
      border-width: 2.5px;
      box-shadow: 0 0 0 2px #fff, 0 0 0 4px var(--accent);
    }
    .mask-box-tag {
      position: absolute;
      top: -20px;
      left: -2px;
      background: #1e293b;
      color: #fff;
      font-size: 10px;
      padding: 1px 5px;
      border-radius: 3px;
      white-space: nowrap;
      pointer-events: none;
    }
    .draft-box {
      position: absolute;
      border: 2px dashed #facc15;
      background: rgba(250, 204, 21, 0.2);
      pointer-events: none;
    }

    .loupe {
      position: fixed;
      width: 200px;
      height: 200px;
      border-radius: 8px;
      border: 2px solid #fff;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
      pointer-events: none;
      z-index: 60;
      overflow: hidden;
      display: none;
      background: #111;
    }
    .loupe canvas { display: block; width: 200px; height: 200px; }
    .loupe-label {
      position: absolute;
      bottom: 4px;
      left: 6px;
      background: rgba(0,0,0,0.72);
      color: #fff;
      font-size: 10px;
      padding: 1px 6px;
      border-radius: 3px;
    }

    .box-editor-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
      gap: 8px;
      margin-top: 10px;
    }
    .box-row {
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 8px 10px;
      background: var(--paper-muted);
      display: flex;
      flex-direction: column;
      gap: 6px;
      font-size: 12px;
    }
    .box-row.active { border-color: var(--accent); background: var(--accent-soft); }
    .box-row-fields { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .box-row-fields select, .box-row-fields input {
      padding: 3px 6px;
      border: 1px solid var(--border-strong);
      border-radius: 4px;
      background: #fff;
      font-size: 12px;
    }
    .slider-row {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-top: 8px;
      font-size: 12px;
      color: var(--text-sub);
    }
    .slider-row input[type="range"] { flex: 1; accent-color: var(--accent); }
    .confirm-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      background: var(--accent-soft);
      border: 1px solid var(--border-strong);
      border-radius: var(--radius);
      padding: 10px 14px;
    }
    .confirm-check {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-weight: 600;
      cursor: pointer;
    }
    .confirm-check input { width: 16px; height: 16px; accent-color: var(--accent); }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; }
    .hint { font-size: 12px; color: var(--text-sub); margin: 4px 0 0; }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand">
      <h1>证书离线脱敏审核与框选微调台</h1>
      <p>仅限本机离线查看（含原图拉帘对比），严禁上传或公开此页面 · 生成于 ${escapeHtml(generatedAt)}</p>
    </div>
    <div class="top-actions">
      <span id="stat-verify" class="pill-stat">校验状态加载中</span>
      <span id="stat-confirm" class="pill-stat">已确认 0 / 0</span>
      <button type="button" class="btn primary" id="btn-export-signoff">导出 review-signoff.json</button>
    </div>
  </header>

  <div class="layout">
    <aside class="sidebar" id="cert-list"></aside>
    <main class="workspace" id="workspace">
      <div class="card">
        <div class="toolbar">
          <div>
            <strong id="cur-title" style="font-size:15px;">请选择左侧证书</strong>
            <div class="hint" id="cur-meta"></div>
          </div>
          <div class="toolbar-group">
            <button type="button" class="btn" id="btn-prev">上一张</button>
            <button type="button" class="btn" id="btn-next">下一张</button>
          </div>
        </div>
      </div>

      <div class="confirm-bar">
        <label class="confirm-check">
          <input type="checkbox" id="chk-confirm" />
          <span>我已逐项放大核对，确认本张成品无姓名、院校、编号或二维码残留</span>
        </label>
        <div class="mono" id="cur-sha"></div>
      </div>

      <div class="card">
        <div class="toolbar" style="margin-bottom:10px;">
          <div class="toolbar-group">
            <button type="button" class="btn active" data-view="curtain">拉帘对比</button>
            <button type="button" class="btn" data-view="after">仅看脱敏成品</button>
            <button type="button" class="btn" data-view="before">仅看原图</button>
            <label style="display:inline-flex;align-items:center;gap:5px;font-size:13px;cursor:pointer;margin-left:6px;">
              <input type="checkbox" id="chk-loupe" /> 200% 放大镜
            </label>
          </div>
          <div class="toolbar-group">
            <button type="button" class="btn" id="btn-toggle-boxes">显示打码框</button>
            <button type="button" class="btn" id="btn-toggle-edit">拖拽框选微调</button>
            <button type="button" class="btn" id="btn-copy-mask">复制 mask.json</button>
            <button type="button" class="btn primary" id="btn-export-mask">导出 mask.json</button>
          </div>
        </div>

        <div class="stage-wrap">
          <div class="stage" id="stage">
            <img id="img-before" alt="打码前原图" />
            <div class="after-layer" id="after-layer">
              <img id="img-after" alt="脱敏后成品" />
            </div>
            <div class="curtain-line" id="curtain-line"><div class="curtain-knob">↔</div></div>
            <span class="curtain-tag left" id="tag-left">左：未脱敏原图</span>
            <span class="curtain-tag right" id="tag-right">右：已脱敏成品</span>
            <div class="boxes-layer" id="boxes-layer"></div>
          </div>
        </div>

        <div class="slider-row" id="slider-row">
          <span>原图</span>
          <input type="range" id="curtain-range" min="0" max="100" value="50" />
          <span>脱敏成品</span>
          <span id="curtain-pct" class="mono">50%</span>
        </div>

        <p class="hint" id="edit-hint">
          提示：开启「拖拽框选微调」后，可在图上按住左键拖拽新增红框，点击已有红框可选中修改类型/模式或删除；修改完后点击「导出 mask.json」覆盖 <code>tmp/cert-pipeline/masks/&lt;certKey&gt;.mask.json</code> 并重新运行 <code>redact_certs.py --only &lt;certKey&gt;</code>。
        </p>

        <div id="boxes-panel" class="box-editor-grid"></div>
      </div>
    </main>
  </div>

  <div class="loupe" id="loupe">
    <canvas id="loupe-canvas" width="200" height="200"></canvas>
    <div class="loupe-label" id="loupe-label">200%</div>
  </div>

  <script>
    const DATA = ${safeJsonForScript(payload)};
    const STORAGE_KEY = 'xran-cert-review-confirm-v1';
    const DEFAULT_LABELS = {
      name: '姓名已脱敏',
      school: '院校已隐去',
      teacher: '指导教师已脱敏',
      id: '编号已脱敏',
      qr: '二维码已隐藏',
      seal: '印章已脱敏',
      logo: '标识已隐去',
      other: '隐私已脱敏'
    };

    const state = {
      index: 0,
      viewMode: 'curtain',
      split: 50,
      loupe: false,
      showBoxes: false,
      editMode: false,
      selectedBoxIdx: -1,
      confirmed: loadConfirmed(),
      masksByKey: {}
    };

    for (const c of DATA.certs) {
      state.masksByKey[c.certKey] = JSON.parse(JSON.stringify(c.mask));
    }

    function loadConfirmed() {
      try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
      } catch {
        return {};
      }
    }
    function saveConfirmed() {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.confirmed)); } catch {}
    }

    const elList = document.getElementById('cert-list');
    const elTitle = document.getElementById('cur-title');
    const elMeta = document.getElementById('cur-meta');
    const elSha = document.getElementById('cur-sha');
    const elConfirm = document.getElementById('chk-confirm');
    const elStatVerify = document.getElementById('stat-verify');
    const elStatConfirm = document.getElementById('stat-confirm');
    const elStage = document.getElementById('stage');
    const elImgBefore = document.getElementById('img-before');
    const elImgAfter = document.getElementById('img-after');
    const elAfterLayer = document.getElementById('after-layer');
    const elCurtainLine = document.getElementById('curtain-line');
    const elCurtainRange = document.getElementById('curtain-range');
    const elCurtainPct = document.getElementById('curtain-pct');
    const elTagLeft = document.getElementById('tag-left');
    const elTagRight = document.getElementById('tag-right');
    const elSliderRow = document.getElementById('slider-row');
    const elBoxesLayer = document.getElementById('boxes-layer');
    const elBoxesPanel = document.getElementById('boxes-panel');
    const elLoupe = document.getElementById('loupe');
    const elLoupeCanvas = document.getElementById('loupe-canvas');
    const elLoupeLabel = document.getElementById('loupe-label');

    function currentCert() {
      return DATA.certs[state.index] || null;
    }

    function isConfirmed(cert) {
      return Boolean(cert && state.confirmed[cert.certKey] === cert.sha256 && cert.sha256);
    }

    function updateHeaderStats() {
      const total = DATA.certs.length;
      const confirmedCount = DATA.certs.filter(isConfirmed).length;
      elStatConfirm.textContent = '已确认 ' + confirmedCount + ' / ' + total;
      elStatConfirm.className = 'pill-stat ' + (confirmedCount === total && total > 0 ? 'ok' : '');

      const vs = DATA.verifySummary;
      if (!vs) {
        elStatVerify.textContent = '未找到二次校验报告';
        elStatVerify.className = 'pill-stat warn';
      } else if (vs.allPassed) {
        elStatVerify.textContent = '二次 OCR 校验通过 (' + vs.passedCount + '/' + vs.total + ')' + (vs.warningCount ? ' · 提示 ' + vs.warningCount : '');
        elStatVerify.className = 'pill-stat ' + (vs.warningCount ? 'warn' : 'ok');
      } else {
        elStatVerify.textContent = '二次 OCR 未通过：失败 ' + vs.failedCount + ' 张';
        elStatVerify.className = 'pill-stat fail';
      }
    }

    function renderSidebar() {
      elList.innerHTML = '';
      DATA.certs.forEach((cert, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cert-item' + (idx === state.index ? ' selected' : '');
        const vStatus = cert.verify ? cert.verify.status : 'unknown';
        const vBadge = vStatus === 'pass'
          ? '<span class="badge pass">OCR通过</span>'
          : vStatus === 'fail'
            ? '<span class="badge fail">OCR失败</span>'
            : '<span class="badge warn">未校验</span>';
        const wBadge = cert.verify && cert.verify.warningCount > 0
          ? '<span class="badge warn">编号提示 ' + cert.verify.warningCount + '</span>'
          : '';
        const cBadge = isConfirmed(cert) ? '<span class="badge confirmed">已确认</span>' : '';
        const sBadge = cert.isSchoolLevel ? '<span class="badge warn">校级</span>' : '';
        btn.innerHTML =
          '<div class="cert-item-head"><span class="mono">' + escapeHtml(cert.certKey) + '</span><div>' + vBadge + ' ' + cBadge + '</div></div>' +
          '<div class="cert-item-title">' + escapeHtml(cert.awardTitle) + '</div>' +
          '<div class="cert-item-meta"><span>' + escapeHtml(cert.levelLabel || cert.category) + '</span><span>' + (cert.width || '?') + '×' + (cert.height || '?') + '</span>' + wBadge + sBadge + '</div>';
        btn.addEventListener('click', () => {
          state.index = idx;
          state.selectedBoxIdx = -1;
          renderAll();
        });
        elList.appendChild(btn);
      });
    }

    function escapeHtml(s) {
      return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    }

    function applyViewMode() {
      document.querySelectorAll('[data-view]').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-view') === state.viewMode);
      });
      if (state.viewMode === 'curtain') {
        elAfterLayer.style.display = 'block';
        elAfterLayer.style.clipPath = 'inset(0 0 0 ' + state.split + '%)';
        elCurtainLine.style.display = 'block';
        elCurtainLine.style.left = state.split + '%';
        elTagLeft.style.display = 'block';
        elTagRight.style.display = 'block';
        elSliderRow.style.display = 'flex';
      } else if (state.viewMode === 'after') {
        elAfterLayer.style.display = 'block';
        elAfterLayer.style.clipPath = 'inset(0 0 0 0%)';
        elCurtainLine.style.display = 'none';
        elTagLeft.style.display = 'none';
        elTagRight.style.display = 'block';
        elSliderRow.style.display = 'none';
      } else {
        elAfterLayer.style.display = 'none';
        elCurtainLine.style.display = 'none';
        elTagLeft.style.display = 'block';
        elTagRight.style.display = 'none';
        elSliderRow.style.display = 'none';
      }
      elCurtainRange.value = String(Math.round(state.split));
      elCurtainPct.textContent = Math.round(state.split) + '%';
    }

    function renderBoxes() {
      const cert = currentCert();
      elBoxesLayer.innerHTML = '';
      elBoxesPanel.innerHTML = '';
      elBoxesLayer.classList.toggle('editing', state.editMode);
      document.getElementById('btn-toggle-boxes').classList.toggle('active', state.showBoxes);
      document.getElementById('btn-toggle-edit').classList.toggle('active', state.editMode);

      if (!cert) return;
      const mask = state.masksByKey[cert.certKey];
      const boxes = mask.boxes || [];

      if (state.showBoxes || state.editMode) {
        boxes.forEach((b, idx) => {
          const div = document.createElement('div');
          div.className = 'mask-box mode-' + (b.mode || 'pill') + (idx === state.selectedBoxIdx ? ' active' : '');
          div.style.left = (b.x * 100) + '%';
          div.style.top = (b.y * 100) + '%';
          div.style.width = (b.w * 100) + '%';
          div.style.height = (b.h * 100) + '%';
          div.innerHTML = '<span class="mask-box-tag">#' + (idx + 1) + ' ' + escapeHtml(b.type || 'other') + ' (' + escapeHtml(b.mode || 'pill') + ')</span>';
          div.addEventListener('pointerdown', (ev) => {
            if (!state.editMode) return;
            ev.stopPropagation();
            state.selectedBoxIdx = idx;
            renderBoxes();
          });
          elBoxesLayer.appendChild(div);
        });
      }

      if (state.showBoxes || state.editMode) {
        boxes.forEach((b, idx) => {
          const row = document.createElement('div');
          row.className = 'box-row' + (idx === state.selectedBoxIdx ? ' active' : '');
          row.innerHTML =
            '<div style="display:flex;justify-content:space-between;align-items:center;">' +
              '<strong>框 #' + (idx + 1) + ' <span class="mono">(' + b.x.toFixed(3) + ',' + b.y.toFixed(3) + ' ' + b.w.toFixed(3) + '×' + b.h.toFixed(3) + ')</span></strong>' +
              '<button type="button" class="btn danger" style="padding:2px 8px;font-size:11px;" data-del="' + idx + '">删除</button>' +
            '</div>' +
            '<div class="box-row-fields">' +
              '<select data-field="type" data-idx="' + idx + '">' +
                ['name','school','teacher','id','qr','seal','logo','other'].map((t) => '<option value="' + t + '"' + (b.type === t ? ' selected' : '') + '>' + t + '</option>').join('') +
              '</select>' +
              '<select data-field="mode" data-idx="' + idx + '">' +
                '<option value="pill"' + ((b.mode || 'pill') === 'pill' ? ' selected' : '') + '>pill（磨砂胶囊）</option>' +
                '<option value="paper"' + (b.mode === 'paper' ? ' selected' : '') + '>paper（纯纸底）</option>' +
              '</select>' +
              '<input type="text" data-field="label" data-idx="' + idx + '" value="' + escapeHtml(b.label ?? '') + '" placeholder="胶囊文字" style="flex:1;min-width:96px;" />' +
            '</div>';
          row.addEventListener('click', () => {
            state.selectedBoxIdx = idx;
            elBoxesLayer.querySelectorAll('.mask-box').forEach((n, i) => n.classList.toggle('active', i === idx));
            elBoxesPanel.querySelectorAll('.box-row').forEach((n, i) => n.classList.toggle('active', i === idx));
          });
          elBoxesPanel.appendChild(row);
        });

        elBoxesPanel.querySelectorAll('[data-del]').forEach((btn) => {
          btn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            const i = Number(btn.getAttribute('data-del'));
            boxes.splice(i, 1);
            state.selectedBoxIdx = -1;
            renderBoxes();
          });
        });
        elBoxesPanel.querySelectorAll('[data-field]').forEach((ctrl) => {
          ctrl.addEventListener('change', (ev) => {
            const i = Number(ctrl.getAttribute('data-idx'));
            const field = ctrl.getAttribute('data-field');
            boxes[i][field] = ev.target.value;
            if (field === 'type' && (!boxes[i].label || Object.values(DEFAULT_LABELS).includes(boxes[i].label))) {
              boxes[i].label = DEFAULT_LABELS[ev.target.value] || '隐私已脱敏';
            }
            renderBoxes();
          });
        });
      }
    }

    function renderWorkspace() {
      const cert = currentCert();
      if (!cert) return;
      elTitle.textContent = cert.awardTitle + '（' + cert.certLabel + '）';
      const v = cert.verify;
      const vText = v
        ? '二次校验：' + (v.status === 'pass' ? 'PASS' : 'FAIL') +
          ' · 条码 ' + v.barcodeCount +
          ' · 敏感词命中 ' + v.piiHitCount + (v.piiHitLines.length ? ' (行号 ' + v.piiHitLines.join(',') + ')' : '') +
          ' · 可疑编号提示 ' + v.warningCount +
          (v.warnings.length ? ' [' + v.warnings.map((w) => w.maskedHint).join(', ') + ']' : '')
        : '尚未运行 verify_redacted.swift';
      elMeta.textContent =
        'certKey: ' + cert.certKey +
        ' · 尺寸 ' + cert.width + '×' + cert.height +
        ' · Full ' + (cert.bytes / 1024).toFixed(1) + 'KB · ' + vText;
      elSha.textContent = 'full.webp SHA-256: ' + (cert.sha256 ? cert.sha256.slice(0, 16) + '…' : '未生成');
      elConfirm.checked = isConfirmed(cert);
      elImgBefore.src = cert.workUrl;
      elImgAfter.src = cert.fullUrl;
      applyViewMode();
      renderBoxes();
    }

    function renderAll() {
      updateHeaderStats();
      renderSidebar();
      renderWorkspace();
    }

    // 视图与导航控制
    document.querySelectorAll('[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.viewMode = btn.getAttribute('data-view');
        applyViewMode();
      });
    });
    document.getElementById('btn-prev').addEventListener('click', () => {
      if (!DATA.certs.length) return;
      state.index = (state.index - 1 + DATA.certs.length) % DATA.certs.length;
      state.selectedBoxIdx = -1;
      renderAll();
    });
    document.getElementById('btn-next').addEventListener('click', () => {
      if (!DATA.certs.length) return;
      state.index = (state.index + 1) % DATA.certs.length;
      state.selectedBoxIdx = -1;
      renderAll();
    });
    elCurtainRange.addEventListener('input', (e) => {
      state.split = Number(e.target.value);
      applyViewMode();
    });
    elConfirm.addEventListener('change', (e) => {
      const cert = currentCert();
      if (!cert) return;
      if (e.target.checked) state.confirmed[cert.certKey] = cert.sha256;
      else delete state.confirmed[cert.certKey];
      saveConfirmed();
      updateHeaderStats();
      renderSidebar();
    });
    document.getElementById('chk-loupe').addEventListener('change', (e) => {
      state.loupe = e.target.checked;
      if (!state.loupe) elLoupe.style.display = 'none';
    });
    document.getElementById('btn-toggle-boxes').addEventListener('click', () => {
      state.showBoxes = !state.showBoxes;
      renderBoxes();
    });
    document.getElementById('btn-toggle-edit').addEventListener('click', () => {
      state.editMode = !state.editMode;
      if (state.editMode) state.showBoxes = true;
      renderBoxes();
    });

    // 拉帘指针拖动（非编辑模式）
    let draggingCurtain = false;
    elStage.addEventListener('pointerdown', (ev) => {
      if (state.editMode || state.viewMode !== 'curtain') return;
      draggingCurtain = true;
      elStage.setPointerCapture(ev.pointerId);
      updateCurtainFromPointer(ev);
    });
    elStage.addEventListener('pointermove', (ev) => {
      if (draggingCurtain) updateCurtainFromPointer(ev);
      if (state.loupe) updateLoupe(ev);
    });
    elStage.addEventListener('pointerup', () => { draggingCurtain = false; });
    elStage.addEventListener('pointerleave', () => {
      draggingCurtain = false;
      elLoupe.style.display = 'none';
    });

    function updateCurtainFromPointer(ev) {
      const rect = elStage.getBoundingClientRect();
      if (!rect.width) return;
      const pct = Math.max(0, Math.min(100, ((ev.clientX - rect.left) / rect.width) * 100));
      state.split = pct;
      applyViewMode();
    }

    // 200% 放大镜
    function updateLoupe(ev) {
      const rect = elStage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const rx = (ev.clientX - rect.left) / rect.width;
      const ry = (ev.clientY - rect.top) / rect.height;
      if (rx < 0 || rx > 1 || ry < 0 || ry > 1) {
        elLoupe.style.display = 'none';
        return;
      }
      const useAfter = state.viewMode === 'after' || (state.viewMode === 'curtain' && rx * 100 >= state.split);
      const srcImg = useAfter ? elImgAfter : elImgBefore;
      if (!srcImg.naturalWidth) return;

      const ctx = elLoupeCanvas.getContext('2d');
      const zoom = 2.0;
      const viewW = elLoupeCanvas.width / zoom;
      const viewH = elLoupeCanvas.height / zoom;
      const sx = rx * srcImg.naturalWidth - viewW / 2;
      const sy = ry * srcImg.naturalHeight - viewH / 2;
      ctx.clearRect(0, 0, elLoupeCanvas.width, elLoupeCanvas.height);
      ctx.fillStyle = '#111';
      ctx.fillRect(0, 0, elLoupeCanvas.width, elLoupeCanvas.height);
      ctx.drawImage(srcImg, sx, sy, viewW, viewH, 0, 0, elLoupeCanvas.width, elLoupeCanvas.height);
      // 中心准星
      ctx.strokeStyle = 'rgba(196,61,97,0.75)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(100, 92); ctx.lineTo(100, 108);
      ctx.moveTo(92, 100); ctx.lineTo(108, 100);
      ctx.stroke();

      elLoupeLabel.textContent = '200% · ' + (useAfter ? '脱敏成品' : '原图');
      const offsetX = ev.clientX + 220 > window.innerWidth ? -220 : 20;
      const offsetY = ev.clientY + 220 > window.innerHeight ? -220 : 20;
      elLoupe.style.left = (ev.clientX + offsetX) + 'px';
      elLoupe.style.top = (ev.clientY + offsetY) + 'px';
      elLoupe.style.display = 'block';
    }

    // 编辑模式：拖拽新建脱敏红框
    let draftStart = null;
    let draftEl = null;
    elBoxesLayer.addEventListener('pointerdown', (ev) => {
      if (!state.editMode) return;
      const rect = elBoxesLayer.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      draftStart = {
        x: Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width)),
        y: Math.max(0, Math.min(1, (ev.clientY - rect.top) / rect.height))
      };
      draftEl = document.createElement('div');
      draftEl.className = 'draft-box';
      elBoxesLayer.appendChild(draftEl);
      elBoxesLayer.setPointerCapture(ev.pointerId);
    });
    elBoxesLayer.addEventListener('pointermove', (ev) => {
      if (!draftStart || !draftEl) return;
      const rect = elBoxesLayer.getBoundingClientRect();
      const cx = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
      const cy = Math.max(0, Math.min(1, (ev.clientY - rect.top) / rect.height));
      const x = Math.min(draftStart.x, cx);
      const y = Math.min(draftStart.y, cy);
      const w = Math.abs(cx - draftStart.x);
      const h = Math.abs(cy - draftStart.y);
      draftEl.style.left = (x * 100) + '%';
      draftEl.style.top = (y * 100) + '%';
      draftEl.style.width = (w * 100) + '%';
      draftEl.style.height = (h * 100) + '%';
    });
    elBoxesLayer.addEventListener('pointerup', (ev) => {
      if (!draftStart || !draftEl) return;
      const rect = elBoxesLayer.getBoundingClientRect();
      const cx = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
      const cy = Math.max(0, Math.min(1, (ev.clientY - rect.top) / rect.height));
      const x = Math.min(draftStart.x, cx);
      const y = Math.min(draftStart.y, cy);
      const w = Math.abs(cx - draftStart.x);
      const h = Math.abs(cy - draftStart.y);
      draftEl.remove();
      draftEl = null;
      draftStart = null;
      if (w >= 0.008 && h >= 0.008) {
        const cert = currentCert();
        const mask = state.masksByKey[cert.certKey];
        mask.boxes.push({
          x: Number(x.toFixed(4)),
          y: Number(y.toFixed(4)),
          w: Number(w.toFixed(4)),
          h: Number(h.toFixed(4)),
          type: 'other',
          label: '隐私已脱敏',
          mode: 'pill'
        });
        state.selectedBoxIdx = mask.boxes.length - 1;
        renderBoxes();
      }
    });

    function downloadJson(filename, obj) {
      const blob = new Blob([JSON.stringify(obj, null, 2) + '\\n'], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    document.getElementById('btn-export-mask').addEventListener('click', () => {
      const cert = currentCert();
      if (!cert) return;
      downloadJson(cert.certKey + '.mask.json', state.masksByKey[cert.certKey]);
    });
    document.getElementById('btn-copy-mask').addEventListener('click', async () => {
      const cert = currentCert();
      if (!cert) return;
      const text = JSON.stringify(state.masksByKey[cert.certKey], null, 2) + '\\n';
      try {
        await navigator.clipboard.writeText(text);
        alert('已复制 ' + cert.certKey + '.mask.json 到剪贴板');
      } catch {
        downloadJson(cert.certKey + '.mask.json', state.masksByKey[cert.certKey]);
      }
    });
    document.getElementById('btn-export-signoff').addEventListener('click', () => {
      const total = DATA.certs.length;
      const confirmedCount = DATA.certs.filter(isConfirmed).length;
      if (confirmedCount < total) {
        const proceed = confirm('尚有 ' + (total - confirmedCount) + ' 张证书未勾选确认，是否仍导出当前签字文件？');
        if (!proceed) return;
      }
      const signoff = {
        signedAt: new Date().toISOString(),
        total,
        confirmedCount,
        allConfirmed: confirmedCount === total && total > 0,
        certificates: DATA.certs.map((c) => ({
          certKey: c.certKey,
          awardId: c.awardId,
          title: c.awardTitle,
          sha256: c.sha256,
          verifyStatus: c.verify ? c.verify.status : 'unknown',
          confirmed: isConfirmed(c)
        }))
      };
      downloadJson('review-signoff.json', signoff);
    });

    renderAll();
  </script>
</body>
</html>
`;
}

async function encodeWebpDataUrl(filePath) {
  const buf = await fs.readFile(filePath);
  return `data:image/webp;base64,${buf.toString('base64')}`;
}

async function renderRedactedPreviewHtml({ baseDir, awards, certRecords, verifyReport, generatedAt }) {
  const distDir = path.join(baseDir, 'dist');
  const certByKey = new Map(certRecords.map((c) => [c.certKey, c]));

  // 将全部脱敏成品 thumb/full 编码为 base64 data URL（绝不触碰 work/ 原图！）
  const safeCerts = [];
  const certIndexByKey = new Map();

  for (const cert of certRecords) {
    const thumbAbs = path.join(distDir, `cert-${cert.certKey}-thumb.webp`);
    const fullAbs = path.join(distDir, `cert-${cert.certKey}-full.webp`);
    const thumbDataUrl = await encodeWebpDataUrl(thumbAbs);
    const fullDataUrl = await encodeWebpDataUrl(fullAbs);
    const idx = safeCerts.length;
    certIndexByKey.set(cert.certKey, idx);
    safeCerts.push({
      index: idx,
      certKey: cert.certKey,
      awardTitle: cert.awardTitle,
      certLabel: cert.certLabel,
      level: cert.level,
      levelLabel: cert.levelLabel,
      year: cert.year,
      date: cert.date,
      category: cert.category,
      isSchoolLevel: cert.isSchoolLevel,
      width: cert.width,
      height: cert.height,
      bytes: cert.bytes,
      sha256Short: cert.sha256 ? cert.sha256.slice(0, 12) : '',
      verifyStatus: cert.verify ? cert.verify.status : 'unknown',
      barcodeCount: cert.verify ? cert.verify.barcodeCount : 0,
      piiHitCount: cert.verify ? cert.verify.piiHitCount : 0,
      warningCount: cert.verify ? cert.verify.warningCount : 0,
      thumbDataUrl,
      fullDataUrl,
    });
  }

  // 安全奖项列表（仅含公开元数据 + 脱敏成品索引）
  const safeAwards = awards.map((a) => ({
    id: a.id,
    year: a.year,
    date: a.date,
    title: a.title,
    competition: a.competition,
    track: a.track,
    level: a.level,
    levelLabel: a.levelLabel,
    featured: a.featured,
    category: a.category,
    isSchoolLevel: a.isSchoolLevel,
    needsUserDecision: a.needsUserDecision,
    decisionNote: a.decisionNote,
    certIndices: a.certRefs
      .map((ref) => certIndexByKey.get(ref.certKey))
      .filter((v) => typeof v === 'number'),
  }));

  const categories = [...new Set(safeAwards.map((a) => a.category))];
  const schoolCount = safeAwards.filter((a) => a.isSchoolLevel).length;
  const totalCerts = safeCerts.length;
  const allPassed = Boolean(verifyReport?.allPassed);

  // 先序列化不含 base64 的元信息文本做严格敏感词泄露扫描
  const textCorpusForLeakCheck = JSON.stringify({
    awards: safeAwards,
    certsMeta: safeCerts.map((c) => ({
      certKey: c.certKey,
      awardTitle: c.awardTitle,
      certLabel: c.certLabel,
      levelLabel: c.levelLabel,
      category: c.category,
    })),
  });

  const payload = {
    generatedAt,
    allPassed,
    totalAwards: safeAwards.length,
    totalCerts,
    schoolCount,
    categories,
    awards: safeAwards,
    certs: safeCerts,
  };

  // 构建静态 SSR 卡片 DOM 骨架（首屏即见，零闪烁），JS 接管筛选与灯箱
  const certMetaForCard = (idx) => safeCerts[idx];
  const cardsHtml = safeAwards
    .map((award) => {
      const certsHtml = award.certIndices
        .map((ci) => {
          const c = certMetaForCard(ci);
          const metaRecord = certByKey.get(c.certKey);
          const vClass = c.verifyStatus === 'pass' ? 'ok' : 'fail';
          const vLabel = c.verifyStatus === 'pass' ? 'OCR 零残留' : '待复核';
          return `<button type="button" class="thumb-btn" data-open-idx="${ci}" aria-label="放大查看 ${escapeHtml(award.title)} ${escapeHtml(c.certLabel)}">
            <img src="${c.thumbDataUrl}" alt="${escapeHtml(award.title)}（已脱敏）" width="${metaRecord?.width || c.width}" height="${metaRecord?.height || c.height}" />
            <span class="thumb-cap"><span>${escapeHtml(c.certLabel)}</span><span class="mini-badge ${vClass}">${vLabel}</span></span>
          </button>`;
        })
        .join('');

      const badges = [
        award.year ? `<span class="tag">${award.year}</span>` : '',
        award.levelLabel
          ? `<span class="tag ${award.level === 'national' ? 'accent' : ''}">${escapeHtml(award.levelLabel)}</span>`
          : '',
        `<span class="tag">${escapeHtml(award.category)}</span>`,
        award.isSchoolLevel
          ? '<span class="tag warn">校级证书 · 需确认是否公开</span>'
          : award.needsUserDecision
            ? '<span class="tag warn">需确认展示方式</span>'
            : '',
      ]
        .filter(Boolean)
        .join('');

      return `<article class="award-card" data-category="${escapeHtml(award.category)}" data-level="${escapeHtml(award.level)}" data-school="${award.isSchoolLevel ? '1' : '0'}">
        <div class="award-head">
          <div class="tag-row">${badges}</div>
          <h2 class="award-title">${escapeHtml(award.title)}</h2>
          ${award.track ? `<p class="award-sub">${escapeHtml(award.track)}</p>` : ''}
          ${award.decisionNote ? `<p class="award-sub" style="color:var(--warn);">待确认：${escapeHtml(award.decisionNote)}</p>` : ''}
        </div>
        <div class="thumb-grid">${certsHtml || '<div class="empty-cert">暂无证书配图（纯文字展示）</div>'}</div>
      </article>`;
    })
    .join('\n');

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>荣誉证书脱敏成品总览（隐私已清除）</title>
  <style>
    :root {
      --bg: #fdf6f8;
      --paper: #fdf8f9;
      --card: rgba(255, 255, 255, 0.92);
      --border: rgba(255, 192, 203, 0.55);
      --border-hover: rgba(196, 61, 97, 0.45);
      --text: #1e293b;
      --sub: #64748b;
      --accent: #c43d61;
      --wash: #fff5f7;
      --ok-bg: #dcfce7;
      --ok: #15803d;
      --warn-bg: #fef3c7;
      --warn: #b45309;
      --fail-bg: #fee2e2;
      --fail: #b91c1c;
    }
    html.dark {
      --bg: #17131e;
      --paper: #211a28;
      --card: rgba(36, 27, 42, 0.92);
      --border: rgba(255, 143, 180, 0.24);
      --border-hover: rgba(255, 168, 192, 0.5);
      --text: #f1f5f9;
      --sub: #94a3b8;
      --accent: #ffa8c0;
      --wash: #382334;
      --ok-bg: rgba(21, 128, 61, 0.22);
      --ok: #86efac;
      --warn-bg: rgba(180, 83, 9, 0.24);
      --warn: #fcd34d;
      --fail-bg: rgba(185, 28, 28, 0.24);
      --fail: #fca5a5;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Hiragino Sans GB", "PingFang SC", "Segoe UI", sans-serif;
      line-height: 1.55;
    }
    .container { max-width: 1120px; margin: 0 auto; padding: 24px 18px 56px; }
    .hero {
      background: var(--paper);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 20px 22px;
      margin-bottom: 18px;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-start;
      gap: 14px;
    }
    .hero h1 { margin: 0 0 6px; font-size: 20px; font-weight: 700; }
    .hero p { margin: 0; font-size: 13px; color: var(--sub); }
    .stat-row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
    .stat-pill {
      display: inline-flex;
      align-items: center;
      padding: 3px 10px;
      border-radius: 5px;
      font-size: 12px;
      font-weight: 600;
      border: 1px solid var(--border);
      background: var(--card);
    }
    .stat-pill.ok { color: var(--ok); background: var(--ok-bg); border-color: transparent; }
    .stat-pill.warn { color: var(--warn); background: var(--warn-bg); border-color: transparent; }

    .controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 16px;
    }
    .filter-bar { display: flex; flex-wrap: wrap; gap: 6px; }
    .filter-btn {
      padding: 5px 11px;
      border-radius: 5px;
      border: 1px solid var(--border);
      background: var(--card);
      color: var(--text);
      font-size: 13px;
      cursor: pointer;
    }
    .filter-btn.active {
      border-color: var(--accent);
      background: var(--wash);
      color: var(--accent);
      font-weight: 600;
    }

    .award-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
      gap: 14px;
    }
    .award-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 5px;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      transition: transform 0.16s ease, border-color 0.16s ease;
    }
    .award-card:hover { transform: translateY(-1.5px); border-color: var(--border-hover); }
    .award-card.hidden { display: none; }
    .tag-row { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 6px; }
    .tag {
      font-size: 11px;
      padding: 2px 7px;
      border-radius: 4px;
      background: var(--wash);
      color: var(--sub);
      border: 1px solid var(--border);
    }
    .tag.accent { color: var(--accent); font-weight: 600; border-color: var(--border-hover); }
    .tag.warn { color: var(--warn); background: var(--warn-bg); border-color: transparent; font-weight: 600; }
    .award-title { margin: 0; font-size: 15px; font-weight: 600; line-height: 1.45; }
    .award-sub { margin: 4px 0 0; font-size: 12px; color: var(--sub); }

    .thumb-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 8px;
      margin-top: auto;
    }
    .thumb-btn {
      padding: 0;
      border: 1px solid var(--border);
      border-radius: 5px;
      overflow: hidden;
      background: var(--paper);
      cursor: zoom-in;
      display: flex;
      flex-direction: column;
      text-align: left;
      color: inherit;
    }
    .thumb-btn:hover { border-color: var(--accent); }
    .thumb-btn img {
      display: block;
      width: 100%;
      aspect-ratio: 4 / 3;
      object-fit: contain;
      background: rgba(128, 128, 128, 0.08);
    }
    .thumb-cap {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 6px 8px;
      font-size: 11px;
      color: var(--sub);
      border-top: 1px solid var(--border);
    }
    .mini-badge {
      padding: 1px 5px;
      border-radius: 4px;
      font-size: 10px;
      font-weight: 600;
    }
    .mini-badge.ok { background: var(--ok-bg); color: var(--ok); }
    .mini-badge.fail { background: var(--fail-bg); color: var(--fail); }
    .empty-cert {
      font-size: 12px;
      color: var(--sub);
      padding: 12px;
      border: 1px dashed var(--border);
      border-radius: 5px;
      text-align: center;
    }

    dialog.lb {
      padding: 0;
      border: none;
      background: transparent;
      max-width: 100vw;
      max-height: 100vh;
      width: 100vw;
      height: 100vh;
      margin: 0;
      overscroll-behavior: contain;
    }
    dialog.lb::backdrop { background: rgba(12, 10, 18, 0.88); backdrop-filter: blur(8px); }
    .lb-shell {
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      color: #f8fafc;
    }
    .lb-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 12px 18px;
      background: rgba(15, 13, 22, 0.85);
      border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    }
    .lb-title { margin: 0; font-size: 14px; font-weight: 600; }
    .lb-meta { font-size: 12px; color: #cbd5e1; }
    .lb-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .lb-btn {
      padding: 5px 10px;
      border-radius: 5px;
      border: 1px solid rgba(255, 255, 255, 0.22);
      background: rgba(255, 255, 255, 0.08);
      color: #f8fafc;
      font-size: 12px;
      cursor: pointer;
    }
    .lb-btn:hover { background: rgba(255, 255, 255, 0.18); }
    .lb-stage {
      flex: 1;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
      touch-action: none;
      cursor: grab;
      position: relative;
    }
    .lb-stage.dragging { cursor: grabbing; }
    .lb-stage img {
      max-width: 92vw;
      max-height: 82vh;
      object-fit: contain;
      user-select: none;
      -webkit-user-drag: none;
      transform-origin: center center;
      border-radius: 4px;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
    }
  </style>
</head>
<body>
  <div class="container">
    <section class="hero">
      <div>
        <h1>荣誉证书脱敏成品总览</h1>
        <p>本页仅内嵌已不可逆脱敏且剥离全部 EXIF/XMP 元数据的 WebP 成品，绝不含未打码原图或敏感词。点击任意缩略图可在高清灯箱内放大细查。</p>
        <div class="stat-row">
          <span class="stat-pill">共 ${safeAwards.length} 项荣誉</span>
          <span class="stat-pill">共 ${totalCerts} 张脱敏成品</span>
          <span class="stat-pill ${allPassed ? 'ok' : 'warn'}">${allPassed ? '二次 Vision OCR + 条码全部零残留' : '存在待复核项'}</span>
          ${schoolCount > 0 ? `<span class="stat-pill warn">含 ${schoolCount} 项校级证书待决定</span>` : ''}
        </div>
      </div>
      <button type="button" class="filter-btn" id="btn-theme">切换暗色 / 亮色</button>
    </section>

    <div class="controls">
      <div class="filter-bar" id="filter-bar">
        <button type="button" class="filter-btn active" data-filter="all">全部 (${safeAwards.length})</button>
        <button type="button" class="filter-btn" data-filter="national">国家级</button>
        <button type="button" class="filter-btn" data-filter="provincial">省级 / 区域</button>
        ${categories.map((cat) => `<button type="button" class="filter-btn" data-filter="cat:${escapeHtml(cat)}">${escapeHtml(cat)}</button>`).join('')}
        ${schoolCount > 0 ? `<button type="button" class="filter-btn" data-filter="school">仅看校级 (${schoolCount})</button>` : ''}
      </div>
      <span style="font-size:12px;color:var(--sub);">生成时间：${escapeHtml(generatedAt)}</span>
    </div>

    <main class="award-grid" id="award-grid">
      ${cardsHtml}
    </main>
  </div>

  <dialog class="lb" id="lightbox" aria-label="脱敏证书高清灯箱">
    <div class="lb-shell">
      <div class="lb-bar">
        <div>
          <h2 class="lb-title" id="lb-title"></h2>
          <div class="lb-meta" id="lb-meta"></div>
        </div>
        <div class="lb-controls">
          <button type="button" class="lb-btn" id="lb-prev">← 上一张</button>
          <button type="button" class="lb-btn" id="lb-next">下一张 →</button>
          <button type="button" class="lb-btn" id="lb-zoom-out">－</button>
          <button type="button" class="lb-btn" id="lb-zoom-reset">100%</button>
          <button type="button" class="lb-btn" id="lb-zoom-in">＋</button>
          <button type="button" class="lb-btn" id="lb-close">关闭 Esc</button>
        </div>
      </div>
      <div class="lb-stage" id="lb-stage">
        <img id="lb-img" alt="脱敏证书高清大图" />
      </div>
    </div>
  </dialog>

  <script>
    const PREVIEW = ${safeJsonForScript(payload)};
    const dialog = document.getElementById('lightbox');
    const lbImg = document.getElementById('lb-img');
    const lbTitle = document.getElementById('lb-title');
    const lbMeta = document.getElementById('lb-meta');
    const lbStage = document.getElementById('lb-stage');
    const lbZoomReset = document.getElementById('lb-zoom-reset');

    let curIdx = 0;
    let scale = 1;
    let tx = 0;
    let ty = 0;
    let dragging = false;
    let startX = 0;
    let startY = 0;

    function applyTransform() {
      lbImg.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + scale + ')';
      lbZoomReset.textContent = Math.round(scale * 100) + '%';
    }

    function openLightbox(idx) {
      if (!PREVIEW.certs.length) return;
      curIdx = ((idx % PREVIEW.certs.length) + PREVIEW.certs.length) % PREVIEW.certs.length;
      const c = PREVIEW.certs[curIdx];
      scale = 1; tx = 0; ty = 0;
      lbImg.src = c.fullDataUrl;
      lbImg.alt = c.awardTitle + '（已脱敏）';
      lbTitle.textContent = c.awardTitle + ' · ' + c.certLabel;
      lbMeta.textContent =
        (curIdx + 1) + '/' + PREVIEW.certs.length +
        ' · ' + c.width + '×' + c.height +
        ' · ' + (c.bytes / 1024).toFixed(1) + ' KB' +
        ' · SHA-256 ' + c.sha256Short +
        ' · ' + (c.verifyStatus === 'pass' ? '二次 OCR 零残留' : '待复核');
      applyTransform();
      if (!dialog.open) dialog.showModal();
    }

    document.querySelectorAll('[data-open-idx]').forEach((btn) => {
      btn.addEventListener('click', () => openLightbox(Number(btn.getAttribute('data-open-idx'))));
    });

    document.getElementById('lb-prev').addEventListener('click', () => openLightbox(curIdx - 1));
    document.getElementById('lb-next').addEventListener('click', () => openLightbox(curIdx + 1));
    document.getElementById('lb-zoom-in').addEventListener('click', () => { scale = Math.min(3.5, scale + 0.35); applyTransform(); });
    document.getElementById('lb-zoom-out').addEventListener('click', () => { scale = Math.max(0.5, scale - 0.35); if (scale <= 1) { tx = 0; ty = 0; } applyTransform(); });
    lbZoomReset.addEventListener('click', () => { scale = 1; tx = 0; ty = 0; applyTransform(); });
    document.getElementById('lb-close').addEventListener('click', () => dialog.close());

    lbStage.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      scale = Math.max(0.5, Math.min(3.5, scale + (ev.deltaY < 0 ? 0.2 : -0.2)));
      if (scale <= 1) { tx = 0; ty = 0; }
      applyTransform();
    }, { passive: false });

    lbStage.addEventListener('dblclick', () => {
      if (scale > 1.05) { scale = 1; tx = 0; ty = 0; } else { scale = 2.2; }
      applyTransform();
    });

    lbStage.addEventListener('pointerdown', (ev) => {
      if (ev.target === lbStage) { dialog.close(); return; }
      dragging = true;
      startX = ev.clientX - tx;
      startY = ev.clientY - ty;
      lbStage.classList.add('dragging');
      lbStage.setPointerCapture(ev.pointerId);
    });
    lbStage.addEventListener('pointermove', (ev) => {
      if (!dragging) return;
      tx = ev.clientX - startX;
      ty = ev.clientY - startY;
      applyTransform();
    });
    lbStage.addEventListener('pointerup', () => { dragging = false; lbStage.classList.remove('dragging'); });

    window.addEventListener('keydown', (ev) => {
      if (!dialog.open) return;
      if (ev.key === 'ArrowLeft') openLightbox(curIdx - 1);
      else if (ev.key === 'ArrowRight') openLightbox(curIdx + 1);
      else if (ev.key === '+' || ev.key === '=') { scale = Math.min(3.5, scale + 0.35); applyTransform(); }
      else if (ev.key === '-') { scale = Math.max(0.5, scale - 0.35); applyTransform(); }
      else if (ev.key === '0') { scale = 1; tx = 0; ty = 0; applyTransform(); }
    });

    document.getElementById('filter-bar').addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-filter]');
      if (!btn) return;
      const filter = btn.getAttribute('data-filter');
      document.querySelectorAll('#filter-bar [data-filter]').forEach((b) => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.award-card').forEach((card) => {
        const lvl = card.getAttribute('data-level');
        const cat = card.getAttribute('data-category');
        const isSch = card.getAttribute('data-school') === '1';
        let show = true;
        if (filter === 'national') show = lvl === 'national';
        else if (filter === 'provincial') show = lvl === 'provincial' || lvl === 'regional';
        else if (filter === 'school') show = isSch;
        else if (filter.startsWith('cat:')) show = cat === filter.slice(4);
        card.classList.toggle('hidden', !show);
      });
    });

    document.getElementById('btn-theme').addEventListener('click', () => {
      document.documentElement.classList.toggle('dark');
    });
  </script>
</body>
</html>
`;

  return { html, textCorpusForLeakCheck };
}

export async function main() {
  ensureTmpGitignored();
  const { values } = parseArgs({
    options: {
      'base-dir': { type: 'string' },
    },
  });

  const baseDir = values['base-dir']
    ? path.resolve(repoRoot, values['base-dir'])
    : defaultBaseDir;

  const catalog = await readJsonSafe(path.join(baseDir, 'catalog.json'), null);
  const manifest = await readJsonSafe(path.join(baseDir, 'dist/manifest.json'), null);
  const verifyReport = await readJsonSafe(path.join(baseDir, 'dist/verify-report.json'), null);
  const masksMap = await loadMasks(baseDir);

  if (!manifest || !Object.keys(manifest.items || {}).length) {
    throw new Error(`未找到有效的脱敏成品清单：${path.join(baseDir, 'dist/manifest.json')}`);
  }

  const generatedAt = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const { awards, certRecords } = buildAwardAndCertModel({
    catalog,
    masksMap,
    manifest,
    verifyReport,
  });

  const reviewDir = path.join(baseDir, 'review');
  await fs.mkdir(reviewDir, { recursive: true });

  const localReviewHtml = renderLocalReviewHtml({ certRecords, verifyReport, generatedAt });
  const localReviewPath = path.join(reviewDir, 'index.html');
  await fs.writeFile(localReviewPath, localReviewHtml, 'utf8');

  const { html: previewHtml, textCorpusForLeakCheck } = await renderRedactedPreviewHtml({
    baseDir,
    awards,
    certRecords,
    verifyReport,
    generatedAt,
  });

  // 生成 redacted-preview.html 前做零敏感词硬防线扫描（绝不把任何敏感词带进可发布预览页）
  const piiKeywords = await loadPiiKeywords(baseDir);
  const normCorpus = normalizeTextForLeakCheck(textCorpusForLeakCheck);
  const leakedLines = [];
  for (const kw of piiKeywords) {
    if (normCorpus.includes(kw.norm)) {
      leakedLines.push(kw.lineNumber);
    }
  }
  if (leakedLines.length > 0) {
    throw new Error(
      `隐私防线拦截：redacted-preview.html 文本元信息命中 pii-keywords.local.txt 行号 ${leakedLines.join(',')}，已拒绝写出！请先清理 catalog.json 中的敏感信息。`
    );
  }
  if (previewHtml.includes('../work/')) {
    throw new Error('隐私防线拦截：redacted-preview.html 意外包含原图路径引用，已拒绝写出！');
  }

  const previewPath = path.join(reviewDir, 'redacted-preview.html');
  await fs.writeFile(previewPath, previewHtml, 'utf8');

  console.log(`[review] 本地离线审核页已生成：${localReviewPath}`);
  console.log(
    `[review] 单文件脱敏预览页已生成：${previewPath} (${(Buffer.byteLength(previewHtml, 'utf8') / 1024).toFixed(1)} KB, ${certRecords.length} 张成品, 敏感词扫描=0命中)`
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
