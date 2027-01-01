'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FiSearch, FiX, FiClock, FiArrowUpLeft, FiLoader } from 'react-icons/fi'
import {
  addRecentSearch,
  cachedSuggestionsFor,
  clearRecentSearches,
  fetchSuggestions,
  getRecentSearches,
  removeRecentSearch,
  suggestionHref,
  type SearchSuggestion
} from '../../services/searchService'
import HighlightMatch from './HighlightMatch'

const DEBOUNCE_MS = 120

const KIND_LABEL: Record<SearchSuggestion['kind'], string> = {
  artist: 'Artist',
  track: 'Song',
  mix: 'Mix',
  album: 'Album',
  playlist: 'Playlist'
}

interface SearchBoxProps {
  /** Text shown initially, and whenever it changes (e.g. the ?q= of the search page) */
  initialValue?: string
  size?: 'md' | 'lg'
  autoFocus?: boolean
  placeholder?: string
  /** Focus with Ctrl/Cmd+K and "/" from anywhere on the page */
  shortcut?: boolean
  /** Called on Enter / "Search for …". Default: open /search?q=… */
  onSearch?: (query: string) => void
  /** Empty the box after a search (useful in the navbar) */
  clearOnSubmit?: boolean
  className?: string
}

type Row =
  | { type: 'query'; text: string }
  | { type: 'recent'; text: string }
  | { type: 'suggestion'; suggestion: SearchSuggestion }

export default function SearchBox({
  initialValue = '',
  size = 'md',
  autoFocus = false,
  placeholder = 'Search songs, artists, albums…',
  shortcut = false,
  onSearch,
  clearOnSubmit = false,
  className = ''
}: SearchBoxProps) {
  const router = useRouter()
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const wrapperRef = useRef<HTMLDivElement>(null)

  const [value, setValue] = useState(initialValue)
  const [open, setOpen] = useState(false)
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([])
  const [loading, setLoading] = useState(false)
  const [active, setActive] = useState(-1)
  const [recent, setRecent] = useState<string[]>([])

  // Follow the caller's value (e.g. browser back/forward on the search page)
  useEffect(() => { setValue(initialValue) }, [initialValue])
  useEffect(() => { setRecent(getRecentSearches()) }, [])

  // ---- Suggestions for every letter typed ----
  useEffect(() => {
    const q = value.trim()
    setActive(-1)
    if (!q) {
      setSuggestions([])
      setLoading(false)
      return
    }
    // Instant: narrow what is already known for a shorter prefix
    const instant = cachedSuggestionsFor(q)
    if (instant.length) setSuggestions(instant)

    const controller = new AbortController()
    setLoading(true)
    const timer = setTimeout(() => {
      fetchSuggestions(q, controller.signal)
        .then((list) => setSuggestions(list))
        .catch((err) => { if (err?.name !== 'AbortError') setSuggestions(instant) })
        .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    }, DEBOUNCE_MS)
    return () => { clearTimeout(timer); controller.abort() }
  }, [value])

  // ---- Close when clicking elsewhere ----
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [])

  // ---- Ctrl/Cmd+K and "/" focus the box ----
  useEffect(() => {
    if (!shortcut) return
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing)) {
        e.preventDefault()
        inputRef.current?.focus()
        inputRef.current?.select()
        setOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shortcut])

  const q = value.trim()
  const rows: Row[] = q
    ? [{ type: 'query', text: q }, ...suggestions.map((s) => ({ type: 'suggestion' as const, suggestion: s }))]
    : recent.map((text) => ({ type: 'recent' as const, text }))

  const runSearch = useCallback((text: string) => {
    const query = text.trim()
    if (!query) return
    setRecent(addRecentSearch(query))
    setOpen(false)
    inputRef.current?.blur()
    if (clearOnSubmit) setValue('')
    if (onSearch) onSearch(query)
    else router.push(`/search?q=${encodeURIComponent(query)}`)
  }, [clearOnSubmit, onSearch, router])

  const pick = (row: Row) => {
    if (row.type === 'suggestion') {
      setRecent(addRecentSearch(row.suggestion.text))
      setOpen(false)
      if (clearOnSubmit) setValue('')
      router.push(suggestionHref(row.suggestion))
    } else {
      setValue(row.text)
      runSearch(row.text)
    }
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActive((i) => (rows.length ? (i + 1) % rows.length : -1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => (rows.length ? (i <= 0 ? rows.length - 1 : i - 1) : -1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (open && active >= 0 && rows[active]) pick(rows[active])
      else runSearch(value)
    } else if (e.key === 'Escape') {
      // type="search" inputs clear themselves on Escape; close the list first instead
      e.preventDefault()
      if (open) setOpen(false)
      else if (value) setValue('')
      else inputRef.current?.blur()
    } else if (e.key === 'Tab') {
      setOpen(false)
    }
  }

  const lg = size === 'lg'
  const showPanel = open && (rows.length > 0 || (!!q && loading))
  const optionId = (i: number) => `${listId}-opt-${i}`

  return (
    <div ref={wrapperRef} className={`relative w-full ${className}`}>
      <form
        role="search"
        onSubmit={(e) => { e.preventDefault(); runSearch(value) }}
        className="relative"
      >
        <FiSearch
          aria-hidden
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-text-muted ${lg ? 'left-5 h-5 w-5' : 'left-4 h-4 w-4'}`}
        />
        <input
          ref={inputRef}
          type="search"
          value={value}
          autoFocus={autoFocus}
          onChange={(e) => { setValue(e.target.value); setOpen(true) }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          role="combobox"
          aria-label="Search MuzikaX"
          aria-expanded={showPanel}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? optionId(active) : undefined}
          className={`w-full rounded-full border border-line bg-surface text-foreground placeholder:text-text-muted
            transition-[box-shadow,border-color,background-color] duration-200
            hover:border-border-medium focus:border-primary/60 focus:bg-surface-elevated focus:outline-none focus:ring-4 focus:ring-primary/15
            [&::-webkit-search-cancel-button]:hidden
            ${lg ? 'h-14 pl-14 pr-14 text-base' : 'h-11 pl-11 pr-11 text-sm'}`}
        />
        <div className={`absolute top-1/2 -translate-y-1/2 flex items-center gap-1 ${lg ? 'right-4' : 'right-3'}`}>
          {loading && q ? (
            <FiLoader aria-label="Loading suggestions" className="h-4 w-4 animate-spin text-text-muted" />
          ) : value ? (
            <button
              type="button"
              onClick={() => { setValue(''); inputRef.current?.focus(); setOpen(true) }}
              className="grid h-7 w-7 place-items-center rounded-full text-text-muted hover:bg-surface-overlay hover:text-foreground"
              aria-label="Clear search"
            >
              <FiX className="h-4 w-4" />
            </button>
          ) : shortcut ? (
            <kbd className="hidden lg:inline-flex items-center rounded-md border border-line px-1.5 py-0.5 text-[11px] font-medium text-text-muted">
              Ctrl K
            </kbd>
          ) : null}
        </div>
      </form>

      {showPanel && (
        <div
          className="absolute left-0 right-0 top-full z-[60] mt-2 overflow-hidden rounded-2xl border border-line bg-surface-elevated shadow-2xl shadow-black/40"
        >
          {!q && (
            <div className="flex items-center justify-between px-4 pb-1 pt-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-text-muted">Recent searches</span>
              <button
                type="button"
                onClick={() => { clearRecentSearches(); setRecent([]) }}
                className="text-xs font-medium text-text-secondary hover:text-foreground"
              >
                Clear all
              </button>
            </div>
          )}

          <ul id={listId} role="listbox" aria-label="Search suggestions" className="max-h-[min(28rem,70vh)] overflow-y-auto py-1.5">
            {rows.map((row, i) => {
              const isActive = i === active
              const base = `group flex w-full cursor-pointer items-center gap-3 px-4 py-2 text-left transition-colors ${isActive ? 'bg-surface-overlay' : 'hover:bg-surface-overlay/60'}`

              if (row.type === 'suggestion') {
                const s = row.suggestion
                const round = s.kind === 'artist'
                return (
                  <li
                    key={`${s.kind}-${s.id}`}
                    id={optionId(i)}
                    role="option"
                    aria-selected={isActive}
                    className={base}
                    onMouseEnter={() => setActive(i)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => pick(row)}
                  >
                    <img
                      src={s.image || (round ? '/brand/avatar-placeholder.svg' : '/brand/cover-placeholder.svg')}
                      alt=""
                      loading="lazy"
                      className={`h-10 w-10 flex-shrink-0 object-cover bg-surface ${round ? 'rounded-full' : 'rounded-md'}`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-foreground">
                        <HighlightMatch text={s.text} query={q} />
                      </p>
                      <p className="truncate text-xs text-text-muted">{s.subtitle || KIND_LABEL[s.kind]}</p>
                    </div>
                    <span className="hidden sm:inline rounded-full border border-line px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-text-muted">
                      {KIND_LABEL[s.kind]}
                    </span>
                  </li>
                )
              }

              return (
                <li
                  key={`${row.type}-${row.text}`}
                  id={optionId(i)}
                  role="option"
                  aria-selected={isActive}
                  className={base}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(row)}
                >
                  <span className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-md bg-surface text-text-muted">
                    {row.type === 'recent' ? <FiClock className="h-4 w-4" /> : <FiSearch className="h-4 w-4" />}
                  </span>
                  <p className="min-w-0 flex-1 truncate text-sm text-foreground">
                    {row.type === 'query' ? (
                      <>Search for <span className="font-semibold">“{row.text}”</span></>
                    ) : row.text}
                  </p>
                  {row.type === 'recent' ? (
                    <button
                      type="button"
                      aria-label={`Remove ${row.text} from recent searches`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => { e.stopPropagation(); setRecent(removeRecentSearch(row.text)) }}
                      className="grid h-7 w-7 place-items-center rounded-full text-text-muted opacity-0 hover:bg-surface hover:text-foreground group-hover:opacity-100 focus:opacity-100"
                    >
                      <FiX className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <FiArrowUpLeft aria-hidden className="h-4 w-4 text-text-muted opacity-0 group-hover:opacity-100" />
                  )}
                </li>
              )
            })}

            {q && !loading && suggestions.length === 0 && (
              <li className="px-4 py-3 text-sm text-text-muted">No quick matches. Press Enter to search everything.</li>
            )}
          </ul>
        </div>
      )}
    </div>
  )
}
