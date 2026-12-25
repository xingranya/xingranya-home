import React from 'react';
import { MapPin } from 'lucide-react';
import type { RecordItem } from '../../types';
import { formatDateTime } from '../../lib/date';
import { RecordMedia } from './RecordMedia';
import { MarkdownRenderer } from '../markdown/MarkdownRenderer';
import { siteConfig } from '../../content';

export const RecordCard: React.FC<{
  record: RecordItem;
}> = ({ record }) => {
  const avatarSrc =
    !siteConfig.author.avatar || siteConfig.author.avatar === '/avatar.webp'
      ? '/avatar-256.webp'
      : siteConfig.author.avatar;
  return (
    <article className="paper-card p-3.5 sm:p-4">
      <div className="flex gap-3">
        <img
          src={avatarSrc}
          alt={`${siteConfig.author.name} 的头像`}
          width={40}
          height={40}
          decoding="async"
          className="mt-0.5 h-9 w-9 shrink-0 rounded-md border border-[var(--border-paper)] object-cover sm:h-10 sm:w-10"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-4 text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500">
            <div className="flex items-center gap-2">
              <span className="font-sans font-medium text-slate-800 dark:text-slate-100">{record.author || siteConfig.author.name}</span>
            </div>
            <div className="flex items-center gap-2">
              <time dateTime={String(record.createTime)}>{formatDateTime(record.createTime)}</time>
            </div>
          </div>
          <div className="mt-2 text-sm leading-relaxed text-slate-800 dark:text-slate-200 [&>article>p]:my-1.5 [&>article>p]:leading-relaxed [&>article]:max-w-none">
            <MarkdownRenderer content={record.content} />
          </div>
          <RecordMedia media={record.media} />
          {record.location && (
            <div className="mt-2.5 flex min-w-0 items-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--sakura-accent)]" />
              <span className="truncate">{record.location}</span>
            </div>
          )}
        </div>
      </div>
    </article>
  );
};
