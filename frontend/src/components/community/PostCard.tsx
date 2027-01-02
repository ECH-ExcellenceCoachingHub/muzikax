'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useLanguage } from '../../contexts/LanguageContext';
import { apiFetch, apiJson } from '../../lib/apiClient';
import FeedVideo from './FeedVideo';
import { likeIfNotLiked, toggleLike } from './likePost';
import TrackAttachment from './TrackAttachment';
import { authorIdOf, isCreatorPost, type CommunityComment, type Vibe } from './types';

type T = ReturnType<typeof useLanguage>['t'];

export const timeAgo = (date: string, t: T) => {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 1000));
  if (seconds < 60) return t('justNow');
  if (seconds < 3600) return t('minutesAgo', { count: Math.floor(seconds / 60) });
  if (seconds < 86400) return t('hoursAgo', { count: Math.floor(seconds / 3600) });
  return t('daysAgo', { count: Math.floor(seconds / 86400) });
};

export function Avatar({ src, name, size = 40 }: { src?: string; name?: string; size?: number }) {
  const style = { width: size, height: size };
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" style={style} className="rounded-full object-cover flex-shrink-0 bg-surface" />;
  }
  return (
    <span
      style={style}
      className="rounded-full flex-shrink-0 bg-primary/20 text-primary font-bold flex items-center justify-center"
    >
      <span style={{ fontSize: size * 0.4 }}>{(name || '?').charAt(0).toUpperCase()}</span>
    </span>
  );
}

const roleLabel = (role?: string) =>
  role ? role.charAt(0).toUpperCase() + role.slice(1).toLowerCase() : '';

interface PostCardProps {
  vibe: Vibe;
  currentUser: { id?: string; _id?: string; name?: string; avatar?: string } | null;
  onChange: (vibe: Vibe) => void;
  onDelete: (id: string) => void;
  onShare: (vibe: Vibe) => void;
  /** Open this post's video in the full-screen viewer */
  onOpenVideo?: (id: string) => void;
  highlighted?: boolean;
}

export default function PostCard({ vibe, currentUser, onChange, onDelete, onShare, onOpenVideo, highlighted }: PostCardProps) {
  const { t } = useLanguage();
  const authorId = authorIdOf(vibe);
  const myId = String(currentUser?.id || currentUser?._id || '');
  const isMine = !!myId && myId === authorId;

  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<CommunityComment[] | null>(null);
  const [loadingComments, setLoadingComments] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const like = () => toggleLike(vibe, onChange);

  const toggleComments = async () => {
    const opening = !showComments;
    setShowComments(opening);
    if (!opening || comments) return;
    setLoadingComments(true);
    try {
      const data = await apiJson<{ comments?: CommunityComment[] }>(
        `/api/community/comments/post/${vibe.id}?limit=50&offset=0&sortOrder=asc`
      );
      setComments(Array.isArray(data.comments) ? data.comments : []);
    } catch {
      setComments([]);
    } finally {
      setLoadingComments(false);
    }
  };

  const sendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      const data = await apiJson<{ comment: CommunityComment }>('/api/community/comments', {
        method: 'POST',
        body: JSON.stringify({ postId: vibe.id, text }),
      });
      setComments((prev) => [...(prev || []), data.comment]);
      onChange({ ...vibe, comments: (vibe.comments || 0) + 1 });
      setDraft('');
    } catch {
      // keep the draft so nothing typed is lost
    } finally {
      setSending(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(t('confirmDeleteVibe'))) return;
    const response = await apiFetch(`/api/community/posts/${vibe.id}`, { method: 'DELETE' }).catch(() => null);
    if (response?.ok) onDelete(vibe.id);
  };

  const commentAuthor = (c: CommunityComment) => {
    const u = typeof c.userId === 'object' && c.userId ? c.userId : null;
    return { name: u?.name || c.userName || '?', avatar: u?.avatar || c.userAvatar, id: u?._id };
  };

  return (
    <article
      id={`vibe-${vibe.id}`}
      className={`rounded-3xl bg-surface border p-4 sm:p-5 transition-shadow ${
        highlighted ? 'border-primary shadow-[0_0_0_3px_rgba(255,106,26,0.25)]' : 'border-line'
      }`}
    >
      {/* Author */}
      <header className="flex items-center gap-3">
        <Link href={`/profile/${authorId}`} className="flex-shrink-0" aria-label={vibe.userName}>
          <Avatar src={vibe.userAvatar} name={vibe.userName} size={42} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <Link
              href={`/profile/${authorId}`}
              className="truncate font-semibold text-[15px] text-text-primary hover:text-primary transition-colors"
            >
              {vibe.userName}
            </Link>
            {isCreatorPost(vibe) && (
              <span className="flex-shrink-0 px-1.5 py-px rounded-md bg-primary/15 text-primary text-[10px] font-bold uppercase tracking-wide">
                {roleLabel(vibe.userRole)}
              </span>
            )}
          </div>
          <p className="text-[12px] text-text-muted">{timeAgo(vibe.createdAt, t)}</p>
        </div>
        {isMine && (
          <button
            type="button"
            onClick={remove}
            className="w-9 h-9 rounded-full flex items-center justify-center text-text-muted hover:text-danger hover:bg-danger/10 transition-colors"
            aria-label={t('deletePost')}
          >
            <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.87 12.14A2 2 0 0116.14 21H7.86a2 2 0 01-1.99-1.86L5 7m5 4v6m4-6v6M4 7h16M10 3h4a1 1 0 011 1v3H9V4a1 1 0 011-1z" />
            </svg>
          </button>
        )}
      </header>

      {/* Body */}
      {vibe.content && (
        <p className="mt-3 text-[15px] leading-relaxed text-text-primary whitespace-pre-wrap break-words">{vibe.content}</p>
      )}

      {vibe.relatedTrack && (
        <div className="mt-3">
          <TrackAttachment track={vibe.relatedTrack} />
        </div>
      )}

      {vibe.mediaUrl && (
        <div className="mt-3">
          {vibe.postType === 'video' ? (
            <FeedVideo
              src={vibe.mediaUrl}
              poster={vibe.mediaThumbnail}
              onDoubleTap={() => likeIfNotLiked(vibe, onChange)}
              onExpand={onOpenVideo ? () => onOpenVideo(vibe.id) : undefined}
            />
          ) : (
            <div className="overflow-hidden rounded-2xl bg-black/40">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={vibe.mediaUrl}
                alt=""
                loading="lazy"
                className="block w-full h-auto max-h-[70vh] md:max-h-[560px] object-contain mx-auto"
              />
            </div>
          )}
        </div>
      )}

      {/* Actions */}
      <footer className="mt-3 -mx-2 flex items-center gap-1 text-text-secondary">
        <button
          type="button"
          onClick={like}
          className={`inline-flex items-center gap-1.5 h-9 px-2.5 rounded-full text-sm font-semibold transition-colors hover:bg-white/5 ${
            vibe.liked ? 'text-primary' : 'hover:text-text-primary'
          }`}
          aria-pressed={vibe.liked}
          aria-label="Like"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill={vibe.liked ? 'currentColor' : 'none'} stroke="currentColor" aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
          </svg>
          <span className="tabular-nums">{vibe.likes || 0}</span>
        </button>

        <button
          type="button"
          onClick={toggleComments}
          className={`inline-flex items-center gap-1.5 h-9 px-2.5 rounded-full text-sm font-semibold transition-colors hover:bg-white/5 ${
            showComments ? 'text-text-primary' : 'hover:text-text-primary'
          }`}
          aria-expanded={showComments}
          aria-label={t('comments')}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h8M8 14h5m-9 6l2.4-3.2A8 8 0 1112 20H4z" />
          </svg>
          <span className="tabular-nums">{vibe.comments || 0}</span>
        </button>

        <button
          type="button"
          onClick={() => onShare(vibe)}
          className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-full text-sm font-semibold transition-colors hover:bg-white/5 hover:text-text-primary"
          aria-label="Share"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 12v7a1 1 0 001 1h14a1 1 0 001-1v-7M16 6l-4-4-4 4M12 2v14" />
          </svg>
          <span className="tabular-nums">{vibe.shares || 0}</span>
        </button>
      </footer>

      {/* Comments */}
      {showComments && (
        <section className="mt-3 pt-3 border-t border-line space-y-3">
          {loadingComments ? (
            <div className="flex justify-center py-3">
              <span className="w-5 h-5 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
            </div>
          ) : (
            (comments || []).map((c, i) => {
              const a = commentAuthor(c);
              return (
                <div key={c.id || c._id || i} className="flex gap-2.5">
                  <Avatar src={a.avatar} name={a.name} size={30} />
                  <div className="min-w-0 flex-1 rounded-2xl bg-surface-elevated px-3 py-2">
                    <div className="flex items-baseline gap-2">
                      <span className="truncate text-[13px] font-semibold text-text-primary">{a.name}</span>
                      <span className="flex-shrink-0 text-[11px] text-text-muted">{timeAgo(c.createdAt, t)}</span>
                    </div>
                    <p className="text-[14px] text-text-primary whitespace-pre-wrap break-words">{c.text}</p>
                  </div>
                </div>
              );
            })
          )}

          {currentUser && (
            <form onSubmit={sendComment} className="flex items-center gap-2.5">
              <Avatar src={currentUser.avatar} name={currentUser.name} size={30} />
              <div className="flex-1 flex items-center rounded-full bg-surface-elevated border border-line focus-within:border-primary/60 transition-colors">
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={t('writeComment')}
                  maxLength={1000}
                  className="flex-1 min-w-0 bg-transparent px-4 py-2 text-[14px] text-text-primary placeholder:text-text-muted focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!draft.trim() || sending}
                  className="mr-1 px-3 h-8 rounded-full text-[13px] font-bold text-primary disabled:text-text-muted transition-colors"
                >
                  {t('post')}
                </button>
              </div>
            </form>
          )}
        </section>
      )}
    </article>
  );
}

export function PostSkeleton() {
  return (
    <div className="rounded-3xl bg-surface border border-line p-4 sm:p-5 animate-pulse" aria-hidden>
      <div className="flex items-center gap-3">
        <div className="w-[42px] h-[42px] rounded-full bg-white/10" />
        <div className="space-y-2">
          <div className="h-3 w-32 rounded bg-white/10" />
          <div className="h-2.5 w-16 rounded bg-white/5" />
        </div>
      </div>
      <div className="mt-4 space-y-2">
        <div className="h-3 w-full rounded bg-white/10" />
        <div className="h-3 w-2/3 rounded bg-white/10" />
      </div>
      <div className="mt-4 h-40 rounded-2xl bg-white/5" />
    </div>
  );
}
