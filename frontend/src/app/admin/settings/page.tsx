'use client'
import { getAccessToken } from '../../../lib/authTokens';

import { useCallback, useEffect, useState } from 'react'

/**
 * Read-only system settings.
 *
 * This page used to show editable forms ("maintenance mode", "2FA on", ...)
 * whose Save buttons only displayed "saved!" without storing anything, and it
 * showed 2FA as enabled while it was switched off. It now shows the real
 * configuration reported by the server. These values come from the backend's
 * environment variables, so they are changed in the hosting dashboard (Render).
 */

interface SystemStatus {
  environment: string
  uptimeSeconds: number
  nodeVersion: string
  database: { connected: boolean }
  cache: { connected: boolean }
  websocket: { enabled: boolean; connections: number }
  security: { twoFactorEnabled: boolean; twoFactorScope: string; passwordMinLength: number }
  services: {
    email: boolean
    payments: { mtn: boolean; airtel: boolean; card: boolean; callbackSecret: boolean }
    storage: boolean
    cdn: boolean
    ai: boolean
    googleLogin: boolean
    pushNotifications: boolean
  }
  contact: { frontendUrl: string | null }
}

const formatUptime = (seconds: number) => {
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  return [d && `${d}d`, h && `${h}h`, `${m}m`].filter(Boolean).join(' ')
}

function StatusPill({ ok, okText = 'Configured', badText = 'Not configured' }: { ok: boolean; okText?: string; badText?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
        ok ? 'bg-green-500/15 text-green-400' : 'bg-amber-500/15 text-amber-300'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${ok ? 'bg-green-400' : 'bg-amber-300'}`} />
      {ok ? okText : badText}
    </span>
  )
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-sm font-medium text-white">{label}</p>
        {hint && <p className="text-xs text-gray-500">{hint}</p>}
      </div>
      <div className="flex-shrink-0">{children}</div>
    </div>
  )
}

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="admin-panel p-5">
      <h2 className="text-lg font-bold text-white">{title}</h2>
      {description && <p className="mt-1 text-sm text-gray-400">{description}</p>}
      <div className="mt-3 divide-y divide-gray-800/70">{children}</div>
    </section>
  )
}

export default function SettingsPage() {
  const [status, setStatus] = useState<SystemStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Access control is handled once in src/app/admin/layout.tsx.
  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/system-status`, {
        headers: { Authorization: `Bearer ${getAccessToken()}` }
      })
      if (!res.ok) throw new Error(`Request failed (${res.status})`)
      setStatus(await res.json())
    } catch (err) {
      console.error('Failed to load system status:', err)
      setError('Could not load the system status.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  if (loading && !status) {
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="admin-panel space-y-4 p-5">
            <div className="admin-skeleton h-5 w-40" />
            <div className="admin-skeleton h-4 w-full" />
            <div className="admin-skeleton h-4 w-5/6" />
            <div className="admin-skeleton h-4 w-2/3" />
          </div>
        ))}
      </div>
    )
  }

  if (error || !status) {
    return (
      <div className="admin-panel flex flex-col items-start gap-3 p-6">
        <p className="text-red-300">{error || 'No data.'}</p>
        <button
          type="button"
          onClick={load}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-flame hover:opacity-90"
        >
          Try again
        </button>
      </div>
    )
  }

  const { services, security } = status
  const paymentsReady = services.payments.mtn || services.payments.airtel || services.payments.card

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-2xl text-sm text-gray-400">
          These settings come from the server&apos;s environment variables. To change one, update it in your
          hosting dashboard (Render) and redeploy. Secret values are never shown here.
        </p>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="self-start rounded-lg border border-gray-700 px-3 py-1.5 text-sm text-gray-300 hover:border-gray-500 hover:text-white disabled:opacity-50"
        >
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Section title="Server" description="Health of the running backend.">
          <Row label="Environment">
            <span className="rounded-md bg-gray-800 px-2 py-1 text-xs font-mono text-gray-300">{status.environment}</span>
          </Row>
          <Row label="Uptime" hint={`Node ${status.nodeVersion}`}>
            <span className="text-sm tabular-nums text-gray-300">{formatUptime(status.uptimeSeconds)}</span>
          </Row>
          <Row label="Database">
            <StatusPill ok={status.database.connected} okText="Connected" badText="Disconnected" />
          </Row>
          <Row label="Redis cache" hint="Optional: without it, data is read straight from the database.">
            <StatusPill ok={status.cache.connected} okText="Connected" badText="Not connected" />
          </Row>
          <Row label="Real-time server" hint="Live DJ sets and live chart updates.">
            {status.websocket.enabled ? (
              <span className="text-sm text-gray-300">{status.websocket.connections} connected</span>
            ) : (
              <StatusPill ok={false} badText="Not running" />
            )}
          </Row>
        </Section>

        <Section title="Security" description="How accounts are protected.">
          <Row label="Two-factor sign-in" hint={security.twoFactorScope}>
            <StatusPill ok={security.twoFactorEnabled} okText="On" badText="Off" />
          </Row>
          <Row label="Minimum password length" hint="Applied when a password is reset.">
            <span className="text-sm tabular-nums text-gray-300">{security.passwordMinLength} characters</span>
          </Row>
          <Row label="Google sign-in">
            <StatusPill ok={services.googleLogin} />
          </Row>
        </Section>

        <Section title="Payments" description="ITEC Pay channels used for track purchases.">
          <Row label="MTN Mobile Money / Spenn">
            <StatusPill ok={services.payments.mtn} />
          </Row>
          <Row label="Airtel Money">
            <StatusPill ok={services.payments.airtel} />
          </Row>
          <Row label="Card (Visa / Mastercard)">
            <StatusPill ok={services.payments.card} />
          </Row>
          <Row
            label="Payment confirmation webhook"
            hint={paymentsReady && !services.payments.callbackSecret ? 'Without it, payments are confirmed only by polling.' : undefined}
          >
            <StatusPill ok={services.payments.callbackSecret} />
          </Row>
        </Section>

        <Section title="Services" description="External services the platform depends on.">
          <Row label="Email (SendGrid)" hint="Welcome emails, password resets, sign-in codes.">
            <StatusPill ok={services.email} />
          </Row>
          <Row label="File storage (AWS S3)">
            <StatusPill ok={services.storage} />
          </Row>
          <Row label="CDN (CloudFront)">
            <StatusPill ok={services.cdn} />
          </Row>
          <Row label="AI music assistant (Gemini)">
            <StatusPill ok={services.ai} />
          </Row>
          <Row label="Push notifications">
            <StatusPill ok={services.pushNotifications} />
          </Row>
          {status.contact.frontendUrl && (
            <Row label="Website address">
              <span className="text-sm text-gray-300">{status.contact.frontendUrl}</span>
            </Row>
          )}
        </Section>
      </div>
    </div>
  )
}
