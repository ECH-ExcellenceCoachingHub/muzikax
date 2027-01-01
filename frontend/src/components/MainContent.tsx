'use client'

import { usePathname } from 'next/navigation'
import { showsSiteNavbar } from './siteChrome'

/**
 * The page area. On phones the MobileNavbar is fixed over the top of the page,
 * so <main> reserves its height here, once, for every page (see
 * .mobile-header-offset in globals.css). Pages lay out as if the bar were part
 * of the flow and never add their own offset for it.
 *
 * This renders on the server too, so the space is there before the bar mounts
 * and the content does not jump when it appears.
 */
export default function MainContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  return (
    <main className={`flex-1 w-full ${showsSiteNavbar(pathname) ? 'mobile-header-offset' : ''}`}>
      {children}
    </main>
  )
}
