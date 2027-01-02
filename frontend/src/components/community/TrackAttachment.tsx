'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAudioPlayer } from '../../contexts/AudioPlayerContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { apiJson } from '../../lib/apiClient';
import type { RelatedTrack } from './types';

interface TrackResponse {
  _id: string;
  title: string;
  audioURL?: string;
  coverURL?: string;
  type?: 'song' | 'beat' | 'mix';
  paymentType?: 'free' | 'paid';
  price?: number;
  currency?: string;
  creatorId?: { _id?: string; name?: string } | string;
}

const TYPE_LABEL: Record<RelatedTrack['type'], string> = { song: 'Song', beat: 'Beat', mix: 'Mix' };

interface TrackAttachmentProps {
  track: RelatedTrack;
  /** Smaller, with a remove button: the composer's preview */
  onRemove?: () => void;
}

/**
 * A MuzikaX track inside a post. Play loads the track from /api/tracks/:id
 * (which gives paid tracks' preview to non-buyers) and hands it to the main
 * player, so it keeps playing while the listener scrolls.
 */
export default function TrackAttachment({ track, onRemove }: TrackAttachmentProps) {
  const { t } = useLanguage();
  const { currentTrack, isPlaying, playTrack, togglePlayPause } = useAudioPlayer();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const isCurrent = currentTrack?.id === track.id;
  const showPause = isCurrent && isPlaying;

  const handlePlay = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isCurrent) {
      togglePlayPause();
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await apiJson<TrackResponse>(`/api/tracks/${track.id}`);
      if (!data.audioURL) throw new Error('no audio');
      const creator = typeof data.creatorId === 'object' ? data.creatorId : undefined;
      playTrack({
        id: data._id || track.id,
        title: data.title || track.title,
        artist: creator?.name || track.artist,
        coverImage: data.coverURL || track.coverURL || '/brand/cover-placeholder.svg',
        audioUrl: data.audioURL,
        creatorId: creator?._id || track.artistId || undefined,
        type: data.type || track.type,
        paymentType: data.paymentType || track.paymentType,
        price: data.price,
        currency: data.currency,
      });
    } catch {
      setError(t('trackUnavailable'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={`flex items-center gap-3 rounded-2xl border p-2.5 pr-3 transition-colors ${
        isCurrent ? 'border-primary/50 bg-primary/10' : 'border-line bg-surface-elevated/60'
      }`}
    >
      <button
        type="button"
        onClick={handlePlay}
        className="relative w-14 h-14 sm:w-16 sm:h-16 flex-shrink-0 rounded-xl overflow-hidden bg-surface group"
        aria-label={showPause ? `Pause ${track.title}` : `Play ${track.title}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={track.coverURL || '/brand/cover-placeholder.svg'}
          alt=""
          className="w-full h-full object-cover"
          loading="lazy"
        />
        <span className="absolute inset-0 flex items-center justify-center bg-black/35 group-hover:bg-black/45 transition-colors">
          {loading ? (
            <span className="w-5 h-5 rounded-full border-2 border-white/40 border-t-white animate-spin" />
          ) : showPause ? (
            <svg className="w-6 h-6 text-white" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M6 5h4v14H6zM14 5h4v14h-4z" />
            </svg>
          ) : (
            <svg className="w-6 h-6 text-white ml-0.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M8 5v14l11-7z" />
            </svg>
          )}
        </span>
      </button>

      <div className="min-w-0 flex-1">
        <Link
          href={`/tracks/${track.id}`}
          className="block truncate font-semibold text-[15px] text-text-primary hover:text-primary transition-colors"
          onClick={(e) => e.stopPropagation()}
        >
          {track.title}
        </Link>
        <p className="truncate text-[13px] text-text-secondary">
          {track.artist} · {TYPE_LABEL[track.type] || 'Song'}
          {track.paymentType === 'paid' && (
            <span className="ml-1.5 inline-block align-middle px-1.5 py-px rounded bg-primary/15 text-primary text-[10px] font-bold uppercase tracking-wide">
              {t('preview')}
            </span>
          )}
        </p>
        {error && <p className="mt-0.5 text-[12px] text-danger">{error}</p>}
      </div>

      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          className="w-8 h-8 flex-shrink-0 rounded-full flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-white/10 transition-colors"
          aria-label={t('removeTrack')}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      ) : (
        <button
          type="button"
          onClick={handlePlay}
          className="w-10 h-10 flex-shrink-0 rounded-full bg-primary text-on-flame flex items-center justify-center hover:bg-primary-hover active:scale-95 transition-all"
          aria-label={showPause ? 'Pause' : 'Play'}
        >
          {showPause ? (
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M6 5h4v14H6zM14 5h4v14h-4z" />
            </svg>
          ) : (
            <svg className="w-5 h-5 ml-0.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M8 5v14l11-7z" />
            </svg>
          )}
        </button>
      )}
    </div>
  );
}
