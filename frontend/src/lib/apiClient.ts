// Shared client for the MuzikaX backend.
//
// Use apiFetch / apiJson for every backend call instead of reading tokens from
// localStorage and calling fetch() by hand: it adds the access token, refreshes it
// once on a 401, and turns non-JSON error pages into readable errors.
//
// Calls must go to the backend (NEXT_PUBLIC_API_URL): a relative /api/... URL hits
// the Next.js site in production and returns an HTML 404 page.

import { API_BASE, getAccessToken, refreshAccessToken } from './authTokens'

export { API_BASE, refreshAccessToken }

export class ApiError extends Error {
  status: number
  needsLogin: boolean
  constructor(message: string, status: number, needsLogin = false) {
    super(message)
    this.status = status
    this.needsLogin = needsLogin
  }
}

export interface ApiFetchOptions extends RequestInit {
  /** Send the access token (default true). The request still goes out without one. */
  auth?: boolean
}

/** fetch() against the backend with the access token, refreshed once on 401 */
export async function apiFetch(path: string, options: ApiFetchOptions = {}): Promise<Response> {
  const { auth = true, headers, ...init } = options
  const isForm = typeof FormData !== 'undefined' && init.body instanceof FormData

  const send = (token: string | null) =>
    fetch(`${API_BASE}${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        ...(isForm ? {} : { 'Content-Type': 'application/json' }),
        ...(auth && token ? { Authorization: `Bearer ${token}` } : {}),
        ...(headers || {})
      }
    })

  const response = await send(auth ? getAccessToken() : null)
  if (!auth || response.status !== 401) return response

  const token = await refreshAccessToken()
  if (!token) throw new ApiError('Please sign in to continue.', 401, true)
  return send(token)
}

/** apiFetch + parse the JSON body; throws ApiError with the server's message on failure */
export async function apiJson<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const response = await apiFetch(path, options)
  const type = response.headers.get('content-type') || ''
  if (!type.includes('application/json')) {
    throw new ApiError(
      response.status === 404
        ? 'The service could not be reached. Please try again later.'
        : `Service error (${response.status}). Please try again.`,
      response.status
    )
  }
  const data = await response.json()
  if (!response.ok) {
    throw new ApiError(data?.message || 'Something went wrong. Please try again.', response.status)
  }
  return data as T
}
