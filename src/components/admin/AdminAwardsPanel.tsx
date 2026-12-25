import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Award,
  ImageOff,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import type { AwardCertificate, AwardItem, AwardsData } from '../../types';
import { getAdminPostHeaders, setAdminCsrfToken } from '../../lib/admin-store';
import { useToast } from './AdminToast';

const LEVEL_OPTIONS = [
  { value: 'national', label: '国家级' },
  { value: 'provincial', label: '省级' },
  { value: 'regional', label: '区域/市级' },
  { value: 'school', label: '校级' },
  { value: 'other', label: '认证/其他' },
];

const CATEGORY_PRESETS = ['学科与科创竞赛', '知识产权与软件著作权', '专业技能认证'];

function isHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const CertThumbPreview: React.FC<{ url: string; alt: string }> = ({ url, alt }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [url]);

  if (!isHttpsUrl(url) || failed) {
    return (
      <div className="w-20 h-14 shrink-0 rounded border border-[var(--admin-border)] bg-[var(--admin-surface-subtle)] flex items-center justify-center text-slate-400">
        <ImageOff className="w-4 h-4" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={url}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className="w-20 h-14 shrink-0 rounded border border-[var(--admin-border)] object-cover bg-[var(--admin-surface-subtle)]"
    />
  );
};

export const AdminAwardsPanel: React.FC = () => {
  const { success, error } = useToast();
  const [data, setData] = useState<AwardsData | null>(null);
  const [snapshot, setSnapshot] = useState<string | null>(null);
  const [originalRaw, setOriginalRaw] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadAwards = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/admin/api/bootstrap');
      const token = response.headers.get('X-Admin-Token');
      if (token) setAdminCsrfToken(token);
      const payload = (await response.json()) as {
        success?: boolean;
        error?: string;
        data?: {
          csrfToken?: string;
          storeSnapshots?: Record<string, string | null>;
          home?: { awards?: AwardsData };
        };
      };
      if (payload.data?.csrfToken) setAdminCsrfToken(payload.data.csrfToken);
      if (!response.ok || !payload.success || !payload.data?.home?.awards) {
        throw new Error(payload.error || '读取 awards.json 失败。');
      }
      const next = payload.data.home.awards;
      setData(next);
      setSnapshot(payload.data.storeSnapshots?.awards ?? null);
      setOriginalRaw(JSON.stringify(next));
    } catch (err) {
      error(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [error]);

  useEffect(() => {
    void loadAwards();
  }, [loadAwards]);

  const isDirty = Boolean(data && JSON.stringify(data) !== originalRaw);

  const updateItem = (idx: number, patch: Partial<AwardItem>) => {
    setData((prev) => {
      if (!prev) return prev;
      const items = prev.items.map((item, i) => (i === idx ? { ...item, ...patch } : item));
      return { ...prev, items };
    });
  };

  const moveItem = (idx: number, direction: -1 | 1) => {
    setData((prev) => {
      if (!prev) return prev;
      const target = idx + direction;
      if (target < 0 || target >= prev.items.length) return prev;
      const items = [...prev.items];
      const temp = items[idx];
      items[idx] = items[target];
      items[target] = temp;
      return { ...prev, items };
    });
  };

  const addItem = () => {
    const year = new Date().getFullYear();
    const newItem: AwardItem = {
      id: `award-${Date.now()}`,
      year,
      date: `${year}-01`,
      title: '',
      competition: '',
      track: '',
      level: 'provincial',
      levelLabel: '省级二等奖',
      featured: false,
      isSchoolLevel: false,
      category: '学科与科创竞赛',
      certificates: [],
    };
    setData((prev) => (prev ? { ...prev, items: [newItem, ...prev.items] } : prev));
  };

  const removeItem = (idx: number) => {
    if (!window.confirm('确认删除该条荣誉记录？保存后写入 awards.json。')) return;
    setData((prev) => (prev ? { ...prev, items: prev.items.filter((_, i) => i !== idx) } : prev));
  };

  const updateCert = (itemIdx: number, certIdx: number, patch: Partial<AwardCertificate>) => {
    setData((prev) => {
      if (!prev) return prev;
      const items = prev.items.map((item, i) => {
        if (i !== itemIdx) return item;
        const certificates = item.certificates.map((cert, j) =>
          j === certIdx ? { ...cert, ...patch } : cert,
        );
        return { ...item, certificates };
      });
      return { ...prev, items };
    });
  };

  const addCert = (itemIdx: number) => {
    const newCert: AwardCertificate = {
      label: '获奖证书',
      thumb: 'https://',
      full: 'https://',
      width: 1600,
      height: 1131,
      alt: '',
    };
    setData((prev) => {
      if (!prev) return prev;
      const items = prev.items.map((item, i) =>
        i === itemIdx ? { ...item, certificates: [...item.certificates, newCert] } : item,
      );
      return { ...prev, items };
    });
  };

  const removeCert = (itemIdx: number, certIdx: number) => {
    setData((prev) => {
      if (!prev) return prev;
      const items = prev.items.map((item, i) =>
        i === itemIdx
          ? { ...item, certificates: item.certificates.filter((_, j) => j !== certIdx) }
          : item,
      );
      return { ...prev, items };
    });
  };

  const validateBeforeSave = (payload: AwardsData): string | null => {
    const seen = new Set<string>();
    for (const [idx, item] of payload.items.entries()) {
      const id = item.id.trim();
      if (!id) return `第 ${idx + 1} 项缺少 ID`;
      if (seen.has(id)) return `存在重复的奖项 ID：${id}`;
      seen.add(id);
      if (!item.title.trim()) return `奖项 ${id} 缺少标题`;
      if (!Number.isInteger(item.year) || item.year < 1900 || item.year > 2100) {
        return `奖项 ${id} 的年份无效`;
      }
      if (!item.levelLabel.trim()) return `奖项 ${id} 缺少等级名称`;
      for (const [cIdx, cert] of item.certificates.entries()) {
        if (!cert.label.trim() || !cert.alt.trim()) {
          return `奖项 ${id} 证书 ${cIdx + 1} 缺少名称或 alt 描述`;
        }
        if (!isHttpsUrl(cert.thumb) || !isHttpsUrl(cert.full)) {
          return `奖项 ${id} 证书 ${cIdx + 1} 图片地址必须为 https://`;
        }
        if (!Number.isInteger(cert.width) || cert.width <= 0 || !Number.isInteger(cert.height) || cert.height <= 0) {
          return `奖项 ${id} 证书 ${cIdx + 1} 宽高必须是正整数`;
        }
      }
    }
    return null;
  };

  const handleSave = async () => {
    if (!data || saving) return;
    const problem = validateBeforeSave(data);
    if (problem) {
      error(problem);
      return;
    }
    setSaving(true);
    try {
      const response = await fetch('/admin/api/store', {
        method: 'POST',
        headers: getAdminPostHeaders(),
        body: JSON.stringify({ key: 'awards', value: data, snapshot }),
      });
      const payload = (await response.json()) as {
        success?: boolean;
        error?: string;
        data?: { snapshot: string | null };
      };
      if (!response.ok || !payload.success) {
        throw new Error(payload.error || '保存 awards.json 失败。');
      }
      setSnapshot(payload.data?.snapshot ?? null);
      setOriginalRaw(JSON.stringify(data));
      success('awards.json 已保存并生成备份快照。');
    } catch (err) {
      error(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="admin-card p-8 flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-sakura-600" />
        <span>正在读取 awards.json…</span>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="admin-card p-6 text-xs text-slate-500 flex items-center justify-between">
        <span>未能读取荣誉奖项数据。</span>
        <button type="button" onClick={() => void loadAwards()} className="admin-btn admin-btn-secondary admin-btn-sm">
          重试
        </button>
      </div>
    );
  }

  return (
    <div className="admin-card">
      <div className="admin-card-header flex-wrap gap-2">
        <h3>
          <Award className="w-4 h-4 text-sakura-600" />
          <span>荣誉奖项（awards.json · {data.items.length} 项）</span>
        </h3>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAwards()}
            className="admin-btn admin-btn-secondary admin-btn-sm"
            disabled={saving}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>重载</span>
          </button>
          <button
            type="button"
            onClick={addItem}
            className="admin-btn admin-btn-secondary admin-btn-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>新增奖项</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving || !isDirty}
            className="admin-btn admin-btn-primary admin-btn-sm disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>保存 awards.json</span>
          </button>
        </div>
      </div>

      <div className="p-5 space-y-5 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div className="admin-input-group">
            <label className="admin-label">更新时间 (updatedAt)</label>
            <input
              type="text"
              value={data.updatedAt}
              onChange={(e) => setData({ ...data, updatedAt: e.target.value })}
              className="admin-input font-mono"
              placeholder="2026-12-25"
            />
          </div>
          <div className="sm:col-span-2 flex items-center justify-end gap-3 text-[11px] font-mono text-slate-500">
            <span>精选 {data.items.filter((i) => i.featured).length} 项</span>
            <span>·</span>
            <span>证书 {data.items.reduce((sum, i) => sum + i.certificates.length, 0)} 张</span>
          </div>
        </div>

        <datalist id="award-category-presets">
          {CATEGORY_PRESETS.map((preset) => (
            <option key={preset} value={preset} />
          ))}
        </datalist>

        <div className="space-y-4">
          {data.items.map((item, idx) => (
            <div
              key={`${item.id}-${idx}`}
              className="p-4 rounded border border-[var(--admin-border)] bg-[var(--admin-surface-subtle)] space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--admin-border)]">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono text-[11px] text-slate-500">#{idx + 1}</span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={item.featured}
                      onChange={(e) => updateItem(idx, { featured: e.target.checked })}
                      className="rounded text-sakura-700"
                    />
                    <span>精选展台</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={Boolean(item.isSchoolLevel)}
                      onChange={(e) => updateItem(idx, { isSchoolLevel: e.target.checked })}
                      className="rounded text-sakura-700"
                    />
                    <span>校级默认折叠</span>
                  </label>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveItem(idx, -1)}
                    className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-30"
                    title="上移"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === data.items.length - 1}
                    onClick={() => moveItem(idx, 1)}
                    className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-30"
                    title="下移"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeItem(idx)}
                    className="p-1 text-slate-400 hover:text-red-500"
                    title="删除奖项"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-4 admin-input-group">
                  <label className="admin-label">ID *</label>
                  <input
                    type="text"
                    value={item.id}
                    onChange={(e) => updateItem(idx, { id: e.target.value })}
                    className="admin-input font-mono"
                  />
                </div>
                <div className="sm:col-span-2 admin-input-group">
                  <label className="admin-label">年份 *</label>
                  <input
                    type="number"
                    value={item.year}
                    onChange={(e) => updateItem(idx, { year: Number(e.target.value) })}
                    className="admin-input font-mono"
                  />
                </div>
                <div className="sm:col-span-2 admin-input-group">
                  <label className="admin-label">年月</label>
                  <input
                    type="text"
                    value={item.date || ''}
                    onChange={(e) => updateItem(idx, { date: e.target.value })}
                    className="admin-input font-mono"
                    placeholder="2026-08"
                  />
                </div>
                <div className="sm:col-span-4 admin-input-group">
                  <label className="admin-label">分类</label>
                  <input
                    type="text"
                    list="award-category-presets"
                    value={item.category || ''}
                    onChange={(e) => updateItem(idx, { category: e.target.value })}
                    className="admin-input"
                  />
                </div>

                <div className="sm:col-span-8 admin-input-group">
                  <label className="admin-label">奖项标题 *</label>
                  <input
                    type="text"
                    value={item.title}
                    onChange={(e) => updateItem(idx, { title: e.target.value })}
                    className="admin-input"
                  />
                </div>
                <div className="sm:col-span-2 admin-input-group">
                  <label className="admin-label">级别</label>
                  <select
                    value={item.level}
                    onChange={(e) => updateItem(idx, { level: e.target.value })}
                    className="admin-select"
                  >
                    {LEVEL_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2 admin-input-group">
                  <label className="admin-label">等级标签 *</label>
                  <input
                    type="text"
                    value={item.levelLabel}
                    onChange={(e) => updateItem(idx, { levelLabel: e.target.value })}
                    className="admin-input"
                  />
                </div>

                <div className="sm:col-span-6 admin-input-group">
                  <label className="admin-label">赛事 / 颁发机构</label>
                  <input
                    type="text"
                    value={item.competition || ''}
                    onChange={(e) => updateItem(idx, { competition: e.target.value })}
                    className="admin-input"
                  />
                </div>
                <div className="sm:col-span-6 admin-input-group">
                  <label className="admin-label">赛道 / 作品说明</label>
                  <input
                    type="text"
                    value={item.track || ''}
                    onChange={(e) => updateItem(idx, { track: e.target.value })}
                    className="admin-input"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-[var(--admin-border)] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    证书图片（{item.certificates.length}）
                  </span>
                  <button
                    type="button"
                    onClick={() => addCert(idx)}
                    className="text-sakura-700 dark:text-sakura-300 hover:underline inline-flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>添加证书</span>
                  </button>
                </div>

                {item.certificates.map((cert, cIdx) => (
                  <div
                    key={cIdx}
                    className="p-3 rounded border border-[var(--admin-border)] bg-white dark:bg-[#211a28] flex flex-col sm:flex-row gap-3"
                  >
                    <CertThumbPreview url={cert.thumb} alt={cert.alt || cert.label} />
                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="text"
                        value={cert.label}
                        onChange={(e) => updateCert(idx, cIdx, { label: e.target.value })}
                        placeholder="证书名称 *"
                        className="admin-input sm:col-span-4"
                      />
                      <input
                        type="number"
                        min={1}
                        value={cert.width}
                        onChange={(e) => updateCert(idx, cIdx, { width: Number(e.target.value) })}
                        placeholder="宽 *"
                        className="admin-input font-mono sm:col-span-2"
                      />
                      <input
                        type="number"
                        min={1}
                        value={cert.height}
                        onChange={(e) => updateCert(idx, cIdx, { height: Number(e.target.value) })}
                        placeholder="高 *"
                        className="admin-input font-mono sm:col-span-2"
                      />
                      <input
                        type="text"
                        value={cert.alt}
                        onChange={(e) => updateCert(idx, cIdx, { alt: e.target.value })}
                        placeholder="Alt 描述 *"
                        className="admin-input sm:col-span-3"
                      />
                      <button
                        type="button"
                        onClick={() => removeCert(idx, cIdx)}
                        className="sm:col-span-1 flex items-center justify-center text-slate-400 hover:text-red-500"
                        title="移除证书"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="url"
                        value={cert.thumb}
                        onChange={(e) => updateCert(idx, cIdx, { thumb: e.target.value })}
                        placeholder="缩略图 HTTPS URL *"
                        className="admin-input font-mono sm:col-span-6"
                      />
                      <input
                        type="url"
                        value={cert.full}
                        onChange={(e) => updateCert(idx, cIdx, { full: e.target.value })}
                        placeholder="原图 HTTPS URL *"
                        className="admin-input font-mono sm:col-span-6"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
