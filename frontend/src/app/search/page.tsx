'use client'

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { FiAlertCircle, FiArrowRight, FiPlay, FiSearch } from 'react-icons/fi'
import { useAudioPlayer } from '@/contexts/AudioPlayerContext'
import { useLanguage } from '@/contexts/LanguageContext'
import type { Track as PlayerTrack } from '@/contexts/audioPlayer/types'
import SearchBox from '@/components/search/SearchBox'
import {
  AlbumCard, ArtistCard, PlaylistCard, ResultsSkeleton, TrackRow, compactNumber
} from '@/components/search/ResultCards'
import {
  addRecentSearch,
  searchCatalog,
  type SearchPlaylist,
  type SearchResults,
  type SearchTrack,
  type SearchType
} from '@/services/searchService'

const GENRES = [
  { id: 'afrobeat', name: 'Afrobeat' },
  { id: 'amapiano', name: 'Amapiano' },
  { id: 'afropop', name: 'Afropop' },
  { id: 'hiphop', name: 'Hip Hop' },
  { id: 'rnb', name: 'R&B' },
  { id: 'gospel', name: 'Gospel' },
  { id: 'traditional', name: 'Traditional' },
  { id: 'dancehall', name: 'Dancehall' },
  { id: 'reggae', name: 'Reggae' },
  { id: 'pop', name: 'Pop' },
  { id: 'drill', name: 'Drill' },
  { id: 'trap', name: 'Trap' },
  { id: 'electronic', name: 'Electronic' },
  { id: 'house', name: 'House' },
  { id: 'jazz', name: 'Jazz' },
  { id: 'soul', name: 'Soul' },
  { id: 'lofi', name: 'Lo-Fi' },
  { id: 'ambient', name: 'Ambient' }
]

const TABS: { id: SearchType; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'tracks', label: 'Songs' },
  { id: 'artists', label: 'Artists' },
  { id: 'albums', label: 'Albums' },
  { id: 'playlists', label: 'Playlists' },
  { id: 'mixes', label: 'Mixes' }
]

// Browse tiles: only pages that exist
const BROWSE = [
  { href: '/charts', title: 'Top charts', text: 'What everyone is playing' },
  { href: '/explore', title: 'New releases', text: 'Fresh drops this week' },
  { href: '/artists', title: 'Artists', text: 'Creators to follow' },
  { href: '/albums', title: 'Albums', text: 'Full projects' },
  { href: '/playlists', title: 'Playlists', text: 'Handpicked collections' },
  { href: '/beats', title: 'Beats', text: 'Instrumentals for sale' },
  { href: '/mixes', title: 'DJ mixes', text: 'Long sets and blends' }
]

const EMPTY: SearchResults = { tracks: [], mixes: [], artists: [], albums: [], playlists: [] }

const toPlayerTrack = (t: SearchTrack): PlayerTrack => ({
  id: t.id,
  title: t.title,
  artist: t.artist,
  coverImage: t.coverImage,
  audioUrl: t.audioURL,
  creatorId: t.creatorId,
  plays: t.plays,
  likes: t.likes,
  type: t.type || 'song',
  paymentType: t.paymentType,
  price: t.price,
  creatorWhatsapp: t.creatorWhatsapp
})

function SectionHeader({ title, onMore }: { title: string; onMore?: () => void }) {
  return (
    <div className="mb-3 flex items-end justify-between">
      <h2 className="text-lg font-bold text-foreground sm:text-xl">{title}</h2>
      {onMore && (
        <button
          type="button"
          onClick={onMore}
          className="text-xs font-semibold uppercase tracking-wider text-text-muted transition-colors hover:text-foreground"
        >
          Show all
        </button>
      )}
    </div>
  )
}

function SearchPageContent() {
  const router = useRouter()
  const params = useSearchParams()
  const { t } = useLanguage()
  const { playTrack, currentTrack, isPlaying, togglePlayPause } = useAudioPlayer()

  const query = (params.get('q') || '').trim()
  const genre = params.get('genre') || null
  const tabParam = params.get('type') as SearchType | null
  const tab: SearchType = TABS.some((x) => x.id === tabParam) ? (tabParam as SearchType) : 'all'

  const [reloadKey, setReloadKey] = useState(0)
  // The answer for one request (q|genre|type|reload). Results show only while they
  // match the current request, so a new search never flashes the previous results.
  const [settled, setSettled] = useState<{ key: string; results: SearchResults; error: string | null }>({
    key: '', results: EMPTY, error: null
  })

  /** Change the URL (the single source of truth for q / type / genre) */
  const setParams = useCallback((next: { q?: string; type?: SearchType; genre?: string | null }, push = false) => {
    const sp = new URLSearchParams(params.toString())
    const apply = (key: string, value: string | null | undefined) => {
      if (value === undefined) return
      if (value && !(key === 'type' && value === 'all')) sp.set(key, value)
      else sp.delete(key)
    }
    apply('q', next.q)
    apply('type', next.type)
    apply('genre', next.genre)
    const url = `/search${sp.toString() ? `?${sp.toString()}` : ''}`
    if (push) router.push(url, { scroll: false })
    else router.replace(url, { scroll: false })
  }, [params, router])

  // ---- Fetch results when q / genre / tab change ----
  const hasSearch = !!(query || genre)
  const requestKey = hasSearch ? `${query}|${genre || ''}|${tab}|${reloadKey}` : ''

  useEffect(() => {
    if (!requestKey) return
    const controller = new AbortController()
    searchCatalog({ q: query, genre, type: tab }, controller.signal)
      .then((data) => {
        setSettled({ key: requestKey, results: data, error: null })
        if (query) addRecentSearch(query)
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return
        setSettled({ key: requestKey, results: EMPTY, error: err?.message || 'Search failed. Please try again.' })
      })
    return () => controller.abort()
  }, [requestKey, query, genre, tab])

  const loading = hasSearch && settled.key !== requestKey
  const results = settled.key === requestKey ? settled.results : EMPTY
  const error = settled.key === requestKey ? settled.error : null

  // ---- Playback ----
  const playFrom = (list: SearchTrack[], track: SearchTrack) => {
    if (currentTrack?.id === track.id) {
      togglePlayPause()
      return
    }
    const queue = list.filter((x) => x.audioURL).map(toPlayerTrack)
    playTrack(toPlayerTrack(track), queue)
  }

  const playPlaylist = (playlist: SearchPlaylist) => {
    const queue: PlayerTrack[] = (playlist.tracks || [])
      .filter((x) => x && x.audioURL)
      .map((x) => ({
        id: x.id || x._id,
        title: x.title,
        artist: x.creatorId?.name || playlist.creator || 'MuzikaX',
        coverImage: x.coverURL || x.coverImage || '',
        audioUrl: x.audioURL,
        creatorId: x.creatorId?._id || x.creatorId || '',
        type: 'song' as const,
        paymentType: x.paymentType
      }))
    if (queue.length) playTrack(queue[0], queue)
  }

  const total = results.tracks.length + results.artists.length + results.albums.length +
    results.playlists.length + results.mixes.length
  const genreName = GENRES.find((g) => g.id === genre)?.name

  // Best single match: an artist whose name starts with the query, else the top song
  const topResult = useMemo(() => {
    const q = query.toLowerCase()
    const artist = results.artists[0]
    if (artist && q && artist.name.toLowerCase().startsWith(q)) return { kind: 'artist' as const, artist }
    if (results.tracks[0]) return { kind: 'track' as const, track: results.tracks[0] }
    if (artist) return { kind: 'artist' as const, artist }
    return null
  }, [results, query])


  return (
    <div className="min-h-screen bg-background pb-28 pt-4 md:pt-8">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* ---- Search header ---- */}
        <header className="mb-6">
          <h1 className="mb-4 text-2xl font-black tracking-tight text-foreground sm:text-3xl">Search</h1>
          <SearchBox
            size="lg"
            initialValue={query}
            autoFocus={!hasSearch}
            placeholder={t('searchPlaceholder') || 'What do you want to listen to?'}
            onSearch={(q) => setParams({ q }, true)}
          />
        </header>

        {hasSearch && (
          <>
            {/* ---- Filters: type tabs + genre ---- */}
            <div className="sticky top-0 z-20 md:top-16 -mx-4 mb-6 bg-background/90 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
              <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide">
                {TABS.map((x) => {
                  const selected = tab === x.id
                  return (
                    <button
                      key={x.id}
                      type="button"
                      onClick={() => setParams({ type: x.id })}
                      aria-pressed={selected}
                      className={`h-8 flex-shrink-0 rounded-full px-4 text-sm font-medium transition-colors ${
                        selected
                          ? 'bg-foreground text-background'
                          : 'bg-surface text-text-secondary hover:bg-surface-elevated hover:text-foreground'
                      }`}
                    >
                      {x.label}
                    </button>
                  )
                })}

                <span className="mx-1 h-5 w-px flex-shrink-0 bg-line" aria-hidden />

                <label className="relative flex-shrink-0">
                  <span className="sr-only">Genre</span>
                  <select
                    value={genre || ''}
                    onChange={(e) => setParams({ genre: e.target.value || null })}
                    className={`h-8 cursor-pointer appearance-none rounded-full border pl-4 pr-8 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/40 ${
                      genre
                        ? 'border-primary/50 bg-primary/10 text-primary'
                        : 'border-line bg-surface text-text-secondary hover:text-foreground'
                    }`}
                  >
                    <option value="">Any genre</option>
                    {GENRES.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </select>
                  <svg aria-hidden className="pointer-events-none absolute right-3 top-1/2 h-3 w-3 -translate-y-1/2 text-current" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 4.5 6 7.5l3-3" /></svg>
                </label>
              </div>
            </div>

            {/* ---- Results ---- */}
            {loading ? (
              <ResultsSkeleton />
            ) : error ? (
              <div className="mx-auto max-w-md py-16 text-center">
                <FiAlertCircle className="mx-auto mb-3 h-10 w-10 text-danger" />
                <p className="mb-1 font-semibold text-foreground">Something went wrong</p>
                <p className="mb-5 text-sm text-text-muted">{error}</p>
                <button
                  type="button"
                  onClick={() => setReloadKey((k) => k + 1)}
                  className="rounded-full bg-foreground px-5 py-2 text-sm font-semibold text-background hover:opacity-90"
                >
                  Try again
                </button>
              </div>
            ) : total === 0 ? (
              <div className="mx-auto max-w-md py-16 text-center">
                <FiSearch className="mx-auto mb-3 h-10 w-10 text-text-muted" />
                <p className="mb-1 text-lg font-bold text-foreground">
                  No results{query ? <> for “{query}”</> : null}{genreName ? ` in ${genreName}` : ''}
                </p>
                <p className="text-sm text-text-muted">
                  Check the spelling, use fewer words{genre || tab !== 'all' ? ', or remove a filter' : ''}.
                </p>
                {(genre || tab !== 'all') && (
                  <button
                    type="button"
                    onClick={() => setParams({ genre: null, type: 'all' })}
                    className="mt-5 rounded-full border border-line px-5 py-2 text-sm font-semibold text-foreground hover:bg-surface"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            ) : tab === 'all' ? (
              <div className="space-y-10">
                {/* Top result + songs */}
                {(topResult || results.tracks.length > 0) && (
                  <section className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                    {topResult && (
                      <div>
                        <SectionHeader title="Top result" />
                        {topResult.kind === 'artist' ? (
                          <Link
                            href={`/artists/${topResult.artist.id}`}
                            className="group relative block rounded-2xl bg-surface p-5 transition-colors hover:bg-surface-elevated"
                          >
                            <img
                              src={topResult.artist.avatar || '/brand/avatar-placeholder.svg'}
                              alt=""
                              className="mb-5 h-24 w-24 rounded-full object-cover shadow-xl shadow-black/40"
                            />
                            <p className="mb-1 truncate text-3xl font-black tracking-tight text-foreground">{topResult.artist.name}</p>
                            <p className="text-sm text-text-muted">
                              <span className="mr-2 rounded-full bg-background/60 px-2.5 py-1 text-xs font-semibold capitalize text-foreground">
                                {topResult.artist.type || 'Artist'}
                              </span>
                              {compactNumber(topResult.artist.followers)} followers
                            </p>
                            <FiArrowRight className="absolute bottom-5 right-5 h-6 w-6 text-text-muted transition-transform group-hover:translate-x-1 group-hover:text-foreground" />
                          </Link>
                        ) : (
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() => playFrom(results.tracks, topResult.track)}
                            onKeyDown={(e) => { if (e.key === 'Enter') playFrom(results.tracks, topResult.track) }}
                            className="group relative cursor-pointer rounded-2xl bg-surface p-5 transition-colors hover:bg-surface-elevated"
                          >
                            <img
                              src={topResult.track.coverImage || '/brand/cover-placeholder.svg'}
                              alt=""
                              className="mb-5 h-24 w-24 rounded-lg object-cover shadow-xl shadow-black/40"
                            />
                            <p className="mb-1 truncate text-3xl font-black tracking-tight text-foreground">{topResult.track.title}</p>
                            <p className="text-sm text-text-muted">
                              <span className="mr-2 rounded-full bg-background/60 px-2.5 py-1 text-xs font-semibold text-foreground">
                                {topResult.track.type === 'beat' ? 'Beat' : 'Song'}
                              </span>
                              {topResult.track.artist}
                            </p>
                            <span className="absolute bottom-5 right-5 grid h-12 w-12 translate-y-2 place-items-center rounded-full bg-primary text-on-flame opacity-0 shadow-xl transition-all group-hover:translate-y-0 group-hover:opacity-100">
                              <FiPlay className="ml-0.5 h-5 w-5" />
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {results.tracks.length > 0 && (
                      <div className="min-w-0">
                        <SectionHeader
                          title="Songs"
                          onMore={results.tracks.length > 5 ? () => setParams({ type: 'tracks' }) : undefined}
                        />
                        <div>
                          {results.tracks.slice(0, 5).map((track, i) => (
                            <TrackRow
                              key={track.id}
                              track={track}
                              index={i}
                              query={query}
                              isCurrent={currentTrack?.id === track.id}
                              isPlaying={isPlaying}
                              onPlay={() => playFrom(results.tracks, track)}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </section>
                )}

                {results.artists.length > 0 && (
                  <section>
                    <SectionHeader
                      title="Artists"
                      onMore={results.artists.length > 5 ? () => setParams({ type: 'artists' }) : undefined}
                    />
                    <div className="-mx-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
                      {results.artists.slice(0, 5).map((a) => <ArtistCard key={a.id} artist={a} />)}
                    </div>
                  </section>
                )}

                {results.albums.length > 0 && (
                  <section>
                    <SectionHeader
                      title="Albums"
                      onMore={results.albums.length > 5 ? () => setParams({ type: 'albums' }) : undefined}
                    />
                    <div className="-mx-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
                      {results.albums.slice(0, 5).map((a) => <AlbumCard key={a.id} album={a} />)}
                    </div>
                  </section>
                )}

                {results.playlists.length > 0 && (
                  <section>
                    <SectionHeader
                      title="Playlists"
                      onMore={results.playlists.length > 5 ? () => setParams({ type: 'playlists' }) : undefined}
                    />
                    <div className="-mx-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
                      {results.playlists.slice(0, 5).map((p) => (
                        <PlaylistCard key={p.id} playlist={p} onPlay={() => playPlaylist(p)} />
                      ))}
                    </div>
                  </section>
                )}

                {results.mixes.length > 0 && (
                  <section>
                    <SectionHeader
                      title="Mixes"
                      onMore={results.mixes.length > 5 ? () => setParams({ type: 'mixes' }) : undefined}
                    />
                    {results.mixes.slice(0, 5).map((mix, i) => (
                      <TrackRow
                        key={mix.id}
                        track={mix}
                        index={i}
                        query={query}
                        isCurrent={currentTrack?.id === mix.id}
                        isPlaying={isPlaying}
                        onPlay={() => playFrom(results.mixes, mix)}
                      />
                    ))}
                  </section>
                )}
              </div>
            ) : (
              /* ---- One type: the full list ---- */
              <div>
                {(tab === 'tracks' || tab === 'mixes') && (
                  <div>
                    {(tab === 'tracks' ? results.tracks : results.mixes).map((track, i, list) => (
                      <TrackRow
                        key={track.id}
                        track={track}
                        index={i}
                        query={query}
                        isCurrent={currentTrack?.id === track.id}
                        isPlaying={isPlaying}
                        onPlay={() => playFrom(list, track)}
                      />
                    ))}
                  </div>
                )}
                {tab === 'artists' && (
                  <div className="-mx-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                    {results.artists.map((a) => <ArtistCard key={a.id} artist={a} />)}
                  </div>
                )}
                {tab === 'albums' && (
                  <div className="-mx-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                    {results.albums.map((a) => <AlbumCard key={a.id} album={a} />)}
                  </div>
                )}
                {tab === 'playlists' && (
                  <div className="-mx-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                    {results.playlists.map((p) => (
                      <PlaylistCard key={p.id} playlist={p} onPlay={() => playPlaylist(p)} />
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* ---- Nothing typed yet: browse ---- */}
        {!hasSearch && (
          <div className="space-y-10">
            <section>
              <SectionHeader title="Browse genres" />
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {GENRES.slice(0, 12).map((g, i) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setParams({ genre: g.id }, true)}
                    className="group relative h-24 overflow-hidden rounded-2xl border border-line bg-surface p-4 text-left transition-colors hover:border-border-medium hover:bg-surface-elevated"
                  >
                    <span className="relative z-10 text-base font-bold text-foreground">{g.name}</span>
                    <span
                      aria-hidden
                      className="absolute -bottom-6 -right-6 h-20 w-20 rounded-full opacity-30 blur-xl transition-opacity group-hover:opacity-60"
                      style={{ background: i % 2 ? 'rgb(var(--sun-rgb))' : 'rgb(var(--flame-rgb))' }}
                    />
                  </button>
                ))}
              </div>
            </section>

            <section>
              <SectionHeader title="Explore MuzikaX" />
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {BROWSE.map((b) => (
                  <Link
                    key={b.href}
                    href={b.href}
                    className="group flex items-center justify-between rounded-xl border border-line bg-surface px-4 py-3.5 transition-colors hover:border-border-medium hover:bg-surface-elevated"
                  >
                    <span>
                      <span className="block text-sm font-semibold text-foreground">{b.title}</span>
                      <span className="block text-xs text-text-muted">{b.text}</span>
                    </span>
                    <FiArrowRight className="h-4 w-4 text-text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                  </Link>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  )
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 lg:px-8">
          <div className="mb-4 h-8 w-32 animate-pulse rounded bg-surface" />
          <div className="h-14 animate-pulse rounded-full bg-surface" />
        </div>
      }
    >
      <SearchPageContent />
    </Suspense>
  )
}
