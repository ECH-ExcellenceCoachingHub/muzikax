'use client';

import { RefObject, useCallback, useEffect, useRef, useState } from 'react';

interface SeekBarProps {
  audioRef: RefObject<HTMLAudioElement | null>;
  /** Fallback values from the player context, used before the audio element is ready */
  progress: number;
  duration: number;
  /** Tell the context about the new position after a seek */
  onSeek?: (time: number) => void;
  /** Track height: 'sm' for the mini player, 'md' for full players */
  size?: 'sm' | 'md';
  showTimes?: boolean;
  className?: string;
  timesClassName?: string;
}

const formatTime = (seconds: number) => {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
};

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * Draggable, touch- and keyboard-friendly seek bar.
 *
 * - The fill follows audio.currentTime every animation frame (no React re-render,
 *   no CSS transition), so it moves smoothly instead of stepping 4x a second.
 * - While dragging only the bar moves; the audio seeks once on release, so a drag
 *   costs one range request instead of dozens.
 */
const SeekBar = ({
  audioRef,
  progress,
  duration,
  onSeek,
  size = 'md',
  showTimes = false,
  className = '',
  timesClassName = ''
}: SeekBarProps) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const dragTimeRef = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [shownTime, setShownTime] = useState(progress);
  const [shownTotal, setShownTotal] = useState(duration);
  const progressFallbackRef = useRef(progress);
  useEffect(() => {
    progressFallbackRef.current = progress;
  }, [progress]);

  const getDuration = useCallback(() => {
    const d = audioRef.current?.duration;
    return d && Number.isFinite(d) ? d : duration || 0;
  }, [audioRef, duration]);

  const paint = useCallback((time: number, total: number) => {
    const pct = total > 0 ? clamp((time / total) * 100, 0, 100) : 0;
    if (fillRef.current) fillRef.current.style.width = `${pct}%`;
    if (thumbRef.current) thumbRef.current.style.left = `${pct}%`;
  }, []);

  // Animation loop: paint the real playback position every frame
  useEffect(() => {
    let raf = 0;
    let lastSecond = -1;
    let lastTotal = -1;
    const tick = () => {
      const audio = audioRef.current;
      const total = getDuration();
      const time = draggingRef.current ? dragTimeRef.current : audio ? audio.currentTime : progressFallbackRef.current;
      paint(time, total);
      const second = Math.floor(time);
      if (second !== lastSecond) {
        lastSecond = second;
        setShownTime(time);
      }
      if (total !== lastTotal) {
        lastTotal = total;
        setShownTotal(total);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [audioRef, getDuration, paint]);

  const timeAt = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return 0;
    return clamp((clientX - rect.left) / rect.width, 0, 1) * getDuration();
  };

  const commit = (time: number) => {
    const audio = audioRef.current;
    const total = getDuration();
    if (!audio || !total) return;
    const target = clamp(time, 0, Math.max(0, total - 0.05));
    audio.currentTime = target;
    paint(target, total);
    setShownTime(target);
    onSeek?.(target);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!getDuration() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    dragTimeRef.current = timeAt(e.clientX);
    setDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    dragTimeRef.current = timeAt(e.clientX);
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>, apply: boolean) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (apply) commit(dragTimeRef.current);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    if (!audio || !getDuration()) return;
    const step = e.shiftKey ? 15 : 5;
    let target: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') target = audio.currentTime + step;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') target = audio.currentTime - step;
    else if (e.key === 'Home') target = 0;
    else if (e.key === 'End') target = getDuration();
    if (target === null) return;
    e.preventDefault();
    e.stopPropagation();
    commit(target);
  };

  const total = shownTotal;
  const barHeight = size === 'sm' ? 'h-1' : 'h-1.5';
  const thumbSize = size === 'sm' ? 'h-3 w-3' : 'h-4 w-4';

  return (
    <div className={className}>
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="Seek"
        aria-valuemin={0}
        aria-valuemax={Math.floor(total)}
        aria-valuenow={Math.floor(shownTime)}
        aria-valuetext={`${formatTime(shownTime)} of ${formatTime(total)}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => endDrag(e, true)}
        onPointerCancel={(e) => endDrag(e, false)}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
        // Tall invisible hit area around a thin visible bar: easy to grab on touch screens
        className="group relative flex items-center w-full py-2 cursor-pointer select-none touch-none outline-none focus-visible:ring-2 focus-visible:ring-primary/60 rounded-full"
      >
        <div className={`relative w-full ${barHeight} bg-white/10 rounded-full`}>
          <div ref={fillRef} className="absolute inset-y-0 left-0 bg-primary rounded-full" style={{ width: '0%' }} />
          <div
            ref={thumbRef}
            className={`absolute top-1/2 ${thumbSize} -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_10px_rgba(255,255,255,0.5)] transition-[opacity,transform] duration-150 ${
              dragging ? 'opacity-100 scale-125' : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
            }`}
            style={{ left: '0%' }}
          />
        </div>
      </div>
      {showTimes && (
        <div className={`flex justify-between tabular-nums ${timesClassName}`}>
          <span>{formatTime(shownTime)}</span>
          <span>{formatTime(total)}</span>
        </div>
      )}
    </div>
  );
};

export default SeekBar;
