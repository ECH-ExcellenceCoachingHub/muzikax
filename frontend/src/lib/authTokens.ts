// The one place that stores login tokens. Nothing else should touch localStorage for them.
//
// Access token: localStorage, short-lived (15 min).
// Refresh token: an httpOnly cookie set by the backend, which page scripts cannot read.
//   When a refresh token arrives (login, Google, 2FA, password change) we hand it to the
//   backend once to set the cookie, then check that the browser sends the cookie back.
//   If it does, the localStorage copy is deleted. If it does not (Safari and the iOS app
//   block cross-site cookies), the localStorage copy stays as a fallback.

export const API_BASE = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/$/, '')

const ACCESS = 'accessToken'
const REFRESH = 'refreshToken'
const LEGACY = 'token' // old key, read only
const COOKIE_MODE = 'mx_refresh_cookie'

const hasStorage = () => typeof window !== 'undefined' && !!window.localStorage

export function getAccessToken(): string | null {
  if (!hasStorage()) return null
  return localStorage.getItem(ACCESS) || localStorage.getItem(LEGACY)
}

export function setAccessToken(token: string | null | undefined): void {
  if (!hasStorage()) return
  if (token) localStorage.setItem(ACCESS, token)
  else localStorage.removeItem(ACCESS)
}

export function removeAccessToken(): void {
  if (!hasStorage()) return
  localStorage.removeItem(ACCESS)
  localStorage.removeItem(LEGACY)
}

/** The refresh token kept in localStorage: only in fallback mode, otherwise null */
export function getStoredRefreshToken(): string | null {
  return hasStorage() ? localStorage.getItem(REFRESH) : null
}

/** Is there a refresh token to use (in the cookie or the fallback copy)? */
export function canRefresh(): boolean {
  return getStoredRefreshToken() !== null || usesRefreshCookie()
}

export function isLoggedIn(): boolean {
  return !!getAccessToken() || getStoredRefreshToken() !== null || usesRefreshCookie()
}

export function usesRefreshCookie(): boolean {
  return hasStorage() && localStorage.getItem(COOKIE_MODE) === '1'
}

const postRefresh = (body: Record<string, string>) =>
  fetch(`${API_BASE}/api/auth/refresh-token`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })

let moving: Promise<void> | null = null

/** Store a new refresh token, then try to move it into the httpOnly cookie */
export function setRefreshToken(token: string | null | undefined): void {
  if (!hasStorage()) return
  if (!token) {
    localStorage.removeItem(REFRESH)
    return
  }
  localStorage.setItem(REFRESH, token)
  localStorage.removeItem(COOKIE_MODE)
  moving = moveRefreshTokenToCookie(token).finally(() => {
    moving = null
  })
}

async function moveRefreshTokenToCookie(token: string): Promise<void> {
  try {
    // 1. Hand the token over: the response sets the cookie
    const set = await postRefresh({ refreshToken: token })
    if (!set.ok) return
    const first = await set.json()
    if (first?.accessToken) setAccessToken(first.accessToken)
    // 2. Does the browser send the cookie back? Ask with no token in the body.
    const check = await postRefresh({})
    if (!check.ok) {
      // Cookie blocked: keep the newest token in localStorage
      if (first?.refreshToken) localStorage.setItem(REFRESH, first.refreshToken)
      return
    }
    const second = await check.json()
    if (second?.accessToken) setAccessToken(second.accessToken)
    localStorage.removeItem(REFRESH)
    localStorage.setItem(COOKIE_MODE, '1')
  } catch {
    // Network error: the localStorage copy stays and is used
  }
}

/** Store whatever tokens a login-like response carried */
export function saveLoginTokens(data: { accessToken?: string | null; refreshToken?: string | null } | null | undefined): void {
  if (!data) return
  if (data.accessToken) setAccessToken(data.accessToken)
  if (data.refreshToken) setRefreshToken(data.refreshToken)
}

export function removeStoredRefreshToken(): void {
  if (!hasStorage()) return
  localStorage.removeItem(REFRESH)
}

/** Log out locally and ask the backend to clear the refresh cookie */
export function clearAuthTokens(): void {
  if (!hasStorage()) return
  localStorage.removeItem(ACCESS)
  localStorage.removeItem(LEGACY)
  localStorage.removeItem(REFRESH)
  localStorage.removeItem(COOKIE_MODE)
  fetch(`${API_BASE}/api/auth/logout`, { method: 'POST', credentials: 'include' }).catch(() => {})
}

// One refresh at a time, however many requests got a 401 together
let refreshing: Promise<string | null> | null = null

/** Get a new access token (from the cookie, or the fallback copy). null = log in again. */
export function refreshAccessToken(): Promise<string | null> {
  if (refreshing) return refreshing
  refreshing = (async () => {
    if (!hasStorage()) return null
    // A move into the cookie may be under way: let it finish first
    if (moving) await moving
    const stored = getStoredRefreshToken()
    if (!stored && !usesRefreshCookie()) return null
    try {
      const res = await postRefresh(stored ? { refreshToken: stored } : {})
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          localStorage.removeItem(REFRESH)
          localStorage.removeItem(COOKIE_MODE)
        }
        return null
      }
      const data = await res.json()
      if (!data?.accessToken) return null
      setAccessToken(data.accessToken)
      // Fallback mode: keep the rotated token. Cookie mode: the cookie was rotated by the response.
      if (stored && data.refreshToken) localStorage.setItem(REFRESH, data.refreshToken)
      return data.accessToken as string
    } catch {
      return null
    }
  })().finally(() => {
    refreshing = null
  })
  return refreshing
}
