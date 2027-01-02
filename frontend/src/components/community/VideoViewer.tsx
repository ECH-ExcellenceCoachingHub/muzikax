'use client';

import Link from 'next/link';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLanguage } from '../../contexts/LanguageContext';
import FeedVideo from './FeedVideo';
import { likeIfNotLiked, toggleLike } from './likePost';
import { Avatar } from './PostCard';
import { authorIdOf, type Vibe } from './types';

interface VideoViewerProps {
  /** The video posts to swipe through, in feed order */
  videos: Vibe[];
  startId: string;
  onClose: () => void;
  onChange: (vibe: Vibe) => void;
}

/**
 * Full-screen video viewer: swipe up/down between the feed's videos
 * (scroll snapping), each plays with sound while on screen. Closes with the
 * X, Escape, or the phone's back button.
 */
export default function VideoViewer({ videos, startId, onClose, onChange }: VideoViewerProps) {
  const { t } = useLanguage();
  const listRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(() => Math.max(0, videos.findIndex((v) => v.id === startId)));
  const closing = useRef(false);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Open at the tapped video
  useLayoutEffect(() => {
    const list = listRef.current;
    const start = Math.max(0, videos.findIndex((v) => v.id === startId));
    if (list) list.scrollTop = start * list.clientHeight;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Back button closes the viewer: it lives in its own history entry
  useEffect(() => {
    window.history.pushState({ mxVideoViewer: true }, '');
    const onPop = () => {
      closing.current = true;
      onCloseRef.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') window.history.back();
    };
    window.addEventListener('popstate', onPop);
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('popstate', onPop);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, []);

  const close = () => {
    if (!closing.current) window.history.back();
  };

  // Leaving for a profile: close without going back (the link navigates)
  const closeForLink = () => {
    closing.current = true;
    onCloseRef.current();
  };

  const onScroll = () => {
    const list = listRef.current;
    if (list) setIndex(Math.round(list.scrollTop / list.clientHeight));
  };

  return (
    <div
      className="fixed inset-0 z-[10000] bg-black"
      role="dialog"
      aria-modal="true"
      aria-label="Videos"
    >
      <div
        ref={listRef}
        onScroll={onScroll}
        className="h-[100dvh] overflow-y-scroll snap-y snap-mandatory overscroll-contain scrollbar-hide"
      >
        {videos.map((vibe) => (
          <section key={vibe.id} className="relative h-[100dvh] snap-start snap-always">
            <FeedVideo
              src={vibe.mediaUrl || ''}
              poster={vibe.mediaThumbnail}
              variant="immersive"
              onDoubleTap={() => likeIfNotLiked(vibe, onChange)}
            />

            {/* Post info over the video */}
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 pt-24 px-4 bg-gradient-to-t from-black/85 via-black/40 to-transparent"
              style={{ paddingBottom: 'calc(4.5rem + env(safe-area-inset-bottom))' }}
            >
              <div className="pointer-events-auto flex items-end gap-3">
                <div className="min-w-0 flex-1">
                  <Link href={`/profile/${authorIdOf(vibe)}`} onClick={closeForLink} className="inline-flex items-center gap-2.5 min-w-0">
                    <Avatar src={vibe.userAvatar} name={vibe.userName} size={36} />
                    <span className="truncate text-[15px] font-semibold text-white">{vibe.userName}</span>
                  </Link>
                  {vibe.content && (
                    <p className="mt-2 text-[14px] leading-snug text-white/90 line-clamp-3 whitespace-pre-wrap break-words">
                      {vibe.content}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => toggleLike(vibe, onChange)}
                  className="flex-shrink-0 flex flex-col items-center gap-1 text-white"
                  aria-pressed={vibe.liked}
                  aria-label="Like"
                >
                  <span className="w-12 h-12 rounded-full bg-white/10 backdrop-blur-sm flex items-center justify-center">
                    <svg
                      className={`w-6 h-6 ${vibe.liked ? 'text-primary' : 'text-white'}`}
                      viewBox="0 0 24 24"
                      fill={vibe.liked ? 'currentColor' : 'none'}
                      stroke="currentColor"
                      aria-hidden
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                    </svg>
                  </span>
                  <span className="text-[12px] font-semibold tabular-nums">{vibe.likes || 0}</span>
                </button>
              </div>
            </div>
          </section>
        ))}
      </div>

      {/* Top bar: close + position */}
      <div
        className="absolute inset-x-0 top-0 flex items-center justify-between px-3 bg-gradient-to-b from-black/60 to-transparent"
        style={{ paddingTop: 'calc(0.5rem + env(safe-area-inset-top))', paddingBottom: '1.5rem' }}
      >
        <button
          type="button"
          onClick={close}
          className="w-10 h-10 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center text-white hover:bg-black/60 transition-colors"
          aria-label={t('closeVideo')}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
        {videos.length > 1 && (
          <span className="px-2.5 py-1 rounded-full bg-black/40 text-[12px] font-semibold tabular-nums text-white">
            {Math.min(index + 1, videos.length)} / {videos.length}
          </span>
        )}
      </div>
    </div>
  );
}
