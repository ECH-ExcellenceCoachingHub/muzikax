// Client for the MuzikaX payments API (ITEC Pay).
// Calls must go to the backend (NEXT_PUBLIC_API_URL): a relative /api/... URL hits the
// Next.js site in production and returns an HTML 404 page.

export const API_BASE = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/$/, '')

export type PaymentMethod = 'mtn' | 'airtel' | 'card'
export type PaymentState = 'pending' | 'completed' | 'failed' | 'refunded'

export interface PaymentStatusResponse {
  status: PaymentState
  orderId: string
  provider?: string
  amount: number
  currency: string
  downloadLink: string | null
  failureReason?: string
  alreadyPurchased?: boolean
}

export interface InitiatePaymentResponse {
  orderId: string
  provider: PaymentMethod | 'spenn'
  redirectUrl: string | null
  status: 'pending'
  message: string
  alreadyPurchased?: boolean
  downloadLink?: string | null
}

export const PENDING_PAYMENT_KEY = 'muzikax_pending_payment'

async function readJson<T>(response: Response): Promise<T> {
  const type = response.headers.get('content-type') || ''
  if (!type.includes('application/json')) {
    throw new Error(
      response.status === 404
        ? 'Payment service could not be reached. Please try again later.'
        : `Payment service error (${response.status}). Please try again.`
    )
  }
  const data = await response.json()
  if (!response.ok) throw new Error(data?.message || 'Something went wrong. Please try again.')
  return data as T
}

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = localStorage.getItem('refreshToken')
  if (!refreshToken) return null
  const res = await fetch(`${API_BASE}/api/auth/refresh-token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken })
  })
  if (!res.ok) return null
  const data = await res.json()
  localStorage.setItem('accessToken', data.accessToken)
  if (data.refreshToken) localStorage.setItem('refreshToken', data.refreshToken)
  return data.accessToken
}

async function authFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const send = (token: string | null) =>
    fetch(`${API_BASE}${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.headers || {})
      }
    })

  let response = await send(localStorage.getItem('accessToken'))
  if (response.status === 401) {
    const token = await refreshAccessToken()
    if (!token) {
      const err = new Error('Please sign in to buy this beat.')
      ;(err as Error & { needsLogin?: boolean }).needsLogin = true
      throw err
    }
    response = await send(token)
  }
  return response
}

export async function initiatePayment(body: {
  trackId: string
  method: PaymentMethod
  phoneNumber?: string
  email?: string
}): Promise<InitiatePaymentResponse> {
  const res = await authFetch('/api/payments/request', { method: 'POST', body: JSON.stringify(body) })
  return readJson<InitiatePaymentResponse>(res)
}

export async function getPaymentStatus(orderId: string): Promise<PaymentStatusResponse> {
  const res = await authFetch(`/api/payments/status/${encodeURIComponent(orderId)}`)
  return readJson<PaymentStatusResponse>(res)
}

export async function hasPurchased(trackId: string): Promise<boolean> {
  const res = await authFetch(`/api/payments/history?trackId=${encodeURIComponent(trackId)}&status=completed`)
  const data = await readJson<{ payments?: unknown[] }>(res)
  return Array.isArray(data.payments) && data.payments.length > 0
}
