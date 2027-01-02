'use client';

import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../../contexts/LanguageContext';
import { apiJson } from '../../lib/apiClient';
import { getAccessToken, refreshAccessToken } from '../../lib/authTokens';
import { proxyUpload } from '../../services/s3Service';
import { compressImage, extractVideoThumbnail } from '../../utils/videoThumbnail';
import FeedVideo from './FeedVideo';
import { Avatar } from './PostCard';
import TrackAttachment from './TrackAttachment';
import type { RelatedTrack, Vibe } from './types';

interface Suggestion {
  kind: string;
  id: string;
  text: string;
  subtitle?: string;
  image?: string;
}

const toRelatedTrack = (s: Suggestion): RelatedTrack => ({
  id: String(s.id),
  title: s.text,
  coverURL: s.image || '',
  type: s.kind === 'mix' ? 'mix' : 'song',
  genre: '',
  paymentType: 'free',
  artist: (s.subtitle || '').split(' · ')[1] || '',
  artistId: null,
});

interface ComposerProps {
  user: { name?: string; avatar?: string } | null;
  onPosted: (vibe: Vibe) => void;
}

/** "Share something" bar; opens a sheet to write a post with media or a track */
export default function Composer({ user, onPosted }: ComposerProps) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [media, setMedia] = useState<{ url: string; isImage: boolean; thumbnail?: string } | null>(null);
  const [track, setTrack] = useState<RelatedTrack | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState('');
  const [picking, setPicking] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setText('');
    setMedia(null);
    setTrack(null);
    setPicking(false);
    setError('');
    setUploadProgress(null);
  };

  const close = () => {
    if (posting) return;
    setOpen(false);
  };

  // Close on Escape; keep the page behind from scrolling
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, posting]);

  const chooseFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setUploadProgress(0);
    try {
      const token = getAccessToken() || (await refreshAccessToken());
      if (!token) throw new Error(t('authError'));
      let thumbnail: string | undefined;
      if (file.type.startsWith('video/')) {
        try {
          thumbnail = await compressImage(await extractVideoThumbnail(file, 1), 640, 360, 0.75);
        } catch {
          // a post without a poster image still plays
        }
      }
      const { fileUrl } = (await proxyUpload(file, token, (p) => setUploadProgress(p))) as { fileUrl: string };
      setMedia({ url: fileUrl, isImage: file.type.startsWith('image/'), thumbnail });
    } catch {
      setError(t('mediaUploadFailed'));
    } finally {
      setUploadProgress(null);
    }
  };

  const submit = async () => {
    const content = text.trim();
    if ((!content && !media && !track) || posting || uploadProgress !== null) return;
    setPosting(true);
    setError('');
    try {
      const body: Record<string, unknown> = {
        // The backend requires text; a bare track or photo gets a music note
        content: content || '🎵',
        postType: media ? (media.isImage ? 'image' : 'video') : 'text',
      };
      if (media) {
        body.mediaUrl = media.url;
        if (media.thumbnail) body.mediaThumbnail = media.thumbnail;
      }
      if (track) body.relatedTrackId = track.id;
      const data = await apiJson<{ post: Vibe }>('/api/community/posts', { method: 'POST', body: JSON.stringify(body) });
      onPosted({ ...data.post, comments: 0, liked: false, userAvatar: data.post.userAvatar || user?.avatar });
      reset();
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('mediaUploadFailed'));
    } finally {
      setPosting(false);
    }
  };

  const canPost = (!!text.trim() || !!media || !!track) && !posting && uploadProgress === null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full flex items-center gap-3 rounded-3xl bg-surface border border-line p-3 pr-4 text-left hover:border-white/20 transition-colors"
      >
        <Avatar src={user?.avatar} name={user?.name} size={40} />
        <span className="flex-1 min-w-0 truncate text-[15px] text-text-muted">{t('shareSomething')}</span>
        <span className="flex-shrink-0 inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-primary text-on-flame text-sm font-bold">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
            <path strokeLinecap="round" strokeWidth={2.5} d="M12 5v14M5 12h14" />
          </svg>
          {t('post')}
        </span>
      </button>

      {open && (
        <div className="fixed inset-0 z-[10000] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm" onClick={close}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('shareVibe')}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-surface border border-line shadow-2xl"
            style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
          >
            <div className="flex items-center justify-between px-4 h-14 border-b border-line flex-shrink-0">
              <button type="button" onClick={close} className="text-[15px] font-semibold text-text-secondary hover:text-text-primary">
                {t('cancel')}
              </button>
              <h2 className="text-[16px] font-bold text-text-primary">{t('shareVibe')}</h2>
              <button
                type="button"
                onClick={submit}
                disabled={!canPost}
                className="h-9 px-4 rounded-full bg-primary text-on-flame text-sm font-bold disabled:opacity-40 transition-opacity"
              >
                {posting ? '…' : t('post')}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              <div className="flex gap-3">
                <Avatar src={user?.avatar} name={user?.name} size={40} />
                <textarea
                  autoFocus
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  maxLength={2000}
                  rows={4}
                  placeholder={t('yourVibePlaceholder')}
                  className="flex-1 min-w-0 resize-none bg-transparent text-[16px] leading-relaxed text-text-primary placeholder:text-text-muted focus:outline-none"
                />
              </div>

              {track && <TrackAttachment track={track} onRemove={() => setTrack(null)} />}

              {uploadProgress !== null && (
                <div className="rounded-2xl border border-line p-3">
                  <p className="text-[13px] text-text-secondary mb-2">{t('uploadingVibe')} {Math.round(uploadProgress)}%</p>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div className="h-full bg-primary transition-all" style={{ width: `${uploadProgress}%` }} />
                  </div>
                </div>
              )}

              {media && (
                <div className="relative overflow-hidden rounded-2xl bg-black/40">
                  {media.isImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={media.url} alt="" className="block w-full max-h-72 object-contain" />
                  ) : (
                    <FeedVideo src={media.url} poster={media.thumbnail} variant="preview" />
                  )}
                  <button
                    type="button"
                    onClick={() => setMedia(null)}
                    className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center"
                    aria-label="Remove media"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              )}

              {picking && !track && <TrackPicker onPick={(s) => { setTrack(toRelatedTrack(s)); setPicking(false); }} />}

              {error && <p className="text-[13px] text-danger">{error}</p>}
            </div>

            {/* Attach */}
            <div className="flex items-center gap-2 px-4 py-3 border-t border-line flex-shrink-0">
              <input ref={fileRef} type="file" accept="image/*,video/*" className="hidden" onChange={chooseFile} />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={!!media || uploadProgress !== null}
                className="inline-flex items-center gap-2 h-10 px-3.5 rounded-full bg-surface-elevated border border-line text-[14px] font-semibold text-text-primary disabled:opacity-40 hover:border-white/20 transition-colors"
              >
                <svg className="w-[18px] h-[18px] text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.6-4.6a2 2 0 012.8 0L16 16m-2-2l1.6-1.6a2 2 0 012.8 0L20 14M14 8h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                {t('addMedia')}
              </button>
              <button
                type="button"
                onClick={() => setPicking((p) => !p)}
                disabled={!!track}
                className={`inline-flex items-center gap-2 h-10 px-3.5 rounded-full border text-[14px] font-semibold disabled:opacity-40 transition-colors ${
                  picking ? 'bg-primary/15 border-primary/50 text-text-primary' : 'bg-surface-elevated border-line text-text-primary hover:border-white/20'
                }`}
              >
                <svg className="w-[18px] h-[18px] text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19V6l12-3v13M9 19a3 3 0 11-6 0 3 3 0 016 0zm12-3a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                {t('addTrack')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** Search MuzikaX songs and mixes to attach (uses the search suggestions endpoint) */
function TrackPicker({ onPick }: { onPick: (s: Suggestion) => void }) {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const data = await apiJson<{ suggestions: Suggestion[] }>(`/api/search/suggest?q=${encodeURIComponent(q)}`, { auth: false });
        if (!cancelled) setResults((data.suggestions || []).filter((s) => s.kind === 'track' || s.kind === 'mix'));
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  return (
    <div className="rounded-2xl border border-line bg-surface-elevated/50 p-2">
      <input
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t('searchTrackPlaceholder')}
        className="w-full h-10 px-3 rounded-xl bg-background border border-line text-[15px] text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary/60"
      />
      <div className="mt-1 max-h-60 overflow-y-auto">
        {loading && <p className="px-3 py-2 text-[13px] text-text-muted">…</p>}
        {!loading && query.trim() && results.length === 0 && (
          <p className="px-3 py-2 text-[13px] text-text-muted">{t('noSongsFound')}</p>
        )}
        {results.map((s) => (
          <button
            key={`${s.kind}-${s.id}`}
            type="button"
            onClick={() => onPick(s)}
            className="w-full flex items-center gap-3 px-2 py-2 rounded-xl text-left hover:bg-white/5 transition-colors"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.image || '/brand/cover-placeholder.svg'} alt="" className="w-10 h-10 rounded-lg object-cover bg-surface flex-shrink-0" />
            <span className="min-w-0">
              <span className="block truncate text-[14px] font-semibold text-text-primary">{s.text}</span>
              <span className="block truncate text-[12px] text-text-secondary">{s.subtitle}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
