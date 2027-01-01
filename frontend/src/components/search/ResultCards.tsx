'use client'

import Link from 'next/link'
import { FiPlay, FiPause } from 'react-icons/fi'
import type { SearchAlbum, SearchArtist, SearchPlaylist, SearchTrack } from '../../services/searchService'
import HighlightMatch from './HighlightMatch'

export const compactNumber = (n: number | undefined) =>
  new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n || 0)

/** Three bars that bounce while a track plays */
export function PlayingBars() {
  return (
    <span className="flex h-4 items-end gap-[2px]" aria-label="Now playing">
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          className="w-[3px] rounded-sm bg-primary animate-[eq_0.9s_ease-in-out_infinite]"
          style={{ animationDelay: `${delay}ms`, height: '100%' }}
        />
      ))}
    </span>
  )
}

// ---------------------------------------------------------------------------
// Track row (songs, beats and mixes)
// ---------------------------------------------------------------------------
export function TrackRow({
  track, index, query, isCurrent, isPlaying, onPlay
}: {
  track: SearchTrack
  index: number
  query: string
  isCurrent: boolean
  isPlaying: boolean
  onPlay: () => void
}) {
  const showBars = isCurrent && isPlaying
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onPlay}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPlay() } }}
      className={`group grid grid-cols-[2rem_1fr_auto] items-center gap-3 rounded-xl px-2 py-2 transition-colors sm:grid-cols-[2rem_1fr_auto_auto] sm:px-3
        hover:bg-surface-elevated focus-visible:bg-surface-elevated focus-visible:outline-none ${isCurrent ? 'bg-surface-elevated/70' : ''}`}
    >
      {/* Number, or play/pause on hover */}
      <div className="flex h-8 w-8 items-center justify-center text-sm tabular-nums text-text-muted">
        {showBars ? (
          <span className="group-hover:hidden"><PlayingBars /></span>
        ) : (
          <span className={`group-hover:hidden ${isCurrent ? 'text-primary' : ''}`}>{index + 1}</span>
        )}
        <span className="hidden text-foreground group-hover:inline">
          {showBars ? <FiPause className="h-4 w-4" /> : <FiPlay className="h-4 w-4" />}
        </span>
      </div>

      <div className="flex min-w-0 items-center gap-3">
        <img
          src={track.coverImage || '/brand/cover-placeholder.svg'}
          alt=""
          loading="lazy"
          className="h-11 w-11 flex-shrink-0 rounded-md bg-surface object-cover"
        />
        <div className="min-w-0">
          <p className={`truncate text-sm font-medium ${isCurrent ? 'text-primary' : 'text-foreground'}`}>
            <HighlightMatch text={track.title} query={query} />
          </p>
          <div className="flex min-w-0 items-center gap-1.5 text-xs text-text-muted">
            {track.type === 'beat' && (
              <span className="rounded bg-surface-overlay px-1 py-px text-[10px] font-semibold uppercase text-text-secondary">Beat</span>
            )}
            {track.type === 'mix' && (
              <span className="rounded bg-surface-overlay px-1 py-px text-[10px] font-semibold uppercase text-text-secondary">Mix</span>
            )}
            {track.creatorId ? (
              <Link
                href={`/artists/${track.creatorId}`}
                onClick={(e) => e.stopPropagation()}
                className="truncate hover:text-foreground hover:underline"
              >
                {track.artist}
              </Link>
            ) : (
              <span className="truncate">{track.artist}</span>
            )}
          </div>
        </div>
      </div>

      <span className="hidden text-xs tabular-nums text-text-muted sm:block">{compactNumber(track.plays)} plays</span>

      <div className="flex justify-end">
        {track.paymentType === 'paid' ? (
          <span className="whitespace-nowrap rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary">
            RWF {(track.price || 0).toLocaleString('en-US')}
          </span>
        ) : (
          <span className="text-xs tabular-nums text-text-muted sm:hidden">{compactNumber(track.plays)}</span>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------
export function ArtistCard({ artist }: { artist: SearchArtist }) {
  return (
    <Link
      href={`/artists/${artist.id}`}
      className="group flex flex-col items-center rounded-2xl p-3 text-center transition-colors hover:bg-surface-elevated focus-visible:bg-surface-elevated focus-visible:outline-none"
    >
      <img
        src={artist.avatar || '/brand/avatar-placeholder.svg'}
        alt=""
        loading="lazy"
        className="mb-3 aspect-square w-full max-w-[9rem] rounded-full bg-surface object-cover shadow-lg shadow-black/30 transition-transform duration-300 group-hover:scale-[1.03]"
      />
      <p className="w-full truncate text-sm font-semibold text-foreground">{artist.name}</p>
      <p className="text-xs capitalize text-text-muted">
        {artist.type || 'Artist'} · {compactNumber(artist.followers)} followers
      </p>
    </Link>
  )
}

function CoverCard({
  href, image, title, subtitle, onPlay, badge
}: {
  href: string
  image: string
  title: string
  subtitle: string
  onPlay?: () => void
  badge?: string
}) {
  return (
    <div className="group relative rounded-2xl p-3 transition-colors hover:bg-surface-elevated">
      <div className="relative mb-3 aspect-square overflow-hidden rounded-xl bg-surface shadow-lg shadow-black/30">
        <img src={image || '/brand/cover-placeholder.svg'} alt="" loading="lazy" className="h-full w-full object-cover" />
        {badge && (
          <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur">
            {badge}
          </span>
        )}
        {onPlay && (
          <button
            type="button"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); onPlay() }}
            aria-label={`Play ${title}`}
            className="absolute bottom-2 right-2 z-10 grid h-11 w-11 translate-y-2 place-items-center rounded-full bg-primary text-on-flame opacity-0 shadow-xl transition-all duration-200 hover:scale-105 group-hover:translate-y-0 group-hover:opacity-100 focus-visible:translate-y-0 focus-visible:opacity-100"
          >
            <FiPlay className="ml-0.5 h-5 w-5" />
          </button>
        )}
      </div>
      {/* Whole card is the link; the play button sits above it */}
      <Link href={href} className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none">
        <p className="truncate text-sm font-semibold text-foreground">{title}</p>
      </Link>
      <p className="truncate text-xs text-text-muted">{subtitle}</p>
    </div>
  )
}

export function AlbumCard({ album }: { album: SearchAlbum }) {
  return (
    <CoverCard
      href={`/album/${album.id}`}
      image={album.coverImage}
      title={album.title}
      subtitle={`${album.year} · ${album.artist}`}
    />
  )
}

export function PlaylistCard({ playlist, onPlay }: { playlist: SearchPlaylist; onPlay: () => void }) {
  const count = playlist.tracks?.length || 0
  return (
    <CoverCard
      href={`/playlists/${playlist.id}`}
      image={playlist.coverImage}
      title={playlist.name}
      subtitle={`By ${playlist.creator} · ${count} ${count === 1 ? 'track' : 'tracks'}`}
      onPlay={count ? onPlay : undefined}
    />
  )
}

// ---------------------------------------------------------------------------
// Loading skeletons
// ---------------------------------------------------------------------------
export function ResultsSkeleton() {
  return (
    <div className="animate-pulse space-y-10" aria-label="Loading results">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="h-56 rounded-2xl bg-surface" />
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-2 py-2">
              <div className="h-11 w-11 rounded-md bg-surface" />
              <div className="flex-1 space-y-2">
                <div className="h-3 w-1/2 rounded bg-surface" />
                <div className="h-2.5 w-1/3 rounded bg-surface" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="p-3">
            <div className="mb-3 aspect-square rounded-xl bg-surface" />
            <div className="mb-2 h-3 w-3/4 rounded bg-surface" />
            <div className="h-2.5 w-1/2 rounded bg-surface" />
          </div>
        ))}
      </div>
    </div>
  )
}
