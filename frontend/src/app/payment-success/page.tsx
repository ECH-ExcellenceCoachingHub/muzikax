'use client'

import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { FaCheck, FaDownload, FaExclamationTriangle } from 'react-icons/fa'
import { getPaymentStatus, PENDING_PAYMENT_KEY, type PaymentStatusResponse } from '@/lib/paymentsApi'

const MAX_ATTEMPTS = 20
const POLL_EVERY_MS = 3000

type View = 'checking' | 'success' | 'failed' | 'timeout' | 'missing'

interface PendingPayment {
  orderId: string
  trackTitle?: string
  price?: number
  returnTo?: string
}

function PaymentResult() {
  const params = useSearchParams()
  const [view, setView] = useState<View>('checking')
  const [result, setResult] = useState<PaymentStatusResponse | null>(null)
  const [pending, setPending] = useState<PendingPayment | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let stored: PendingPayment | null = null
    try {
      stored = JSON.parse(localStorage.getItem(PENDING_PAYMENT_KEY) || 'null')
    } catch {
      stored = null
    }
    setPending(stored)

    const orderId =
      params.get('ref') || params.get('req_ref') || params.get('OrderMerchantReference') || stored?.orderId
    if (!orderId) {
      setView('missing')
      return
    }

    let attempts = 0
    let timer: ReturnType<typeof setTimeout>
    let cancelled = false

    const check = async () => {
      attempts++
      try {
        const res = await getPaymentStatus(orderId)
        if (cancelled) return
        if (res.status === 'completed') {
          setResult(res)
          setView('success')
          localStorage.removeItem(PENDING_PAYMENT_KEY)
          return
        }
        if (res.status === 'failed') {
          setResult(res)
          setError(res.failureReason || 'The payment was declined or cancelled.')
          setView('failed')
          localStorage.removeItem(PENDING_PAYMENT_KEY)
          return
        }
      } catch (e) {
        setError((e as Error).message)
      }
      if (attempts >= MAX_ATTEMPTS) setView('timeout')
      else timer = setTimeout(check, POLL_EVERY_MS)
    }
    check()

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [params])

  const title = pending?.trackTitle
  const back = pending?.returnTo || '/beats'

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-surface border border-border-medium shadow-2xl">
        <div className="h-1 bg-primary-gradient" />
        <div className="flex flex-col items-center text-center gap-5 p-8">
          <img src="/muzikax.png" alt="MuzikaX" className="h-10 w-10 rounded-lg object-cover" />

          {view === 'checking' && (
            <>
              <div className="h-14 w-14 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
              <div>
                <h1 className="font-display font-semibold text-xl text-text-primary">Confirming your payment</h1>
                <p className="mt-1 text-sm text-text-secondary">This usually takes a few seconds. Don't close this page.</p>
              </div>
            </>
          )}

          {view === 'success' && (
            <>
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary-gradient">
                <FaCheck className="text-2xl text-black" />
              </div>
              <div>
                <h1 className="font-display font-semibold text-xl text-text-primary">Payment complete</h1>
                <p className="mt-1 text-sm text-text-secondary">
                  {title ? `"${title}" is yours.` : 'Your beat is ready.'} Thank you for supporting the artist.
                </p>
                {result && (
                  <p className="mt-3 text-sm font-semibold text-primary">
                    {result.amount.toLocaleString()} {result.currency}
                  </p>
                )}
              </div>
              {result?.downloadLink && (
                <a
                  href={result.downloadLink}
                  download
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-primary-gradient py-3.5 font-semibold text-black hover:brightness-110 transition"
                >
                  <FaDownload /> Download beat
                </a>
              )}
              <Link href={back} className="text-sm text-text-secondary hover:text-text-primary transition">
                Back to MuzikaX
              </Link>
            </>
          )}

          {(view === 'failed' || view === 'timeout' || view === 'missing') && (
            <>
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-500/10">
                <FaExclamationTriangle className="text-2xl text-red-400" />
              </div>
              <div>
                <h1 className="font-display font-semibold text-xl text-text-primary">
                  {view === 'failed' ? "Payment didn't go through" : view === 'timeout' ? 'Still processing' : 'No payment found'}
                </h1>
                <p className="mt-1 text-sm text-text-secondary">
                  {view === 'failed' && error}
                  {view === 'timeout' &&
                    "We haven't received confirmation yet. If you were charged, your beat will appear in your library shortly."}
                  {view === 'missing' && "We couldn't find a payment to confirm."}
                </p>
              </div>
              <Link
                href={back}
                className="w-full rounded-xl bg-primary-gradient py-3.5 font-semibold text-black hover:brightness-110 transition"
              >
                {view === 'failed' ? 'Try again' : 'Back to MuzikaX'}
              </Link>
            </>
          )}
        </div>
        <p className="border-t border-border-light py-3 text-center text-xs text-text-muted">Secure payment by ITEC Pay</p>
      </div>
    </div>
  )
}

export default function PaymentSuccessPage() {
  return (
    <Suspense fallback={null}>
      <PaymentResult />
    </Suspense>
  )
}
