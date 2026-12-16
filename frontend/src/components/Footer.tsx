'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useLanguage } from '../contexts/LanguageContext'
import BrandLogo from './BrandLogo'

export default function Footer() {
  const pathname = usePathname()
  const currentYear = new Date().getFullYear()
  const { t } = useLanguage()
  
  // Hide footer on admin routes, player page, and mobile devices
  const isAdminRoute = pathname?.startsWith('/admin')
  const isPlayerPage = pathname === '/player' || pathname === '/dj' // full-screen routes
  
  if (isAdminRoute || isPlayerPage) {
    return null
  }

  type FooterLink = { name: string; href: string; external?: boolean }
  type FooterSection = { title: string; links: FooterLink[] }

  const footerLinks: FooterSection[] = [
    {
      title: 'Listen',
      links: [
        { name: t('home'), href: '/' },
        { name: t('explore'), href: '/explore' },
        { name: t('charts'), href: '/charts' },
        { name: t('artists'), href: '/artists' },
      ],
    },
    {
      title: 'Create',
      links: [
        { name: t('upload'), href: '/upload' },
        { name: t('beats'), href: '/beats' },
        { name: 'Resources', href: '/resources' },
      ],
    },
    {
      title: 'Support',
      links: [
        { name: t('helpCenter'), href: '/help' },
        { name: 'FAQ', href: '/faq' },
        { name: t('contactUs'), href: '/contact' },
      ],
    },
  ]

  const socials = [
    { name: 'X (Twitter)', href: 'https://twitter.com/muzikax', path: 'M4 4l16 16M20 4L4 20' },
    { name: 'Instagram', href: 'https://instagram.com/muzikax', path: 'M7 3h10a4 4 0 014 4v10a4 4 0 01-4 4H7a4 4 0 01-4-4V7a4 4 0 014-4zm5 5a4 4 0 100 8 4 4 0 000-8zm5.5-1.5h.01' },
    { name: 'Facebook', href: 'https://facebook.com/muzikax', path: 'M15 3h-2.5A4.5 4.5 0 008 7.5V10H5.5v4H8v7h4v-7h3l.5-4H12V7.5A1 1 0 0113 6.5h2V3z' },
    { name: 'YouTube', href: 'https://youtube.com/@muzikax', path: 'M21.6 7.2a2.5 2.5 0 00-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4a2.5 2.5 0 00-1.8 1.8C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 001.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 001.8-1.8c.4-1.6.4-4.8.4-4.8s0-3.2-.4-4.8zM10 15V9l5 3-5 3z' },
  ]

  return (
    <footer className="hidden md:block w-full flex-shrink-0 bg-background">
      {/* Imigongo Weave strip: brand edge */}
      <div aria-hidden="true" className="h-4 bg-weave-strip bg-repeat-x" style={{ backgroundSize: 'auto 100%' }} />

      <div className="border-t border-border-light">
        <div className="max-w-6xl mx-auto px-6 lg:px-10 pt-12 pb-8">
          <div className="grid grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr] gap-x-10 gap-y-10">
            {/* Brand */}
            <div className="col-span-2 lg:col-span-1 max-w-sm">
              <Link href="/" className="inline-flex" aria-label="MuzikaX home">
                <BrandLogo height={28} responsive={false} />
              </Link>
              <p className="mt-4 font-display font-semibold text-[20px] leading-[26px] text-text-primary">
                Africa&apos;s sound. Worldwide.
              </p>
              <p className="mt-2 text-sm text-text-secondary leading-relaxed">
                Stream free, discover new artists first and help creators across Africa get seen and paid.
              </p>
              <div className="mt-5 flex items-center gap-2">
                {socials.map((s) => (
                  <a
                    key={s.name}
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={s.name}
                    title={s.name}
                    className="w-10 h-10 rounded-full border border-border-medium flex items-center justify-center text-text-secondary hover:text-text-primary hover:border-border-strong transition-colors"
                  >
                    <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">
                      <path d={s.path} />
                    </svg>
                  </a>
                ))}
              </div>
            </div>

            {/* Link columns */}
            {footerLinks.map((section) => (
              <nav key={section.title} aria-label={section.title}>
                <h3 className="eyebrow mb-4">{section.title}</h3>
                <ul className="space-y-2.5">
                  {section.links.map((link) => (
                    <li key={link.href}>
                      <Link href={link.href} className="text-sm text-text-secondary hover:text-text-primary transition-colors">
                        {link.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>

          {/* Bottom bar */}
          <div className="mt-12 pt-6 border-t border-border-light flex flex-col lg:flex-row items-center justify-between gap-4 text-xs text-text-muted">
            <p>© {currentYear} MuzikaX · Built in Kigali, with the scene.</p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <Link href="/terms" className="hover:text-text-primary transition-colors">{t('termsOfUse')}</Link>
              <Link href="/privacy" className="hover:text-text-primary transition-colors">{t('privacyPolicy')}</Link>
              <Link href="/copyright" className="hover:text-text-primary transition-colors">{t('copyright')}</Link>
              <a href="mailto:info@muzikax.com" className="hover:text-text-primary transition-colors">info@muzikax.com</a>
              <a href="tel:+250793828834" className="hover:text-text-primary transition-colors tabular-nums">+250 793 828 834</a>
            </div>
          </div>
        </div>
      </div>
    </footer>
  )
}
