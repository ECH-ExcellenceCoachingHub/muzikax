'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';

/**
 * What the mobile top bar shows for the current page.
 *
 * Bottom-tab pages set nothing and get the logo bar. Inner pages render
 * <PageHeader>, which registers a title and a back target here; MobileNavbar
 * then swaps the logo for a back button and the title.
 */
export interface PageHeaderConfig {
  title: string;
  /** Where back goes when there is no in-app history (link opened directly). */
  backHref: string;
  /** Show the title in the bar from the start (no large title in the page). */
  compact: boolean;
}

interface PageHeaderContextValue {
  config: PageHeaderConfig | null;
  /** True once the page's large title has scrolled up under the bar. */
  collapsed: boolean;
  setConfig: (owner: symbol, config: PageHeaderConfig | null) => void;
  setCollapsed: (collapsed: boolean) => void;
  goBack: () => void;
}

const PageHeaderContext = createContext<PageHeaderContextValue | null>(null);

export function PageHeaderProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [config, setConfigState] = useState<PageHeaderConfig | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const owner = useRef<symbol | null>(null);
  // Pages visited in this tab. router.back() does nothing useful on the first
  // page (it would leave the site), so back falls back to backHref there.
  // Counted on real path changes only (effects run twice in dev Strict Mode).
  const visited = useRef(0);
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    if (pathname !== lastPath.current) {
      lastPath.current = pathname;
      visited.current += 1;
    }
  }, [pathname]);

  const setConfig = useCallback((who: symbol, next: PageHeaderConfig | null) => {
    if (next) {
      owner.current = who;
      setConfigState(next);
      return;
    }
    // A page unmounting clears the bar only if the bar is still its own, so a
    // new page that registered first is not wiped out.
    if (owner.current === who) {
      owner.current = null;
      setConfigState(null);
      setCollapsed(false);
    }
  }, []);

  const goBack = useCallback(() => {
    if (visited.current > 1) router.back();
    else router.push(config?.backHref ?? '/');
  }, [router, config?.backHref]);

  return (
    <PageHeaderContext.Provider value={{ config, collapsed, setConfig, setCollapsed, goBack }}>
      {children}
    </PageHeaderContext.Provider>
  );
}

export function usePageHeaderContext() {
  const ctx = useContext(PageHeaderContext);
  if (!ctx) throw new Error('usePageHeaderContext must be used inside PageHeaderProvider');
  return ctx;
}
