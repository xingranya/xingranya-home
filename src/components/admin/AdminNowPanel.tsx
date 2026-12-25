import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { NowData, NowFocusItem, NowToolGroup } from '../../types';
import { getAdminPostHeaders, setAdminCsrfToken } from '../../lib/admin-store';
import { useToast } from './AdminToast';

function isHttpsOrEmpty(raw?: string): boolean {
  if (!raw || !raw.trim()) return true;
  try {
    return new URL(raw.trim()).protocol === 'https:';
  } catch {
    return false;
  }
}

export const AdminNowPanel: React.FC = () => {
  const { success, error } = useToast();
  const [data, setData] = useState<NowData | null>(null);
  const [snapshot, setSnapshot] = useState<string | null>(null);
  const [originalRaw, setOriginalRaw] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadNow = useCallback(async () => {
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
          home?: { now?: NowData };
        };
      };
      if (payload.data?.csrfToken) setAdminCsrfToken(payload.data.csrfToken);
      if (!response.ok || !payload.success || !payload.data?.home?.now) {
        throw new Error(payload.error || '读取 now.json 失败。');
      }
      const next = payload.data.home.now;
      setData(next);
      setSnapshot(payload.data.storeSnapshots?.now ?? null);
      setOriginalRaw(JSON.stringify(next));
    } catch (err) {
      error(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [error]);

  useEffect(() => {
    void loadNow();
  }, [loadNow]);

  const isDirty = Boolean(data && JSON.stringify(data) !== originalRaw);

  const moveFocus = (idx: number, direction: -1 | 1) => {
    setData((prev) => {
      if (!prev) return prev;
      const target = idx + direction;
      if (target < 0 || target >= prev.focus.length) return prev;
      const focus = [...prev.focus];
      const temp = focus[idx];
      focus[idx] = focus[target];
      focus[target] = temp;
      return { ...prev, focus };
    });
  };

  const handleSave = async () => {
    if (!data || saving) return;
    for (const [idx, item] of data.focus.entries()) {
      if (!item.title.trim()) {
        error(`第 ${idx + 1} 项专注内容缺少标题`);
        return;
      }
    }
    for (const [gIdx, group] of data.tools.entries()) {
      if (!group.category.trim()) {
        error(`第 ${gIdx + 1} 个工具分组缺少名称`);
        return;
      }
      for (const [tIdx, tool] of group.items.entries()) {
        if (!tool.name.trim()) {
          error(`工具分组「${group.category}」第 ${tIdx + 1} 项缺少名称`);
          return;
        }
        if (!isHttpsOrEmpty(tool.url)) {
          error(`工具「${tool.name}」链接仅允许 https://`);
          return;
        }
      }
    }
    setSaving(true);
    try {
      const response = await fetch('/admin/api/store', {
        method: 'POST',
        headers: getAdminPostHeaders(),
        body: JSON.stringify({ key: 'now', value: data, snapshot }),
      });
      const payload = (await response.json()) as {
        success?: boolean;
        error?: string;
        data?: { snapshot: string | null };
      };
      if (!response.ok || !payload.success) {
        throw new Error(payload.error || '保存 now.json 失败。');
      }
      setSnapshot(payload.data?.snapshot ?? null);
      setOriginalRaw(JSON.stringify(data));
      success('now.json 已保存并生成备份快照。');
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
        <span>正在读取 now.json…</span>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="admin-card p-6 text-xs text-slate-500 flex items-center justify-between">
        <span>未能读取近况数据。</span>
        <button type="button" onClick={() => void loadNow()} className="admin-btn admin-btn-secondary admin-btn-sm">
          重试
        </button>
      </div>
    );
  }

  return (
    <div className="admin-card">
      <div className="admin-card-header flex-wrap gap-2">
        <h3>
          <Sparkles className="w-4 h-4 text-sakura-600" />
          <span>近况与工具（now.json）</span>
        </h3>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadNow()}
            className="admin-btn admin-btn-secondary admin-btn-sm"
            disabled={saving}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>重载</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving || !isDirty}
            className="admin-btn admin-btn-primary admin-btn-sm disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>保存 now.json</span>
          </button>
        </div>
      </div>

      <div className="p-5 space-y-6 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
          <div className="sm:col-span-2 admin-input-group">
            <label className="admin-label">顶部导语</label>
            <input
              type="text"
              value={data.intro || ''}
              onChange={(e) => setData({ ...data, intro: e.target.value })}
              className="admin-input"
            />
          </div>
        </div>

        <div className="space-y-3 pt-4 border-t border-[var(--admin-border)]">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-slate-800 dark:text-slate-200">
              当前专注（{data.focus.length}）
            </h4>
            <button
              type="button"
              onClick={() => {
                const nextItem: NowFocusItem = { title: '', detail: '' };
                setData({ ...data, focus: [...data.focus, nextItem] });
              }}
              className="admin-btn admin-btn-secondary admin-btn-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>添加条目</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {data.focus.map((item, idx) => (
              <div
                key={idx}
                className="p-3 rounded border border-[var(--admin-border)] bg-[var(--admin-surface-subtle)] grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
              >
                <input
                  type="text"
                  value={item.title}
                  onChange={(e) => {
                    const focus = data.focus.map((f, i) =>
                      i === idx ? { ...f, title: e.target.value } : f,
                    );
                    setData({ ...data, focus });
                  }}
                  placeholder="标题 *"
                  className="admin-input sm:col-span-4"
                />
                <input
                  type="text"
                  value={item.detail}
                  onChange={(e) => {
                    const focus = data.focus.map((f, i) =>
                      i === idx ? { ...f, detail: e.target.value } : f,
                    );
                    setData({ ...data, focus });
                  }}
                  placeholder="说明"
                  className="admin-input sm:col-span-6"
                />
                <div className="sm:col-span-2 flex items-center justify-end gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveFocus(idx, -1)}
                    className="p-1 text-slate-500 disabled:opacity-30"
                    title="上移"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === data.focus.length - 1}
                    onClick={() => moveFocus(idx, 1)}
                    className="p-1 text-slate-500 disabled:opacity-30"
                    title="下移"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setData({ ...data, focus: data.focus.filter((_, i) => i !== idx) })
                    }
                    className="p-1 text-slate-400 hover:text-red-500"
                    title="删除"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-3 pt-4 border-t border-[var(--admin-border)]">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-slate-800 dark:text-slate-200">
              常用工具与环境（{data.tools.length} 组）
            </h4>
            <button
              type="button"
              onClick={() => {
                const nextGroup: NowToolGroup = { category: '新分组', items: [{ name: '', desc: '' }] };
                setData({ ...data, tools: [...data.tools, nextGroup] });
              }}
              className="admin-btn admin-btn-secondary admin-btn-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>添加分组</span>
            </button>
          </div>

          <div className="space-y-3">
            {data.tools.map((group, gIdx) => (
              <div
                key={gIdx}
                className="p-4 rounded border border-[var(--admin-border)] bg-[var(--admin-surface-subtle)] space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={group.category}
                    onChange={(e) => {
                      const tools = data.tools.map((g, i) =>
                        i === gIdx ? { ...g, category: e.target.value } : g,
                      );
                      setData({ ...data, tools });
                    }}
                    placeholder="分组名称 *"
                    className="admin-input font-semibold max-w-xs"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const tools = data.tools.map((g, i) =>
                          i === gIdx ? { ...g, items: [...g.items, { name: '', desc: '', url: '' }] } : g,
                        );
                        setData({ ...data, tools });
                      }}
                      className="text-sakura-700 dark:text-sakura-300 hover:underline inline-flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span>添加工具</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setData({ ...data, tools: data.tools.filter((_, i) => i !== gIdx) })
                      }
                      className="p-1 text-slate-400 hover:text-red-500"
                      title="删除分组"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {group.items.map((tool, tIdx) => (
                    <div key={tIdx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={tool.name}
                        onChange={(e) => {
                          const tools = data.tools.map((g, i) =>
                            i === gIdx
                              ? {
                                  ...g,
                                  items: g.items.map((t, j) =>
                                    j === tIdx ? { ...t, name: e.target.value } : t,
                                  ),
                                }
                              : g,
                          );
                          setData({ ...data, tools });
                        }}
                        placeholder="名称 *"
                        className="admin-input sm:col-span-3"
                      />
                      <input
                        type="text"
                        value={tool.desc || ''}
                        onChange={(e) => {
                          const tools = data.tools.map((g, i) =>
                            i === gIdx
                              ? {
                                  ...g,
                                  items: g.items.map((t, j) =>
                                    j === tIdx ? { ...t, desc: e.target.value } : t,
                                  ),
                                }
                              : g,
                          );
                          setData({ ...data, tools });
                        }}
                        placeholder="简短说明"
                        className="admin-input sm:col-span-4"
                      />
                      <input
                        type="url"
                        value={tool.url || ''}
                        onChange={(e) => {
                          const tools = data.tools.map((g, i) =>
                            i === gIdx
                              ? {
                                  ...g,
                                  items: g.items.map((t, j) =>
                                    j === tIdx ? { ...t, url: e.target.value } : t,
                                  ),
                                }
                              : g,
                          );
                          setData({ ...data, tools });
                        }}
                        placeholder="可选 https:// 链接"
                        className="admin-input font-mono sm:col-span-4"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const tools = data.tools.map((g, i) =>
                            i === gIdx
                              ? { ...g, items: g.items.filter((_, j) => j !== tIdx) }
                              : g,
                          );
                          setData({ ...data, tools });
                        }}
                        className="sm:col-span-1 flex justify-end sm:justify-center p-1 text-slate-400 hover:text-red-500"
                        title="删除工具"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
