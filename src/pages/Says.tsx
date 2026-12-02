import React, { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Container } from '../components/layout/Container';
import { PageShell } from '../components/layout/PageShell';
import { RecordCard } from '../components/says/RecordCard';
import { useStaticRecords } from '../hooks/useStaticRecords';
import { siteConfig } from '../content';

export const Says: React.FC = () => {
  const { records } = useStaticRecords();
  const saysPage = siteConfig.saysPage;
  const pageSize = saysPage?.pageSize || 6;
  const title = saysPage?.title || '我的动态';
  const subtitle = saysPage?.subtitle || '把灵感、日常与正在发生的事情，留在时间线上。';

  const [page, setPage] = useState(1);
  const visibleRecords = useMemo(() => records.slice(0, page * pageSize), [page, records, pageSize]);

  return (
    <PageShell>
      <Container size="narrow">
        {/* 顶部标题区 */}
        <header className="mb-6 pb-5 sm:mb-10 sm:pb-6 border-b border-[var(--border-paper)] text-center">
          <h1 className="font-serif text-2xl sm:text-4xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-2 font-sans max-w-md mx-auto">
              {subtitle}
            </p>
          )}
        </header>
        <div className="space-y-3.5">
          {visibleRecords.map((record) => (
            <RecordCard key={record.id} record={record} />
          ))}
        </div>
        {visibleRecords.length === 0 && (
          <div className="paper-card py-12 text-center text-xs font-mono text-slate-400">
            暂时还没有动态。
          </div>
        )}
        {visibleRecords.length < records.length && (
          <button
            type="button"
            onClick={() => setPage((value) => value + 1)}
            className="mx-auto mt-7 flex min-h-9 items-center gap-2 rounded-md bg-[var(--card-paper)] border border-[var(--border-paper)] px-4 py-2 text-xs font-sans text-slate-600 hover:text-[var(--sakura-accent)] hover:border-[var(--sakura-accent)] dark:text-slate-300 transition-colors duration-200 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" /> 加载更多动态
          </button>
        )}
      </Container>
    </PageShell>
  );
};

