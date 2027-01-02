'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { usePageHeaderContext } from '../contexts/PageHeaderContext';

// useLayoutEffect warns during server rendering; the bar only exists on the client.
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

interface PageHeaderProps {
  title: string;
  subtitle?: React.ReactNode;
  /** Where back goes when the page was opened directly (no in-app history). */
  backHref?: string;
  /**
   * Put the title in the top bar only. For pages whose content starts with
   * their own hero (an artist banner) or with sticky filters under the bar.
   */
  compact?: boolean;
  /** Buttons shown beside the title (e.g. "Mark all as read"). */
  actions?: React.ReactNode;
  /** Show the "Back" link on desktop too (off for pages in the desktop sidebar). */
  desktopBack?: boolean;
  /** Replaces the default bottom margin. */
  className?: string;
}

/**
 * Header for inner pages (anything not on the bottom tab bar).
 *
 * Phones: the fixed top bar shows a back button; the large title here scrolls
 * with the page and, once it passes under the bar, the bar shows the title
 * instead (iOS-style large title). Desktop: a "Back" link above the title.
 */
export default function PageHeader({
  title,
  subtitle,
  backHref = '/',
  compact = false,
  actions,
  desktopBack = true,
  className = 'mb-6 md:mb-8',
}: PageHeaderProps) {
  const { setConfig, setCollapsed, goBack } = usePageHeaderContext();
  const [owner] = useState(() => Symbol('page-header'));
  const titleRef = useRef<HTMLHeadingElement>(null);

  // Register before the first paint so the bar never flashes the logo.
  useIsoLayoutEffect(() => {
    setConfig(owner, { title, backHref, compact });
    setCollapsed(false);
  }, [owner, title, backHref, compact, setConfig, setCollapsed]);

  useEffect(() => () => setConfig(owner, null), [owner, setConfig]);

  // Collapse: the bar takes over the title once the large one is under it.
  useEffect(() => {
    if (compact) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const el = titleRef.current;
      if (!el) return;
      const bar = document.querySelector<HTMLElement>('[data-testid="mobile-header"]');
      const barBottom = bar ? bar.getBoundingClientRect().bottom : 57;
      setCollapsed(el.getBoundingClientRect().bottom <= barBottom);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [compact, setCollapsed]);

  const backLink = desktopBack && (
    <button
      type="button"
      onClick={goBack}
      className="hidden md:inline-flex items-center gap-1.5 -ml-1 mb-4 px-1 py-1 rounded-md text-sm font-semibold text-text-secondary hover:text-text-primary transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
    >
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M15 19l-7-7 7-7" />
      </svg>
      Back
    </button>
  );

  if (compact) {
    return backLink ? <div className="hidden md:block">{backLink}</div> : null;
  }

  return (
    <header className={className}>
      {backLink}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <h1
            ref={titleRef}
            className="font-display font-bold text-[28px] leading-[34px] md:text-4xl md:leading-[44px] tracking-tight text-text-primary"
          >
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1.5 text-sm md:text-base text-text-secondary">{subtitle}</p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 md:gap-3">{actions}</div>}
      </div>
    </header>
  );
}
