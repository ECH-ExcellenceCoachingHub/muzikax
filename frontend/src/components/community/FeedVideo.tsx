'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAudioPlayer } from '../../contexts/AudioPlayerContext';
import { useLanguage } from '../../contexts/LanguageContext';

// Only one community video plays at a time, across the feed and the viewer.
let activeVideo: HTMLVideoElement | null = null;

const claim = (video: HTMLVideoElement) => {
  if (activeVideo && activeVideo !== video) activeVideo.pause();
  activeVideo = video;
};

// Autoplay only when the listener has not asked for less motion or data
const mayAutoplay = () => {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return !connection?.saveData;
};

const formatTime = (seconds: number) => {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
};

const DOUBLE_TAP_MS = 280;

export type FeedVideoVariant = 'feed' | 'immersive' | 'preview';

interface FeedVideoProps {
  src: string;
  poster?: string;
  /**
   * feed: plays muted while on screen; first tap turns the sound on.
   * immersive: full-screen viewer; plays with sound while on screen.
   * preview: the composer; plays only when tapped.
   */
  variant?: FeedVideoVariant;
  /** Double-tap to like (feed and viewer) */
  onDoubleTap?: () => void;
  /** Shows the full-screen button (feed) */
  onExpand?: () => void;
}

/**
 * The community video player: one at a time, pauses the music when its sound
 * is on, draggable seek bar, buffering and error states, double-tap to like.
 */
export default function FeedVideo({ src, poster, variant = 'feed', onDoubleTap, onExpand }: FeedVideoProps) {
  const { t } = useLanguage();
  const { isPlaying: musicPlaying, pauseTrack } = useAudioPlayer();
  const videoRef = useRef<HTMLVideoElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  const immersive = variant === 'immersive';
  const [muted, setMuted] = useState(!immersive);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [failed, setFailed] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [seeking, setSeeking] = useState(false);
  // Read by pointer handlers, which can fire before a re-render
  const seekingRef = useRef(false);
  const [hearts, setHearts] = useState<number[]>([]);
  const userPaused = useRef(false);
  const lastTap = useRef(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const musicPlayingRef = useRef(musicPlaying);
  useEffect(() => {
    musicPlayingRef.current = musicPlaying;
  }, [musicPlaying]);

  /** Start playback; with sound, the music player steps aside */
  const start = useCallback(
    (withSound: boolean) => {
      const video = videoRef.current;
      if (!video) return;
      claim(video);
      video.muted = !withSound;
      if (withSound && musicPlayingRef.current) pauseTrack();
      video.play().catch(() => {
        // Sound blocked by the browser (no recent tap): play muted instead
        if (withSound) {
          video.muted = true;
          video.play().catch(() => {});
        }
      });
    },
    [pauseTrack]
  );

  // Play while at least 60% on screen, pause when scrolled away
  useEffect(() => {
    const video = videoRef.current;
    const wrap = wrapRef.current;
    if (!video || !wrap || variant === 'preview' || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.intersectionRatio >= 0.6) {
          if (userPaused.current) return;
          if (immersive) start(true);
          else if (mayAutoplay()) start(!video.muted);
        } else if (!video.paused) {
          video.pause();
        }
      },
      { threshold: [0, 0.6] }
    );
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [variant, immersive, start]);

  // The music player started: silence the video, keep the picture
  useEffect(() => {
    const video = videoRef.current;
    if (musicPlaying && video && !video.muted && !video.paused) video.muted = true;
  }, [musicPlaying]);

  useEffect(
    () => () => {
      if (tapTimer.current) clearTimeout(tapTimer.current);
      if (activeVideo === videoRef.current) activeVideo = null;
    },
    []
  );

  const singleTap = () => {
    const video = videoRef.current;
    if (!video || failed) return;
    if (!immersive && video.muted) {
      // First tap in the feed: sound on
      userPaused.current = false;
      start(true);
      return;
    }
    if (video.paused) {
      userPaused.current = false;
      start(!video.muted);
    } else {
      userPaused.current = true;
      video.pause();
    }
  };

  const handleTap = () => {
    if (!onDoubleTap) {
      singleTap();
      return;
    }
    const now = Date.now();
    if (now - lastTap.current < DOUBLE_TAP_MS) {
      // Double tap: like, and show a heart; the pending single tap is cancelled
      if (tapTimer.current) clearTimeout(tapTimer.current);
      tapTimer.current = null;
      lastTap.current = 0;
      onDoubleTap();
      setHearts((h) => [...h, now]);
      setTimeout(() => setHearts((h) => h.filter((x) => x !== now)), 800);
      return;
    }
    lastTap.current = now;
    tapTimer.current = setTimeout(() => {
      tapTimer.current = null;
      singleTap();
    }, DOUBLE_TAP_MS);
  };

  const toggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    const video = videoRef.current;
    if (!video) return;
    if (video.muted) {
      userPaused.current = false;
      start(true);
    } else {
      video.muted = true;
    }
  };

  // Seek bar: tap or drag anywhere along it
  const seekTo = (clientX: number) => {
    const video = videoRef.current;
    const bar = barRef.current;
    if (!video || !bar || !video.duration) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    video.currentTime = ratio * video.duration;
    setTime(video.currentTime);
  };

  const onBarDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // not a live pointer (e.g. synthetic event): dragging still works inside the bar
    }
    seekingRef.current = true;
    setSeeking(true);
    seekTo(e.clientX);
  };
  const onBarMove = (e: React.PointerEvent) => {
    if (seekingRef.current) seekTo(e.clientX);
  };
  const onBarUp = (e: React.PointerEvent) => {
    e.stopPropagation();
    seekingRef.current = false;
    setSeeking(false);
  };
  const onBarKey = (e: React.KeyboardEvent) => {
    const video = videoRef.current;
    if (!video || !video.duration) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      e.stopPropagation();
      video.currentTime = Math.min(video.duration, Math.max(0, video.currentTime + (e.key === 'ArrowRight' ? 5 : -5)));
    }
  };

  const retry = (e: React.MouseEvent) => {
    e.stopPropagation();
    const video = videoRef.current;
    if (!video) return;
    setFailed(false);
    video.load();
    userPaused.current = false;
    start(!video.muted);
  };

  const progress = duration ? time / duration : 0;

  return (
    <div
      ref={wrapRef}
      className={`relative overflow-hidden bg-black select-none ${immersive ? 'w-full h-full' : 'rounded-2xl'}`}
      onClick={handleTap}
      role="button"
      tabIndex={0}
      aria-label={playing ? 'Pause video' : 'Play video'}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          singleTap();
        }
      }}
    >
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        muted={!immersive}
        playsInline
        loop
        preload="metadata"
        className={
          immersive
            ? 'block w-full h-full object-contain'
            : variant === 'preview'
              ? 'block w-full max-h-72 object-contain mx-auto'
              : 'block w-full max-h-[70vh] md:max-h-[560px] object-contain mx-auto'
        }
        onVolumeChange={(e) => setMuted(e.currentTarget.muted)}
        onPlay={() => setPlaying(true)}
        onPause={() => {
          setPlaying(false);
          setBuffering(false);
        }}
        onWaiting={() => setBuffering(true)}
        onPlaying={() => setBuffering(false)}
        onCanPlay={() => setBuffering(false)}
        onError={() => {
          setFailed(true);
          setBuffering(false);
        }}
        onTimeUpdate={(e) => !seekingRef.current && setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onDurationChange={(e) => setDuration(e.currentTarget.duration)}
      />

      {/* Center: error, buffering, or play icon while paused */}
      {failed ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/70 px-6 text-center">
          <p className="text-[14px] text-white/85">{t('videoUnavailable')}</p>
          <button
            type="button"
            onClick={retry}
            className="h-9 px-4 rounded-full bg-white/15 hover:bg-white/25 text-white text-sm font-semibold transition-colors"
          >
            {t('retry')}
          </button>
        </div>
      ) : buffering && playing ? (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <span className="w-10 h-10 rounded-full border-[3px] border-white/25 border-t-white animate-spin" />
        </div>
      ) : (
        !playing && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/20 pointer-events-none">
            <span className={`${immersive ? 'w-16 h-16' : 'w-14 h-14'} rounded-full bg-black/55 backdrop-blur-sm flex items-center justify-center`}>
              <svg className="w-6 h-6 text-white ml-0.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <path d="M8 5v14l11-7z" />
              </svg>
            </span>
          </div>
        )
      )}

      {/* Double-tap hearts */}
      {hearts.map((id) => (
        <svg
          key={id}
          className="absolute left-1/2 top-1/2 w-24 h-24 -ml-12 -mt-12 text-primary drop-shadow-lg pointer-events-none animate-[mx-heart-pop_800ms_ease-out_forwards]"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden
        >
          <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
        </svg>
      ))}

      {/* "Tap for sound" hint (feed) */}
      {!immersive && muted && playing && !failed && (
        <span className="absolute left-3 bottom-5 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-sm text-[12px] font-semibold text-white pointer-events-none">
          {t('tapForSound')}
        </span>
      )}

      {/* Controls: time, full screen, mute */}
      {!failed && (
        <div
          className="absolute z-10 right-3 bottom-5 flex items-center gap-2"
          style={immersive ? { bottom: 'calc(1.5rem + env(safe-area-inset-bottom))' } : undefined}
        >
          <span className="px-2 py-0.5 rounded-full bg-black/55 text-[11px] font-semibold tabular-nums text-white pointer-events-none">
            {seeking || time > 0 ? `${formatTime(time)} / ${formatTime(duration)}` : formatTime(duration)}
          </span>
          {onExpand && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onExpand();
              }}
              className="w-9 h-9 rounded-full bg-black/55 backdrop-blur-sm flex items-center justify-center text-white hover:bg-black/70 transition-colors"
              aria-label={t('fullScreen')}
            >
              <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
              </svg>
            </button>
          )}
          <button
            type="button"
            onClick={toggleMute}
            className="w-9 h-9 rounded-full bg-black/55 backdrop-blur-sm flex items-center justify-center text-white hover:bg-black/70 transition-colors"
            aria-label={muted ? 'Turn sound on' : 'Mute'}
          >
            {muted ? (
              <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5L6 9H2v6h4l5 4V5zM23 9l-6 6M17 9l6 6" />
              </svg>
            ) : (
              <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5L6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 010 7.07M19.07 4.93a10 10 0 010 14.14" />
              </svg>
            )}
          </button>
        </div>
      )}

      {/* Seek bar: a tall touch area around a thin line */}
      {!failed && duration > 0 && (
        <div
          ref={barRef}
          role="slider"
          tabIndex={0}
          aria-label="Seek"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(time)}
          aria-valuetext={formatTime(time)}
          onPointerDown={onBarDown}
          onPointerMove={onBarMove}
          onPointerUp={onBarUp}
          onPointerCancel={onBarUp}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={onBarKey}
          className="group absolute z-10 left-0 right-0 bottom-0 h-5 flex items-end cursor-pointer touch-none"
          style={immersive ? { bottom: 'env(safe-area-inset-bottom)' } : undefined}
        >
          <div className={`relative w-full bg-white/20 transition-[height] ${seeking ? 'h-[5px]' : 'h-[3px] group-hover:h-[5px]'}`}>
            <div className="absolute inset-y-0 left-0 bg-primary" style={{ width: `${progress * 100}%` }} />
            <span
              className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-primary shadow transition-opacity ${
                seeking ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
              }`}
              style={{ left: `${progress * 100}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
