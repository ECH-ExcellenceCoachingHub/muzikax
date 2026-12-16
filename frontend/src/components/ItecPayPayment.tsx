'use client'

import { useEffect, useRef, useState } from 'react'
import { FaTimes, FaMobileAlt, FaCreditCard, FaCheck, FaLock, FaExclamationTriangle, FaDownload } from 'react-icons/fa'
import {
  initiatePayment,
  getPaymentStatus,
  PENDING_PAYMENT_KEY,
  type PaymentMethod
} from '@/lib/paymentsApi'

interface ItecPayPaymentProps {
  trackId: string
  trackTitle: string
  price: number
  onClose: () => void
  onSuccess: (downloadLink: string) => void
}

type Step = 'form' | 'starting' | 'awaiting' | 'redirecting' | 'success' | 'failed'

const APPROVAL_WINDOW = 180 // seconds the customer has to approve the phone prompt
const POLL_EVERY_MS = 4000

const METHODS: { id: PaymentMethod; label: string; hint: string }[] = [
  { id: 'mtn', label: 'MTN MoMo', hint: 'Prompt on your phone' },
  { id: 'airtel', label: 'Airtel Money', hint: 'Prompt on your phone' },
  { id: 'card', label: 'Card', hint: 'Visa / Mastercard' }
]

const isValidRwPhone = (value: string) => {
  let d = value.replace(/\D/g, '')
  if (d.startsWith('250')) d = d.slice(3)
  if (d.length === 9) d = `0${d}`
  return /^07\d{8}$/.test(d)
}

function Spinner() {
  return (
    <div className="h-14 w-14 rounded-full border-4 border-primary/20 border-t-primary animate-spin" aria-hidden />
  )
}

export default function ItecPayPayment({ trackId, trackTitle, price, onClose, onSuccess }: ItecPayPaymentProps) {
  const [method, setMethod] = useState<PaymentMethod>('mtn')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [step, setStep] = useState<Step>('form')
  const [message, setMessage] = useState('')
  const [orderId, setOrderId] = useState<string | null>(null)
  const [downloadLink, setDownloadLink] = useState<string | null>(null)
  const [countdown, setCountdown] = useState(APPROVAL_WINDOW)
  const onSuccessRef = useRef(onSuccess)
  onSuccessRef.current = onSuccess

  // Let the buyer see the success screen before the parent closes the modal
  const notifySuccess = (link: string | null | undefined) => {
    if (link) setTimeout(() => onSuccessRef.current(link), 2500)
  }

  const isMobile = method !== 'card'
  const phoneOk = isValidRwPhone(phone)
  const canPay = isMobile ? phoneOk : true

  // Poll while waiting for the phone prompt to be approved
  useEffect(() => {
    if (step !== 'awaiting' || !orderId) return
    let cancelled = false

    const tick = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000)
    const poll = setInterval(async () => {
      try {
        const res = await getPaymentStatus(orderId)
        if (cancelled) return
        if (res.status === 'completed') {
          setDownloadLink(res.downloadLink)
          setStep('success')
          notifySuccess(res.downloadLink)
        } else if (res.status === 'failed') {
          setMessage(res.failureReason || 'The payment was declined or cancelled.')
          setStep('failed')
        }
      } catch {
        // network blips: keep polling until the window closes
      }
    }, POLL_EVERY_MS)

    return () => {
      cancelled = true
      clearInterval(tick)
      clearInterval(poll)
    }
  }, [step, orderId])

  useEffect(() => {
    if (step === 'awaiting' && countdown === 0) {
      setMessage("We didn't get a confirmation in time. If you approved it, check your library in a minute.")
      setStep('failed')
    }
  }, [countdown, step])

  // Close on Escape (except mid-payment)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && step !== 'starting' && step !== 'redirecting') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [step, onClose])

  const pay = async () => {
    if (!canPay) return
    setStep('starting')
    setMessage('')
    try {
      const res = await initiatePayment({
        trackId,
        method,
        phoneNumber: isMobile ? phone : phone || undefined,
        email: email || undefined
      })

      if (res.alreadyPurchased) {
        setDownloadLink(res.downloadLink ?? null)
        setStep('success')
        notifySuccess(res.downloadLink)
        return
      }

      setOrderId(res.orderId)

      if (res.redirectUrl) {
        localStorage.setItem(
          PENDING_PAYMENT_KEY,
          JSON.stringify({ orderId: res.orderId, trackId, trackTitle, price, returnTo: window.location.pathname })
        )
        setStep('redirecting')
        window.location.href = res.redirectUrl
        return
      }

      setCountdown(APPROVAL_WINDOW)
      setStep('awaiting')
    } catch (error) {
      const err = error as Error & { needsLogin?: boolean }
      if (err.needsLogin) {
        window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname)}`
        return
      }
      setMessage(err.message || 'Could not start the payment. Please try again.')
      setStep('failed')
    }
  }

  const reset = () => {
    setStep('form')
    setMessage('')
    setOrderId(null)
  }

  const dismissable = step !== 'starting' && step !== 'redirecting'

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-md p-0 sm:p-4"
      onClick={() => dismissable && onClose()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="buy-beat-title"
    >
      <div
        className="relative w-full sm:max-w-md max-h-[92vh] flex flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl bg-surface border border-border-medium shadow-2xl animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1 w-full bg-primary-gradient flex-shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-5 pb-4 flex-shrink-0">
          <div className="flex items-center gap-3">
            <img src="/muzikax.png" alt="MuzikaX" className="h-9 w-9 rounded-lg object-cover" />
            <div>
              <h2 id="buy-beat-title" className="font-display font-semibold text-lg text-text-primary leading-tight">
                Buy beat
              </h2>
              <p className="text-xs text-text-muted">Instant download after payment</p>
            </div>
          </div>
          {dismissable && (
            <button
              onClick={onClose}
              aria-label="Close"
              className="h-9 w-9 flex items-center justify-center rounded-full text-text-secondary hover:text-text-primary hover:bg-surface-elevated transition-colors"
            >
              <FaTimes />
            </button>
          )}
        </div>

        <div className="px-5 pb-5 overflow-y-auto flex-grow">
          {/* Order summary */}
          <div className="flex items-center justify-between gap-4 rounded-xl bg-surface-elevated border border-border-light px-4 py-3.5 mb-5">
            <p className="text-sm font-medium text-text-primary truncate">{trackTitle}</p>
            <p className="flex-shrink-0 font-display font-bold text-lg text-primary">
              <span className="text-xs font-medium text-text-muted">RWF</span> {price.toLocaleString('en-US')}
            </p>
          </div>

          {step === 'form' && (
            <div className="space-y-5">
              <fieldset>
                <legend className="text-xs font-semibold uppercase tracking-wide text-text-muted mb-2">Pay with</legend>
                <div className="grid grid-cols-3 gap-2">
                  {METHODS.map((m) => {
                    const active = method === m.id
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMethod(m.id)}
                        aria-pressed={active}
                        className={`flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-center transition-all ${
                          active
                            ? 'border-primary bg-primary/10 text-text-primary'
                            : 'border-border-medium bg-surface-elevated text-text-secondary hover:border-border-strong hover:text-text-primary'
                        }`}
                      >
                        {m.id === 'card' ? (
                          <FaCreditCard className={active ? 'text-primary' : ''} />
                        ) : (
                          <FaMobileAlt className={active ? 'text-primary' : ''} />
                        )}
                        <span className="text-xs font-semibold">{m.label}</span>
                      </button>
                    )
                  })}
                </div>
              </fieldset>

              {isMobile ? (
                <div>
                  <label htmlFor="pay-phone" className="block text-sm font-medium text-text-secondary mb-1.5">
                    {method === 'airtel' ? 'Airtel' : 'MTN'} phone number
                  </label>
                  <input
                    id="pay-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="07X XXX XXXX"
                    className="w-full rounded-xl bg-surface-elevated border border-border-medium px-4 py-3 text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 transition"
                  />
                  {phone && !phoneOk && (
                    <p className="mt-1.5 text-xs text-red-400">Enter a Rwandan number like 0788 123 456</p>
                  )}
                  {!phone && (
                    <p className="mt-1.5 text-xs text-text-muted">You'll get a prompt to approve with your PIN.</p>
                  )}
                </div>
              ) : (
                <div>
                  <label htmlFor="pay-email" className="block text-sm font-medium text-text-secondary mb-1.5">
                    Email for receipt <span className="text-text-muted font-normal">(optional)</span>
                  </label>
                  <input
                    id="pay-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl bg-surface-elevated border border-border-medium px-4 py-3 text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 transition"
                  />
                  <p className="mt-1.5 text-xs text-text-muted">You'll complete the card payment on a secure page.</p>
                </div>
              )}

              <button
                onClick={pay}
                disabled={!canPay}
                className="w-full rounded-xl bg-primary-gradient py-3.5 font-semibold text-black shadow-lg  transition hover:brightness-110 active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none"
              >
                Pay RWF {price.toLocaleString('en-US')}
              </button>
            </div>
          )}

          {step === 'starting' && (
            <div className="flex flex-col items-center text-center gap-4 py-6">
              <Spinner />
              <p className="font-medium text-text-primary">Starting payment…</p>
            </div>
          )}

          {step === 'awaiting' && (
            <div className="flex flex-col items-center text-center gap-4 py-4">
              <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
                <span className="absolute inset-0 rounded-full bg-primary/20 animate-ping" />
                <FaMobileAlt className="relative text-2xl text-primary" />
              </div>
              <div>
                <p className="font-display font-semibold text-lg text-text-primary">Approve on your phone</p>
                <p className="mt-1 text-sm text-text-secondary">
                  Enter your {method === 'airtel' ? 'Airtel Money' : 'MoMo'} PIN to pay RWF {price.toLocaleString('en-US')}.
                </p>
              </div>
              <div className="w-full rounded-full h-1.5 bg-surface-elevated overflow-hidden">
                <div
                  className="h-full bg-primary-gradient transition-all duration-1000 ease-linear"
                  style={{ width: `${(countdown / APPROVAL_WINDOW) * 100}%` }}
                />
              </div>
              <p className="text-xs text-text-muted">
                Waiting for confirmation · {Math.floor(countdown / 60)}:{String(countdown % 60).padStart(2, '0')}
              </p>
              <p className="text-xs text-text-muted">No prompt? Dial *182*7*1# (MTN) to see pending approvals.</p>
            </div>
          )}

          {step === 'redirecting' && (
            <div className="flex flex-col items-center text-center gap-4 py-6">
              <Spinner />
              <div>
                <p className="font-medium text-text-primary">Opening secure card payment…</p>
                <p className="mt-1 text-sm text-text-muted">You'll come back here once it's done.</p>
              </div>
            </div>
          )}

          {step === 'success' && (
            <div className="flex flex-col items-center text-center gap-4 py-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary-gradient">
                <FaCheck className="text-2xl text-black" />
              </div>
              <div>
                <p className="font-display font-semibold text-lg text-text-primary">Payment complete</p>
                <p className="mt-1 text-sm text-text-secondary">"{trackTitle}" is yours. Thank you for supporting the artist.</p>
              </div>
              {downloadLink && (
                <a
                  href={downloadLink}
                  download
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-primary-gradient py-3.5 font-semibold text-black hover:brightness-110 transition"
                >
                  <FaDownload /> Download beat
                </a>
              )}
              <button onClick={onClose} className="text-sm text-text-secondary hover:text-text-primary transition">
                Done
              </button>
            </div>
          )}

          {step === 'failed' && (
            <div className="flex flex-col items-center text-center gap-4 py-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-500/10">
                <FaExclamationTriangle className="text-2xl text-red-400" />
              </div>
              <div>
                <p className="font-display font-semibold text-lg text-text-primary">Payment didn't go through</p>
                <p className="mt-1 text-sm text-text-secondary">{message}</p>
              </div>
              <div className="grid w-full grid-cols-2 gap-2">
                <button
                  onClick={onClose}
                  className="rounded-xl border border-border-medium bg-surface-elevated py-3 text-sm font-semibold text-text-secondary hover:text-text-primary hover:border-border-strong transition"
                >
                  Cancel
                </button>
                <button
                  onClick={reset}
                  className="rounded-xl bg-primary-gradient py-3 text-sm font-semibold text-black hover:brightness-110 transition"
                >
                  Try again
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-center gap-2 border-t border-border-light px-5 py-3 text-xs text-text-muted flex-shrink-0">
          <FaLock className="text-primary" />
          <span>Secure payment by ITEC Pay · MTN · Airtel · Card</span>
        </div>
      </div>
    </div>
  )
}
