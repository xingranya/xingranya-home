import React, { useState } from 'react';
import { BookOpen, ExternalLink, Film, ImageOff, Music2, Play, VideoOff } from 'lucide-react';
import type { RecordContentBlock } from '../../types';
import { MediaLightbox } from './MediaLightbox';

interface MediaImageProps {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  className: string;
  fallbackClassName?: string;
  fallbackIcon?: React.ReactNode;
}

const MediaImage: React.FC<MediaImageProps> = ({
  src,
  alt,
  width,
  height,
  className,
  fallbackClassName = '',
  fallbackIcon,
}) => {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span
        className={`flex flex-col items-center justify-center gap-1 bg-sakura-50/45 dark:bg-white/[0.04] text-slate-500 dark:text-slate-400 ${fallbackClassName || className}`}
        role="img"
        aria-label={alt || '媒体加载失败'}
      >
        {fallbackIcon || <ImageOff className="h-4 w-4 opacity-75" aria-hidden="true" />}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      width={width}
      height={height}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

const RecordVideo: React.FC<{ src: string; poster?: string }> = ({ src, poster }) => {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="flex max-w-[480px] items-center gap-2 rounded-md border border-[var(--border-paper)] bg-[var(--card-paper)] px-3 py-2.5 text-xs text-slate-500 dark:text-slate-400">
        <VideoOff className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>视频暂时无法播放</span>
      </div>
    );
  }
  return (
    <video
      controls
      muted
      preload="metadata"
      poster={poster}
      src={src}
      onError={() => setFailed(true)}
      className="max-h-[360px] w-full max-w-[480px] rounded-md bg-slate-950"
    />
  );
};

export const RecordMedia: React.FC<{ media?: RecordContentBlock[] }> = ({ media = [] }) => {
  const [lightbox, setLightbox] = useState<number | null>(null);
  const images = media.filter((item): item is Extract<RecordContentBlock, { type: 'image' }> => item.type === 'image');
  if (!media.length) return null;

  return (
    <div className="mt-2.5 space-y-2.5">
      {images.length > 0 && (
        <div
          className={
            images.length === 1
              ? 'max-w-[340px] sm:max-w-[420px]'
              : images.length === 2 || images.length === 4
              ? 'grid max-w-[320px] sm:max-w-[380px] grid-cols-2 gap-2'
              : 'grid max-w-[360px] sm:max-w-[440px] grid-cols-3 gap-2'
          }
        >
          {images.slice(0, 9).map((image, index) => (
            <button
              key={image.url + index}
              type="button"
              className={
                'group relative overflow-hidden rounded-md cursor-zoom-in border border-[var(--border-paper)] transition-opacity hover:opacity-90 ' +
                (images.length === 1 ? 'inline-block min-h-[120px] min-w-[160px] max-h-[300px] max-w-full' : 'aspect-square')
              }
              onClick={() => setLightbox(index)}
              aria-label={image.alt || '查看图片'}
            >
              <MediaImage
                src={image.thumbnail || image.url}
                alt={image.alt || ''}
                width={image.width}
                height={image.height}
                className={
                  'h-full w-full object-cover ' +
                  (images.length === 1 ? 'max-h-[300px] max-w-full' : '')
                }
                fallbackClassName="flex h-full w-full min-h-[120px] items-center justify-center"
              />
              {index === 8 && images.length > 9 && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-lg font-mono text-white">
                  +{images.length - 9}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
      {media.filter((item) => item.type !== 'image').map((item, index) => {
        if (item.type === 'video') {
          return <RecordVideo key={'video' + index} poster={item.thumbnail} src={item.url} />;
        }
        if (item.type === 'link') {
          return (
            <a
              key={'link' + index}
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="flex max-w-[460px] overflow-hidden rounded-md border border-[var(--border-paper)] bg-[var(--card-paper)] transition-colors hover:border-sakura-300 dark:hover:border-sakura-400/50"
            >
              {item.image && (
                <MediaImage
                  src={item.image}
                  alt=""
                  className="h-20 w-20 shrink-0 object-cover sm:h-24 sm:w-24"
                  fallbackClassName="h-20 w-20 shrink-0 sm:h-24 sm:w-24"
                  fallbackIcon={<ExternalLink className="h-4 w-4 opacity-70" aria-hidden="true" />}
                />
              )}
              <span className="min-w-0 p-2.5 sm:p-3">
                <span className="flex items-center gap-1 text-xs text-sakura-700 dark:text-[var(--sakura-accent)]">
                  <ExternalLink className="h-3 w-3" /> 外部链接
                </span>
                <strong className="mt-0.5 block truncate text-sm text-slate-800 dark:text-slate-100">
                  {item.title || item.url}
                </strong>
                {item.description && (
                  <span className="mt-0.5 block line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                    {item.description}
                  </span>
                )}
              </span>
            </a>
          );
        }
        if (item.type === 'music') {
          return (
            <a
              key={'music' + index}
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="flex max-w-[460px] items-center gap-2.5 rounded-md border border-[var(--border-paper)] bg-[var(--card-paper)] p-2.5 transition-colors hover:border-sakura-300 dark:hover:border-sakura-400/50"
            >
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-[var(--sakura-wash)]">
                {item.cover ? (
                  <MediaImage
                    src={item.cover}
                    alt=""
                    className="h-full w-full object-cover"
                    fallbackIcon={<Music2 className="h-4 w-4 text-sakura-700 dark:text-[var(--sakura-accent)]" />}
                  />
                ) : (
                  <Music2 className="h-4 w-4 text-sakura-700 dark:text-[var(--sakura-accent)]" />
                )}
              </div>
              <span className="min-w-0">
                <strong className="block truncate text-sm dark:text-slate-100">{item.title}</strong>
                <span className="text-xs text-slate-500 dark:text-slate-400">{item.artist || '音乐'}</span>
              </span>
              <Play className="ml-auto h-4 w-4 text-sakura-700 dark:text-[var(--sakura-accent)]" />
            </a>
          );
        }
        const Icon = item.type === 'douban-book' ? BookOpen : Film;
        return (
          <a
            key={item.type + index}
            href={item.url}
            target="_blank"
            rel="noreferrer"
            className="flex max-w-[460px] items-center gap-2.5 rounded-md border border-[var(--border-paper)] bg-[var(--card-paper)] p-2.5 transition-colors hover:border-sakura-300 dark:hover:border-sakura-400/50"
          >
            {item.cover ? (
              <MediaImage
                src={item.cover}
                alt=""
                className="h-16 w-12 shrink-0 rounded-md object-cover"
                fallbackClassName="h-16 w-12 shrink-0 rounded-md"
                fallbackIcon={<Icon className="h-4 w-4 text-sakura-700 dark:text-[var(--sakura-accent)]" />}
              />
            ) : (
              <Icon className="h-4 w-4 shrink-0 text-sakura-700 dark:text-[var(--sakura-accent)]" />
            )}
            <span className="min-w-0">
              <span className="text-[10px] text-sakura-700 dark:text-[var(--sakura-accent)]">
                {item.type === 'douban-book' ? '豆瓣读书' : '豆瓣电影'}
              </span>
              <strong className="block text-sm dark:text-slate-100">{item.title}</strong>
              <span className="text-xs text-slate-500 dark:text-slate-400">{item.description}</span>
            </span>
          </a>
        );
      })}
      {lightbox !== null && <MediaLightbox images={images} index={lightbox} onClose={() => setLightbox(null)} onChange={setLightbox} />}
    </div>
  );
};
