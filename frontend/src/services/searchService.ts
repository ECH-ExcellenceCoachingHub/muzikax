import { apiJson } from '../lib/apiClient'

export type SuggestionKind = 'artist' | 'track' | 'mix' | 'album' | 'playlist'

export interface SearchSuggestion {
  kind: SuggestionKind
  id: string
  text: string
  subtitle: string
  image: string
}

export interface SearchTrack {
  id: string
  title: string
  artist: string
  album?: string
  plays: number
  likes: number
  coverImage: string
  audioURL: string
  genre?: string
  paymentType?: 'free' | 'paid'
  price?: number
  type?: 'song' | 'beat' | 'mix'
  creatorId?: string
  creatorWhatsapp?: string
}

export interface SearchArtist {
  id: string
  name: string
  type: string
  followers: number
  avatar: string
  verified?: boolean
}

export interface SearchAlbum {
  id: string
  title: string
  artist: string
  coverImage: string
  year: number
  tracks: number
}

export interface SearchPlaylist {
  id: string
  name: string
  description: string
  creator: string
  coverImage: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tracks: any[]
  isPublic: boolean
}

export interface SearchResults {
  tracks: SearchTrack[]
  mixes: SearchTrack[]
  artists: SearchArtist[]
  albums: SearchAlbum[]
  playlists: SearchPlaylist[]
}

export type SearchType = 'all' | 'tracks' | 'mixes' | 'artists' | 'albums' | 'playlists'

// Suggestions repeat a lot while typing and deleting: keep the last answers in memory
const suggestCache = new Map<string, SearchSuggestion[]>()
const SUGGEST_CACHE_MAX = 100

/** Quick suggestions for the text typed so far (names only) */
export async function fetchSuggestions(query: string, signal?: AbortSignal): Promise<SearchSuggestion[]> {
  const key = query.trim().toLowerCase()
  if (!key) return []
  const cached = suggestCache.get(key)
  if (cached) return cached

  const data = await apiJson<{ suggestions: SearchSuggestion[] }>(
    `/api/search/suggest?q=${encodeURIComponent(key)}`,
    { auth: false, signal }
  )
  const list = data.suggestions || []
  if (suggestCache.size >= SUGGEST_CACHE_MAX) suggestCache.delete(suggestCache.keys().next().value as string)
  suggestCache.set(key, list)
  return list
}

/**
 * Suggestions already known for a shorter prefix, narrowed to the new text.
 * Shown instantly while the request for the full text is on its way, so the
 * list reacts to every letter even on a slow connection.
 */
export function cachedSuggestionsFor(query: string): SearchSuggestion[] {
  const key = query.trim().toLowerCase()
  for (let len = key.length - 1; len > 0; len--) {
    const prefixHits = suggestCache.get(key.slice(0, len))
    if (prefixHits) {
      return prefixHits.filter((s) => s.text.toLowerCase().split(/\s+/).some((w) => w.startsWith(key)) ||
        s.text.toLowerCase().startsWith(key))
    }
  }
  return []
}

/** Full search. Pass `type` to get a longer list for one kind. */
export async function searchCatalog(
  params: { q?: string; genre?: string | null; type?: SearchType },
  signal?: AbortSignal
): Promise<SearchResults> {
  const qs = new URLSearchParams()
  if (params.q?.trim()) qs.set('q', params.q.trim())
  if (params.genre) qs.set('genre', params.genre)
  qs.set('type', params.type || 'all')

  const data = await apiJson<Partial<SearchResults>>(`/api/search?${qs.toString()}`, { auth: false, signal })
  return {
    tracks: data.tracks || [],
    mixes: data.mixes || [],
    artists: data.artists || [],
    albums: data.albums || [],
    playlists: data.playlists || []
  }
}

/** Where a suggestion leads when picked */
export function suggestionHref(s: SearchSuggestion): string {
  switch (s.kind) {
    case 'artist': return `/artists/${s.id}`
    case 'album': return `/album/${s.id}`
    case 'playlist': return `/playlists/${s.id}`
    default: return `/tracks/${s.id}`
  }
}

// ---- Recent searches (this device only) ----
const RECENT_KEY = 'mx_recent_searches'
const RECENT_MAX = 8

export function getRecentSearches(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]')
    return Array.isArray(list) ? list.filter((x) => typeof x === 'string').slice(0, RECENT_MAX) : []
  } catch {
    return []
  }
}

export function addRecentSearch(query: string): string[] {
  const q = query.trim()
  if (!q || typeof window === 'undefined') return getRecentSearches()
  const list = [q, ...getRecentSearches().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, RECENT_MAX)
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)) } catch { /* storage full or blocked */ }
  return list
}

export function removeRecentSearch(query: string): string[] {
  const list = getRecentSearches().filter((x) => x !== query)
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)) } catch { /* ignore */ }
  return list
}

export function clearRecentSearches(): void {
  try { localStorage.removeItem(RECENT_KEY) } catch { /* ignore */ }
}
