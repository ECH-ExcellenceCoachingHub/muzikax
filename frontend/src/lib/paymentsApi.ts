// Client for the MuzikaX payments API (ITEC Pay). Requests go through the shared apiClient.
import { apiJson, ApiError, type ApiFetchOptions } from './apiClient'

export { API_BASE } from './apiClient'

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
  // true when an earlier payment for this track was still waiting and is reused
  reused?: boolean
  downloadLink?: string | null
}

export const PENDING_PAYMENT_KEY = 'muzikax_pending_payment'

// Errors from apiClient carry needsLogin; give the buyer a payment-specific message
async function call<T>(path: string, init: ApiFetchOptions = {}): Promise<T> {
  try {
    return await apiJson<T>(path, init)
  } catch (error) {
    if (error instanceof ApiError && error.needsLogin) {
      throw new ApiError('Please sign in to buy this beat.', 401, true)
    }
    throw error
  }
}

export async function initiatePayment(body: {
  trackId: string
  method: PaymentMethod
  phoneNumber?: string
  email?: string
}): Promise<InitiatePaymentResponse> {
  return call<InitiatePaymentResponse>('/api/payments/request', { method: 'POST', body: JSON.stringify(body) })
}

export async function getPaymentStatus(orderId: string): Promise<PaymentStatusResponse> {
  return call<PaymentStatusResponse>(`/api/payments/status/${encodeURIComponent(orderId)}`)
}

export async function hasPurchased(trackId: string): Promise<boolean> {
  const data = await call<{ payments?: unknown[] }>(
    `/api/payments/history?trackId=${encodeURIComponent(trackId)}&status=completed`
  )
  return Array.isArray(data.payments) && data.payments.length > 0
}
