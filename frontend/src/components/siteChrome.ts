/**
 * Which routes show the site navbars (desktop Navbar + MobileNavbar).
 * Full-screen players and the admin area have their own chrome.
 * Used by ConditionalNavbar and MainContent so the two always agree.
 */
export const showsSiteNavbar = (pathname: string | null) =>
  !(pathname === '/player' || pathname === '/dj' || pathname?.startsWith('/admin'))
