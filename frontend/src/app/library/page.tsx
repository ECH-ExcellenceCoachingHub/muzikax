'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  FiBarChart2, FiChevronRight, FiClock, FiDollarSign, FiEdit2, FiHeart, FiList,
  FiMusic, FiPause, FiPlay, FiPlus, FiSettings, FiUpload, FiUsers
} from 'react-icons/fi'
import { useAuth } from '@/contexts/AuthContext'
import { useAudioPlayer } from '@/contexts/AudioPlayerContext'
import type { Track as PlayerTrack } from '@/contexts/audioPlayer/types'
import { apiJson } from '@/lib/apiClient'
import { getAccessToken } from '@/lib/authTokens'
import { getCreatorTracks, getUserFollowers, getUserFollowing, getUserProfile } from '@/services/userService'
import { getRecentlyPlayed } from '@/services/recentlyPlayedService'
import { compactNumber, PlayingBars } from '@/components/search/ResultCards'

// ---------------------------------------------------------------------------
// Types and helpers
// ---------------------------------------------------------------------------
interface Profile {
  id: string
  name: string
  avatar?: string
  role?: string
  creatorType?: string
  followersCount: number
  followingCount: number
}

interface Person {
  _id: string
  name: string
  avatar?: string
  role?: string
  creatorType?: string
  followersCount?: number
}

interface LibTrack {
  id: string
  title: string
  artist: string
  cover: string
  audio: string
  creatorId?: string
  type?: 'song' | 'beat' | 'mix'
  plays?: number
  likes?: number
  paymentType?: 'free' | 'paid'
  price?: number
}

interface Analytics {
  totalPlays: number
  totalUniquePlays: number
  monthlyListeners: number
  totalLikes: number
}

type Tab = 'overview' | 'playlists' | 'liked' | 'artists' | 'recent' | 'uploads' | 'followers'

// Old ?tab= values still used by links elsewhere in the app
const LEGACY_TABS: Record<string, Tab> = {
  tracks: 'uploads',
  recentlyPlayed: 'recent',
  following: 'artists',
  analytics: 'overview'
}

// Tracks arrive in several shapes (favorites, history, uploads): normalise them once
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const toLibTrack = (t: any, fallbackArtist = ''): LibTrack => ({
  id: String(t.id || t._id),
  title: t.title || 'Untitled',
  artist: t.artist || (t.creatorId && typeof t.creatorId === 'object' ? t.creatorId.name : '') || fallbackArtist,
  cover: t.coverImage || t.coverURL || '',
  audio: t.audioUrl || t.audioURL || '',
  creatorId: t.creatorId && typeof t.creatorId === 'object' ? t.creatorId._id : t.creatorId,
  type: t.type,
  plays: t.plays,
  likes: t.likes,
  paymentType: t.paymentType,
  price: t.price
})

const toPlayerTrack = (t: LibTrack): PlayerTrack => ({
  id: t.id,
  title: t.title,
  artist: t.artist,
  coverImage: t.cover,
  audioUrl: t.audio,
  creatorId: t.creatorId,
  type: t.type || 'song',
  plays: t.plays,
  likes: t.likes,
  paymentType: t.paymentType,
  price: t.price
})

// ---------------------------------------------------------------------------
// Small building blocks
// ---------------------------------------------------------------------------
function Section({ title, href, linkLabel = 'Show all', children }: {
  title: string
  href?: string | (() => void)
  linkLabel?: string
  children: React.ReactNode
}) {
  return (
    <section>
      <div className="mb-3 flex items-end justify-between">
        <h2 className="text-lg font-bold text-foreground">{title}</h2>
        {typeof href === 'string' ? (
          <Link href={href} className="text-xs font-semibold uppercase tracking-wider text-text-muted hover:text-foreground">
            {linkLabel}
          </Link>
        ) : href ? (
          <button type="button" onClick={href} className="text-xs font-semibold uppercase tracking-wider text-text-muted hover:text-foreground">
            {linkLabel}
          </button>
        ) : null}
      </div>
      {children}
    </section>
  )
}

function EmptyState({ icon, title, text, action }: {
  icon: React.ReactNode
  title: string
  text: string
  action?: { label: string; href: string }
}) {
  return (
    <div className="rounded-2xl border border-dashed border-line px-6 py-14 text-center">
      <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-surface text-text-muted">{icon}</div>
      <p className="mb-1 font-semibold text-foreground">{title}</p>
      <p className="mx-auto max-w-sm text-sm text-text-muted">{text}</p>
      {action && (
        <Link
          href={action.href}
          className="mt-5 inline-flex rounded-full bg-foreground px-5 py-2 text-sm font-semibold text-background hover:opacity-90"
        >
          {action.label}
        </Link>
      )}
    </div>
  )
}

function Avatar({ src, name, size = 'h-12 w-12', className = '' }: { src?: string; name: string; size?: string; className?: string }) {
  return src ? (
    <img src={src} alt="" className={`${size} flex-shrink-0 rounded-full bg-surface object-cover ${className}`} />
  ) : (
    <span className={`${size} grid flex-shrink-0 place-items-center rounded-full bg-primary font-bold text-on-flame ${className}`}>
      {name.charAt(0).toUpperCase()}
    </span>
  )
}

/** Compact track row with play/pause and now-playing state */
function TrackLine({ track, index, list, meta }: {
  track: LibTrack
  index: number
  list: LibTrack[]
  meta?: React.ReactNode
}) {
  const { playTrack, currentTrack, isPlaying, togglePlayPause } = useAudioPlayer()
  const router = useRouter()
  const isCurrent = currentTrack?.id === track.id

  const play = () => {
    if (isCurrent) return togglePlayPause()
    if (!track.audio) return router.push(`/tracks/${track.id}`)
    playTrack(toPlayerTrack(track), list.filter((x) => x.audio).map(toPlayerTrack))
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={play}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); play() } }}
      className={`group grid grid-cols-[2rem_1fr_auto] items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-surface-elevated focus-visible:bg-surface-elevated focus-visible:outline-none ${isCurrent ? 'bg-surface-elevated/70' : ''}`}
    >
      <span className="flex h-8 w-8 items-center justify-center text-sm tabular-nums text-text-muted">
        <span className="group-hover:hidden">
          {isCurrent && isPlaying ? <PlayingBars /> : <span className={isCurrent ? 'text-primary' : ''}>{index + 1}</span>}
        </span>
        <span className="hidden text-foreground group-hover:inline">
          {isCurrent && isPlaying ? <FiPause className="h-4 w-4" /> : <FiPlay className="h-4 w-4" />}
        </span>
      </span>
      <span className="flex min-w-0 items-center gap-3">
        <img src={track.cover || '/brand/cover-placeholder.svg'} alt="" loading="lazy" className="h-11 w-11 flex-shrink-0 rounded-md bg-surface object-cover" />
        <span className="min-w-0">
          <span className={`block truncate text-sm font-medium ${isCurrent ? 'text-primary' : 'text-foreground'}`}>{track.title}</span>
          <span className="block truncate text-xs text-text-muted">{track.artist || (track.type === 'beat' ? 'Beat' : 'Song')}</span>
        </span>
      </span>
      <span className="text-xs tabular-nums text-text-muted">{meta}</span>
    </div>
  )
}

function TrackList({ tracks, meta }: { tracks: LibTrack[]; meta?: (t: LibTrack) => React.ReactNode }) {
  return (
    <div>
      {tracks.map((t, i) => <TrackLine key={`${t.id}-${i}`} track={t} index={i} list={tracks} meta={meta?.(t)} />)}
    </div>
  )
}

function PersonList({ people }: { people: Person[] }) {
  return (
    <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
      {people.map((p) => (
        <Link
          key={p._id}
          href={p.role === 'creator' ? `/artists/${p._id}` : `/profile/${p._id}`}
          className="group flex items-center gap-3 rounded-xl p-2.5 transition-colors hover:bg-surface-elevated"
        >
          <Avatar src={p.avatar} name={p.name} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-foreground">{p.name}</span>
            <span className="block truncate text-xs capitalize text-text-muted">
              {p.role === 'creator' ? p.creatorType || 'Artist' : 'Listener'}
              {p.followersCount ? ` · ${compactNumber(p.followersCount)} followers` : ''}
            </span>
          </span>
          <FiChevronRight className="h-4 w-4 text-text-muted opacity-0 transition-opacity group-hover:opacity-100" />
        </Link>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
function LibraryContent() {
  const router = useRouter()
  const params = useSearchParams()
  const { isLoading: authLoading } = useAuth()
  const { favorites, playlists, favoritesLoading, createPlaylist, playTrack } = useAudioPlayer()

  const rawTab = params.get('tab') || 'overview'
  const tab: Tab = (LEGACY_TABS[rawTab] || rawTab) as Tab

  const [profile, setProfile] = useState<Profile | null>(null)
  const [uploads, setUploads] = useState<LibTrack[]>([])
  const [recent, setRecent] = useState<LibTrack[]>([])
  const [followers, setFollowers] = useState<Person[]>([])
  const [following, setFollowing] = useState<Person[]>([])
  const [analytics, setAnalytics] = useState<Analytics | null>(null)
  const [loading, setLoading] = useState(true)
  const [newPlaylist, setNewPlaylist] = useState<string | null>(null)

  const isCreator = profile?.role === 'creator'

  // ---- Load everything in parallel; each part fails on its own ----
  useEffect(() => {
    if (authLoading) return
    if (!getAccessToken()) {
      router.replace('/login?redirect=/library')
      return
    }
    let alive = true
    ;(async () => {
      const me = await getUserProfile().catch(() => null)
      if (!alive) return
      if (!me) {
        router.replace('/login?redirect=/library')
        return
      }
      const p: Profile = {
        id: me.id || me._id,
        name: me.name,
        avatar: me.avatar,
        role: me.role,
        creatorType: me.creatorType,
        followersCount: me.followersCount || 0,
        followingCount: me.followingCount || 0
      }
      setProfile(p)
      setLoading(false)

      const creator = p.role === 'creator'
      const [rec, fol, fng, ups, stats] = await Promise.allSettled([
        getRecentlyPlayed(),
        getUserFollowers(p.id),
        getUserFollowing(p.id),
        creator ? getCreatorTracks() : Promise.resolve([]),
        creator ? apiJson<Analytics>('/api/creator/analytics') : Promise.resolve(null)
      ])
      if (!alive) return
      if (rec.status === 'fulfilled') setRecent((rec.value || []).map((t) => toLibTrack(t)))
      if (fol.status === 'fulfilled') setFollowers(fol.value || [])
      if (fng.status === 'fulfilled') setFollowing(fng.value || [])
      if (ups.status === 'fulfilled') setUploads((ups.value || []).map((t) => toLibTrack(t, p.name)))
      if (stats.status === 'fulfilled') setAnalytics(stats.value)
    })()
    return () => { alive = false }
  }, [authLoading, router])

  const liked = useMemo(() => (favorites || []).map((t) => toLibTrack(t)), [favorites])
  const followingCreators = useMemo(() => following.filter((p) => p.role === 'creator'), [following])

  const setTab = (next: Tab) => router.replace(next === 'overview' ? '/library' : `/library?tab=${next}`, { scroll: false })

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'playlists', label: 'Playlists', count: playlists.length },
    { id: 'liked', label: 'Liked songs', count: liked.length },
    { id: 'artists', label: 'Artists', count: followingCreators.length },
    { id: 'recent', label: 'Recently played' },
    ...(isCreator
      ? [
          { id: 'uploads' as Tab, label: 'Your uploads', count: uploads.length },
          { id: 'followers' as Tab, label: 'Followers', count: profile?.followersCount }
        ]
      : [])
  ]

  // ---- Loading ----
  if (authLoading || loading || !profile) {
    return (
      <div className="mx-auto max-w-6xl animate-pulse px-4 pt-8 sm:px-6 lg:px-8">
        <div className="mb-8 flex items-center gap-4">
          <div className="h-16 w-16 rounded-full bg-surface" />
          <div className="space-y-2">
            <div className="h-6 w-40 rounded bg-surface" />
            <div className="h-3 w-56 rounded bg-surface" />
          </div>
        </div>
        <div className="mb-8 flex gap-2">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-8 w-24 rounded-full bg-surface" />)}</div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-20 rounded-xl bg-surface" />)}</div>
      </div>
    )
  }

  const shortcuts = [
    {
      label: 'Liked songs', sub: `${liked.length} ${liked.length === 1 ? 'song' : 'songs'}`,
      icon: <FiHeart className="h-5 w-5" />, onClick: () => setTab('liked'), accent: true
    },
    { label: 'Playlists', sub: `${playlists.length} created`, icon: <FiList className="h-5 w-5" />, onClick: () => setTab('playlists') },
    { label: 'Recently played', sub: 'Your history', icon: <FiClock className="h-5 w-5" />, onClick: () => setTab('recent') },
    { label: 'Artists', sub: `${followingCreators.length} followed`, icon: <FiUsers className="h-5 w-5" />, onClick: () => setTab('artists') }
  ]

  return (
    <div className="min-h-screen bg-background pb-28 pt-4 md:pt-8">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* ---- Header: who you are + the two actions that matter ---- */}
        <header className="mb-6 flex items-center gap-3 sm:gap-4">
          <Avatar src={profile.avatar} name={profile.name} size="h-14 w-14 sm:h-16 sm:w-16" className="text-xl" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-text-muted">Your library</p>
            <h1 className="truncate text-2xl font-black tracking-tight text-foreground sm:text-3xl">{profile.name}</h1>
            <p className="truncate text-sm text-text-muted">
              {isCreator && <span className="capitalize">{profile.creatorType || 'Creator'} · </span>}
              {compactNumber(profile.followersCount)} followers · {compactNumber(followingCreators.length || profile.followingCount)} following
            </p>
          </div>
          <div className="flex flex-shrink-0 items-center gap-2">
            {/* On phones the bottom bar already has Upload */}
            {isCreator && (
              <Link
                href="/upload"
                className="hidden sm:inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-on-flame transition-colors hover:bg-primary-hover"
              >
                <FiUpload className="h-4 w-4" /> Upload
              </Link>
            )}
            <Link
              href="/edit-profile"
              aria-label="Edit profile"
              className="grid h-10 w-10 place-items-center rounded-full border border-line text-text-secondary transition-colors hover:bg-surface hover:text-foreground"
            >
              <FiEdit2 className="h-4 w-4" />
            </Link>
            <Link
              href="/settings"
              aria-label="Settings"
              className="grid h-10 w-10 place-items-center rounded-full border border-line text-text-secondary transition-colors hover:bg-surface hover:text-foreground"
            >
              <FiSettings className="h-4 w-4" />
            </Link>
          </div>
        </header>

        {/* ---- Tabs ---- */}
        <nav
          aria-label="Library sections"
          className="sticky top-0 z-20 -mx-4 mb-6 bg-background/90 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6 md:top-16 lg:-mx-8 lg:px-8"
        >
          <div className="flex gap-2 overflow-x-auto scrollbar-hide">
            {tabs.map((x) => {
              const selected = tab === x.id
              return (
                <button
                  key={x.id}
                  type="button"
                  onClick={() => setTab(x.id)}
                  aria-current={selected ? 'page' : undefined}
                  className={`inline-flex h-8 flex-shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-colors ${
                    selected ? 'bg-foreground text-background' : 'bg-surface text-text-secondary hover:bg-surface-elevated hover:text-foreground'
                  }`}
                >
                  {x.label}
                  {!!x.count && <span className={`text-xs ${selected ? 'opacity-70' : 'text-text-muted'}`}>{compactNumber(x.count)}</span>}
                </button>
              )
            })}
          </div>
        </nav>

        {/* ================= Overview ================= */}
        {tab === 'overview' && (
          <div className="space-y-10">
            {/* Shortcuts */}
            <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
              {shortcuts.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={s.onClick}
                  className="group flex items-center gap-3 rounded-xl bg-surface p-2.5 pr-3 text-left transition-colors hover:bg-surface-elevated"
                >
                  <span className={`grid h-12 w-12 flex-shrink-0 place-items-center rounded-lg ${s.accent ? 'bg-primary text-on-flame' : 'bg-surface-overlay text-foreground'}`}>
                    {s.icon}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-foreground">{s.label}</span>
                    <span className="block truncate text-xs text-text-muted">{s.sub}</span>
                  </span>
                </button>
              ))}
            </div>

            {/* Recently played: quick covers */}
            {recent.length > 0 && (
              <Section title="Jump back in" href={() => setTab('recent')}>
                <div className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 scrollbar-hide sm:mx-0 sm:grid sm:grid-cols-4 sm:px-0 lg:grid-cols-6">
                  {recent.slice(0, 6).map((t, i, list) => (
                    <button
                      key={`${t.id}-${i}`}
                      type="button"
                      onClick={() => t.audio
                        ? playTrack(toPlayerTrack(t), list.filter((x) => x.audio).map(toPlayerTrack))
                        : router.push(`/tracks/${t.id}`)}
                      className="group w-32 flex-shrink-0 rounded-xl p-2 text-left transition-colors hover:bg-surface-elevated sm:w-auto"
                    >
                      <span className="relative mb-2 block aspect-square overflow-hidden rounded-lg bg-surface shadow-md shadow-black/30">
                        <img src={t.cover || '/brand/cover-placeholder.svg'} alt="" loading="lazy" className="h-full w-full object-cover" />
                        <span className="absolute bottom-1.5 right-1.5 grid h-9 w-9 translate-y-1 place-items-center rounded-full bg-primary text-on-flame opacity-0 shadow-lg transition-all group-hover:translate-y-0 group-hover:opacity-100">
                          <FiPlay className="ml-0.5 h-4 w-4" />
                        </span>
                      </span>
                      <span className="block truncate text-sm font-medium text-foreground">{t.title}</span>
                      <span className="block truncate text-xs text-text-muted">{t.artist}</span>
                    </button>
                  ))}
                </div>
              </Section>
            )}

            {/* Creator snapshot */}
            {isCreator && (
              <Section title="Your music" href="/profile/analytics" linkLabel="Full analytics">
                <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                  <div className="grid grid-cols-2 gap-2 self-start">
                    {[
                      { label: 'Total plays', value: analytics?.totalPlays, icon: <FiPlay className="h-3.5 w-3.5" /> },
                      { label: 'Monthly listeners', value: analytics?.monthlyListeners, icon: <FiUsers className="h-3.5 w-3.5" /> },
                      { label: 'Likes', value: analytics?.totalLikes, icon: <FiHeart className="h-3.5 w-3.5" /> },
                      { label: 'Tracks', value: uploads.length, icon: <FiMusic className="h-3.5 w-3.5" /> }
                    ].map((s) => (
                      <div key={s.label} className="rounded-xl bg-surface p-4">
                        <p className="mb-1 flex items-center gap-1.5 text-xs text-text-muted">{s.icon}{s.label}</p>
                        <p className="text-2xl font-black tabular-nums text-foreground">{s.value == null ? '—' : compactNumber(s.value)}</p>
                      </div>
                    ))}
                    <Link
                      href="/monetization"
                      className="col-span-2 flex items-center justify-between rounded-xl border border-line px-4 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-surface"
                    >
                      <span className="flex items-center gap-2"><FiDollarSign className="h-4 w-4 text-success" /> Earnings & payouts</span>
                      <FiChevronRight className="h-4 w-4 text-text-muted" />
                    </Link>
                  </div>
                  <div className="min-w-0">
                    {uploads.length ? (
                      <>
                        <TrackList
                          tracks={[...uploads].sort((a, b) => (b.plays || 0) - (a.plays || 0)).slice(0, 5)}
                          meta={(t) => `${compactNumber(t.plays)} plays`}
                        />
                        {uploads.length > 5 && (
                          <button type="button" onClick={() => setTab('uploads')} className="mt-2 px-2 text-sm font-semibold text-text-muted hover:text-foreground">
                            See all {uploads.length} uploads
                          </button>
                        )}
                      </>
                    ) : (
                      <EmptyState
                        icon={<FiUpload className="h-5 w-5" />}
                        title="No uploads yet"
                        text="Share your first track and it will show up here with its stats."
                        action={{ label: 'Upload a track', href: '/upload' }}
                      />
                    )}
                  </div>
                </div>
              </Section>
            )}

            {/* Playlists preview */}
            {playlists.length > 0 && (
              <Section title="Your playlists" href={() => setTab('playlists')}>
                <PlaylistGrid playlists={playlists.slice(0, 6)} />
              </Section>
            )}

            {/* Nothing yet: point a new listener somewhere useful */}
            {!recent.length && !liked.length && !playlists.length && !isCreator && (
              <EmptyState
                icon={<FiMusic className="h-5 w-5" />}
                title="Your library is empty"
                text="Songs you like, playlists you make and artists you follow will all live here."
                action={{ label: 'Discover music', href: '/explore' }}
              />
            )}
          </div>
        )}

        {/* ================= Playlists ================= */}
        {tab === 'playlists' && (
          <div>
            <div className="mb-4 flex items-center justify-between gap-3">
              <p className="text-sm text-text-muted">{playlists.length} {playlists.length === 1 ? 'playlist' : 'playlists'}</p>
              {newPlaylist === null && (
                <button
                  type="button"
                  onClick={() => setNewPlaylist('')}
                  className="inline-flex h-9 items-center gap-2 rounded-full bg-foreground px-4 text-sm font-semibold text-background hover:opacity-90"
                >
                  <FiPlus className="h-4 w-4" /> New playlist
                </button>
              )}
            </div>
            {newPlaylist !== null && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!newPlaylist.trim()) return
                  createPlaylist(newPlaylist.trim())
                  setNewPlaylist(null)
                }}
                className="mb-5 flex gap-2"
              >
                <input
                  autoFocus
                  value={newPlaylist}
                  onChange={(e) => setNewPlaylist(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Escape') setNewPlaylist(null) }}
                  placeholder="Playlist name"
                  maxLength={100}
                  className="h-10 flex-1 rounded-full border border-line bg-surface px-4 text-sm text-foreground placeholder:text-text-muted focus:border-primary/60 focus:outline-none focus:ring-4 focus:ring-primary/15"
                />
                <button type="submit" className="h-10 rounded-full bg-primary px-5 text-sm font-semibold text-on-flame hover:bg-primary-hover">Create</button>
                <button type="button" onClick={() => setNewPlaylist(null)} className="h-10 rounded-full px-4 text-sm font-medium text-text-muted hover:text-foreground">Cancel</button>
              </form>
            )}
            {playlists.length ? (
              <PlaylistGrid playlists={playlists} />
            ) : (
              <EmptyState icon={<FiList className="h-5 w-5" />} title="No playlists yet" text="Create a playlist and add songs to it from any track's menu." />
            )}
          </div>
        )}

        {/* ================= Liked songs ================= */}
        {tab === 'liked' && (
          favoritesLoading ? (
            <p className="py-10 text-center text-sm text-text-muted">Loading liked songs…</p>
          ) : liked.length ? (
            <div>
              <div className="mb-4 flex items-center justify-between">
                <p className="text-sm text-text-muted">{liked.length} {liked.length === 1 ? 'song' : 'songs'}</p>
                <button
                  type="button"
                  onClick={() => {
                    const list = liked.filter((t) => t.audio).map(toPlayerTrack)
                    if (list.length) playTrack(list[0], list)
                  }}
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-on-flame hover:bg-primary-hover"
                >
                  <FiPlay className="h-4 w-4" /> Play all
                </button>
              </div>
              <TrackList tracks={liked} />
            </div>
          ) : (
            <EmptyState icon={<FiHeart className="h-5 w-5" />} title="Songs you like will appear here" text="Tap the heart on any song to save it." action={{ label: 'Find songs', href: '/explore' }} />
          )
        )}

        {/* ================= Artists you follow ================= */}
        {tab === 'artists' && (
          followingCreators.length ? (
            <PersonList people={followingCreators} />
          ) : (
            <EmptyState icon={<FiUsers className="h-5 w-5" />} title="Follow your first artist" text="Follow artists to see their new releases first." action={{ label: 'Browse artists', href: '/artists' }} />
          )
        )}

        {/* ================= Recently played ================= */}
        {tab === 'recent' && (
          recent.length ? (
            <TrackList tracks={recent} />
          ) : (
            <EmptyState icon={<FiClock className="h-5 w-5" />} title="Nothing played yet" text="Songs you listen to will show up here." action={{ label: 'Start listening', href: '/explore' }} />
          )
        )}

        {/* ================= Uploads (creators) ================= */}
        {tab === 'uploads' && isCreator && (
          uploads.length ? (
            <div>
              <div className="mb-4 flex items-center justify-between">
                <p className="text-sm text-text-muted">{uploads.length} {uploads.length === 1 ? 'upload' : 'uploads'}</p>
                <Link href="/profile/analytics" className="inline-flex items-center gap-1.5 text-sm font-semibold text-text-muted hover:text-foreground">
                  <FiBarChart2 className="h-4 w-4" /> Analytics
                </Link>
              </div>
              <TrackList
                tracks={uploads}
                meta={(t) => (
                  <span className="flex items-center gap-3">
                    <span>{compactNumber(t.plays)} plays</span>
                    <Link
                      href={`/edit-track/${t.id}`}
                      onClick={(e) => e.stopPropagation()}
                      aria-label={`Edit ${t.title}`}
                      className="grid h-8 w-8 place-items-center rounded-full text-text-muted hover:bg-surface hover:text-foreground"
                    >
                      <FiEdit2 className="h-3.5 w-3.5" />
                    </Link>
                  </span>
                )}
              />
            </div>
          ) : (
            <EmptyState icon={<FiUpload className="h-5 w-5" />} title="No uploads yet" text="Upload a song, beat or mix to start building your audience." action={{ label: 'Upload a track', href: '/upload' }} />
          )
        )}

        {/* ================= Followers (creators) ================= */}
        {tab === 'followers' && isCreator && (
          followers.length ? (
            <PersonList people={followers} />
          ) : (
            <EmptyState icon={<FiUsers className="h-5 w-5" />} title="No followers yet" text="Share your profile link so listeners can follow you." />
          )
        )}

        {/* Footer links, kept out of the way */}
        <footer className="mt-16 flex flex-wrap gap-x-5 gap-y-2 border-t border-line pt-6 text-xs text-text-muted">
          <Link href="/help" className="hover:text-foreground">Help</Link>
          <Link href="/contact" className="hover:text-foreground">Contact</Link>
          <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
          <Link href="/terms" className="hover:text-foreground">Terms</Link>
        </footer>
      </div>
    </div>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function PlaylistGrid({ playlists }: { playlists: any[] }) {
  return (
    <div className="-mx-2 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
      {playlists.map((p) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const covers: string[] = (p.tracks || []).map((t: any) => t.coverImage || t.coverURL).filter(Boolean).slice(0, 4)
        const count = p.tracks?.length || 0
        return (
          <Link key={p.id} href={`/playlists/${p.id}`} className="group rounded-xl p-2 transition-colors hover:bg-surface-elevated">
            <span className="mb-2 block aspect-square overflow-hidden rounded-lg bg-surface shadow-md shadow-black/30">
              {covers.length >= 4 ? (
                <span className="grid h-full w-full grid-cols-2">
                  {covers.map((c, i) => <img key={i} src={c} alt="" loading="lazy" className="h-full w-full object-cover" />)}
                </span>
              ) : covers.length ? (
                <img src={covers[0]} alt="" loading="lazy" className="h-full w-full object-cover" />
              ) : (
                <span className="grid h-full w-full place-items-center text-text-muted"><FiMusic className="h-8 w-8" /></span>
              )}
            </span>
            <span className="block truncate text-sm font-medium text-foreground">{p.name}</span>
            <span className="block truncate text-xs text-text-muted">{count} {count === 1 ? 'song' : 'songs'}</span>
          </Link>
        )
      })}
    </div>
  )
}

export default function LibraryPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <LibraryContent />
    </Suspense>
  )
}
