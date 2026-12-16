'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useRouter, usePathname } from 'next/navigation'
import { motion } from 'framer-motion'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../contexts/LanguageContext'
import { useOffline } from '../contexts/OfflineContext'
import BrandLogo from './BrandLogo'

export default function Sidebar() {
  const [isHovered, setIsHovered] = useState(false)
  const [isExpanded, setIsExpanded] = useState(() => {
    // Persist sidebar state in localStorage
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('sidebarExpanded')
      // Brand: desktop shows icons WITH labels. Default to expanded on wide
      // screens; the icon-only rail is for collapsed / narrower views.
      return saved ? JSON.parse(saved) : window.innerWidth >= 1280
    }
    return false
  })
  const { isAuthenticated, user } = useAuth()
  const { t } = useLanguage()
  const { isOnline } = useOffline()
  const router = useRouter()
  const pathname = usePathname()

  // Save sidebar state to localStorage
  useEffect(() => {
    localStorage.setItem('sidebarExpanded', JSON.stringify(isExpanded))
  }, [isExpanded])

  const toggleSidebar = () => {
    setIsExpanded(!isExpanded)
  }

  // Navigation items
  const navItems = [
    {
      name: t('home'),
      href: '/',
      icon: (
        <svg className="w-6 h-6 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
        </svg>
      ),
    },
    {
      name: t('explore'),
      href: '/explore',
      icon: (
        <svg className="w-6 h-6 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
      ),
    },
    {
      name: t('charts'),
      href: '/charts',
      icon: (
        <svg className="w-6 h-6 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
      ),
    },
    {
      name: 'DJ Mode',
      href: '/dj',
      icon: (
        <svg className="w-6 h-6 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <circle cx="8" cy="12" r="5" strokeWidth="1.75" />
          <circle cx="8" cy="12" r="1.5" strokeWidth="1.75" />
          <path strokeLinecap="round" strokeWidth="1.75" d="M16 5v14M20 8v8M16 12h4" />
        </svg>
      ),
    },
    {
      name: 'Live',
      href: '/live',
      icon: (
        <svg className="w-6 h-6 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="2" strokeWidth="1.75" />
          <path strokeLinecap="round" strokeWidth="1.75" d="M8.5 15.5a5 5 0 010-7M15.5 8.5a5 5 0 010 7M5.6 18.4a9 9 0 010-12.8M18.4 5.6a9 9 0 010 12.8" />
        </svg>
      ),
    },
    {
      name: t('beats'),
      href: '/beats',
      icon: (
        <svg className="w-6 h-6 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
        </svg>
      ),
    },
    {
      name: t('playlists'),
      href: '/playlists',
      icon: (
        <svg className="w-6 h-6 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
        </svg>
      ),
    },
    {
      name: t('community'),
      href: '/community',
      icon: (
        <svg className="w-6 h-6 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
        </svg>
      ),
    },
    {
      name: t('aboutUs'),
      href: '/about',
      icon: (
        <svg className="w-6 h-6 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
    {
      name: 'Help',
      href: '/help',
      icon: (
        <svg className="w-6 h-6 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
  ]

  // Categories for the sidebar
  const categories = [
    { name: 'Afrobeat', href: '/explore?category=afrobeat', emoji: '' },
    { name: 'Hip Hop', href: '/explore?category=hiphop', emoji: '' },
    { name: 'R&B', href: '/explore?category=rnb', emoji: '' },
    { name: 'Gospel', href: '/explore?category=gospel', emoji: '' },
    { name: 'Amapiano', href: '/explore?category=amapiano', emoji: '' },
    { name: 'Afropop', href: '/explore?category=afropop', emoji: '' },
    { name: 'Dancehall', href: '/explore?category=dancehall', emoji: '' },
    { name: 'Reggae', href: '/explore?category=reggae', emoji: '🇯🇲' },
    { name: 'Pop', href: '/explore?category=pop', emoji: '' },
    { name: 'Electronic', href: '/explore?category=electronic', emoji: '' },
  ]

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname?.startsWith(href + '/')

  // Show sidebar when expanded OR hovered
  const showExpanded = isExpanded || isHovered

  // Brand guidelines: group navigation into Listen / Create / Community.
  const GROUPS: { label: string; hrefs: string[] }[] = [
    { label: 'Listen', hrefs: ['/', '/explore', '/charts', '/playlists', '/live', '/dj'] },
    { label: 'Create', hrefs: ['/beats', '/upload'] },
    { label: 'Community', hrefs: ['/community'] },
  ]
  const byHref = Object.fromEntries(navItems.map((n) => [n.href, n]))
  const uploadItem = {
    name: t('upload'),
    href: '/upload',
    icon: (
      <svg className="w-6 h-6 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
      </svg>
    ),
  }
  const footerLinks = navItems.filter((n) => n.href === '/about' || n.href === '/help')

  const itemClass = (active: boolean) =>
    `group relative flex items-center gap-3 h-11 rounded-xl transition-colors duration-150
     ${showExpanded ? 'px-3 justify-start' : 'justify-center'}
     ${active ? 'bg-surface text-primary' : 'text-text-secondary hover:text-text-primary hover:bg-surface'}`

  const NavLink = ({ item }: { item: { name: string; href: string; icon: React.ReactNode } }) => {
    const active = isActive(item.href)
    const content = (
      <>
        {active && (
          <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-6 bg-primary rounded-r-full" aria-hidden="true" />
        )}
        <span className="w-6 h-6 flex items-center justify-center flex-shrink-0">{item.icon}</span>
        {showExpanded && <span className="text-sm font-semibold whitespace-nowrap truncate">{item.name}</span>}
      </>
    )
    if (item.href === '/upload') {
      return (
        <button
          type="button"
          onClick={() => router.push(isAuthenticated ? '/upload' : '/login')}
          className={`w-full ${itemClass(active)}`}
          title={showExpanded ? undefined : item.name}
        >
          {content}
        </button>
      )
    }
    return (
      <Link href={item.href} className={itemClass(active)} title={showExpanded ? undefined : item.name} aria-current={active ? 'page' : undefined}>
        {content}
      </Link>
    )
  }

  const GroupLabel = ({ children }: { children: React.ReactNode }) =>
    showExpanded ? (
      <p className="px-3 pt-4 pb-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-text-muted">{children}</p>
    ) : (
      <div className="mx-3 my-3 h-px bg-border-light" aria-hidden="true" />
    )

  return (
    <motion.aside
      initial={false}
      animate={{ width: showExpanded ? 200 : 64 }}
      transition={{ duration: 0.25, ease: 'easeInOut' }}
      // z-[55]: above page-level sticky headers (z-50), below toasts (z-[60]) and modals (z-[9999]).
      className={`hidden md:flex flex-col fixed top-0 left-0 h-screen z-[55]
        bg-background border-r border-border-light
        ${isHovered && !isExpanded ? 'shadow-[8px_0_32px_rgba(0,0,0,0.6)]' : ''}`}
      onMouseEnter={() => !isExpanded && setIsHovered(true)}
      onMouseLeave={() => !isExpanded && setIsHovered(false)}
      aria-label="Main navigation"
    >
      {/* Logo row: h-16 + border-b lines up with the top navbar so the two read as one bar */}
      <div className={`h-16 flex-shrink-0 flex items-center border-b border-border-light ${showExpanded ? 'px-5' : 'justify-center'}`}>
        <Link href="/" aria-label="MuzikaX home" className="flex items-center">
          {showExpanded ? (
            <BrandLogo height={24} responsive={false} />
          ) : (
            <BrandLogo variant="mark" height={22} />
          )}
        </Link>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-hide sidebar-scrollbar-hide px-2 pb-3" style={{ scrollbarWidth: 'none' }}>
        <nav aria-label="Primary">
          {GROUPS.map((group) => (
            <div key={group.label}>
              <GroupLabel>{group.label}</GroupLabel>
              <div className="space-y-0.5">
                {group.hrefs.map((href) => {
                  const item = href === '/upload' ? uploadItem : byHref[href]
                  return item ? <NavLink key={href} item={item} /> : null
                })}
              </div>
            </div>
          ))}

          {/* Offline player: only when offline */}
          {!isOnline && (
            <div className="mt-0.5">
              <NavLink
                item={{
                  name: 'Offline player',
                  href: '/offline',
                  icon: (
                    <svg className="w-6 h-6 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M3 3l18 18M8.5 8.5a5 5 0 000 7M15.5 15.5a5 5 0 00.7-6.3M5.6 5.6a9 9 0 000 12.8M18.4 18.4a9 9 0 001.3-11.1" />
                    </svg>
                  ),
                }}
              />
            </div>
          )}
        </nav>

        {showExpanded && (
          <>
            <GroupLabel>{t('library')}</GroupLabel>
            <div className="space-y-0.5">
              {[
                { href: '/favorites', label: t('favorites') || 'Favorites' },
                { href: '/recently-played', label: t('recentlyPlayed') || 'Recently played' },
              ].map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className={`flex items-center h-9 px-3 rounded-lg text-sm transition-colors ${
                    isActive(l.href) ? 'text-primary bg-surface' : 'text-text-secondary hover:text-text-primary hover:bg-surface'
                  }`}
                >
                  <span className="truncate">{l.label}</span>
                </Link>
              ))}
            </div>

            <GroupLabel>Genres</GroupLabel>
            <div className="flex flex-wrap gap-1.5 px-2">
              {categories.map((cat) => (
                <Link
                  key={cat.name}
                  href={cat.href}
                  className="px-2.5 py-1 rounded-full border border-border-light text-xs font-semibold text-text-secondary hover:text-text-primary hover:border-border-strong transition-colors"
                >
                  {cat.name}
                </Link>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Bottom: profile, secondary links, collapse toggle */}
      <div className="flex-shrink-0 border-t border-border-light p-2 space-y-1">
        {showExpanded && isAuthenticated && user && (
          <Link href="/profile" className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-surface transition-colors">
            {user.avatar ? (
              <Image src={user.avatar} alt={user.name} width={32} height={32} className="w-8 h-8 rounded-full object-cover" />
            ) : (
              <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-xs font-extrabold text-on-flame">
                {user.name.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-text-primary truncate">{user.name}</p>
              <p className="text-xs text-text-muted capitalize truncate">{user.role}</p>
            </div>
          </Link>
        )}
        {showExpanded && (
          <div className="flex items-center gap-3 px-3 py-1.5">
            {footerLinks.map((l) => (
              <Link key={l.href} href={l.href} className="text-xs font-semibold text-text-muted hover:text-text-primary transition-colors">
                {l.name}
              </Link>
            ))}
          </div>
        )}
        <button
          onClick={toggleSidebar}
          className={`w-full flex items-center gap-3 h-10 rounded-xl text-text-muted hover:text-text-primary hover:bg-surface transition-colors ${
            showExpanded ? 'px-3' : 'justify-center'
          }`}
          title={isExpanded ? 'Collapse menu' : 'Keep menu open'}
          aria-label={isExpanded ? 'Collapse menu' : 'Keep menu open'}
        >
          <svg className={`w-5 h-5 flex-shrink-0 transition-transform ${isExpanded ? '' : 'rotate-180'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
          </svg>
          {showExpanded && <span className="text-sm font-semibold">{isExpanded ? 'Collapse' : 'Keep open'}</span>}
        </button>
      </div>
    </motion.aside>
  )
}
