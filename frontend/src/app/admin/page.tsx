'use client'
import { getAccessToken } from '../../lib/authTokens';

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import AdminIcon from '../../components/admin/AdminIcon'

type Range = '7d' | '30d' | '90d' | '1y'

interface RecentUser {
  id: string
  name: string
  email: string
  role: string
  creatorType?: string | null
  createdAt: string
}

interface TrendingTrack {
  id: string
  title: string
  type?: string
  creatorId?: { name?: string } | null
  plays: number
  likes: number
}

interface AnalyticsData {
  range: Range
  totalUsers: number
  totalCreators: number
  totalAdmins: number
  totalTracks: number
  totalPlays: number
  period?: {
    newUsers: number
    newCreators: number
    newTracks: number
    plays: number
    change: { users: number | null; creators: number | null; tracks: number | null; plays: number | null }
  }
  pending?: { withdrawals: number; monetization: number; reports: number; messages: number }
  trendingTracks: TrendingTrack[]
  recentUsers: RecentUser[]
}

type IconName = Parameters<typeof AdminIcon>[0]['name']

const RANGES: { value: Range; label: string; long: string }[] = [
  { value: '7d', label: '7d', long: 'last 7 days' },
  { value: '30d', label: '30d', long: 'last 30 days' },
  { value: '90d', label: '90d', long: 'last 90 days' },
  { value: '1y', label: '1y', long: 'last 12 months' }
]

const formatNumber = (n: number | undefined) => (n ?? 0).toLocaleString()

function ChangeBadge({ value }: { value: number | null | undefined }) {
  if (value === undefined) return null
  if (value === null) return <span className="text-xs text-gray-500">new this period</span>
  const up = value > 0
  const flat = value === 0
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${
        flat ? 'bg-gray-500/15 text-gray-400' : up ? 'bg-green-500/15 text-green-400' : 'bg-red-500/15 text-red-400'
      }`}
    >
      {flat ? '±0%' : `${up ? '▲' : '▼'} ${Math.abs(value)}%`}
    </span>
  )
}

function StatCard({
  label, value, sub, change, icon
}: { label: string; value: string; sub: string; change?: number | null; icon: IconName }) {
  return (
    <div className="admin-stat p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-gray-400">{label}</p>
        <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
          <AdminIcon name={icon} className="h-5 w-5" />
        </span>
      </div>
      <p className="mt-2 text-3xl font-bold tabular-nums text-white">{value}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-500">
        <ChangeBadge value={change} />
        <span>{sub}</span>
      </div>
    </div>
  )
}

function StatSkeleton() {
  return (
    <div className="admin-stat p-5">
      <div className="admin-skeleton h-4 w-24" />
      <div className="admin-skeleton mt-4 h-8 w-28" />
      <div className="admin-skeleton mt-3 h-3 w-36" />
    </div>
  )
}

function RowsSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="admin-skeleton h-9 w-9 rounded-full" />
          <div className="flex-1 space-y-2">
            <div className="admin-skeleton h-3 w-1/3" />
            <div className="admin-skeleton h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  )
}

const roleStyle = (role: string) =>
  role === 'admin'
    ? 'bg-purple-500/15 text-purple-300'
    : role === 'creator'
      ? 'bg-blue-500/15 text-blue-300'
      : 'bg-gray-500/15 text-gray-300'

export default function AdminDashboard() {
  const [range, setRange] = useState<Range>('30d')
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Access control is handled once in src/app/admin/layout.tsx.
  const fetchAdminData = useCallback(async (selected: Range) => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/admin/analytics?range=${selected}`,
        { headers: { Authorization: `Bearer ${getAccessToken()}` } }
      )
      if (!response.ok) throw new Error(`Request failed (${response.status})`)
      setAnalytics(await response.json())
    } catch (err) {
      console.error('Error fetching admin data:', err)
      setError('Could not load dashboard data.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchAdminData(range)
  }, [range, fetchAdminData])

  const rangeLong = RANGES.find((r) => r.value === range)?.long ?? ''
  const period = analytics?.period
  const pending = analytics?.pending

  const attention: { label: string; count: number; href: string; icon: IconName }[] = pending
    ? [
        { label: 'Withdrawal requests', count: pending.withdrawals, href: '/admin/withdrawals', icon: 'withdrawal' },
        { label: 'Monetization applications', count: pending.monetization, href: '/admin/monetization', icon: 'money' },
        { label: 'Open reports', count: pending.reports, href: '/admin/reports', icon: 'report' },
        { label: 'New messages', count: pending.messages, href: '/admin/messages', icon: 'messages' }
      ]
    : []

  return (
    <div className="space-y-6">
      {/* Header row: summary + range selector */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-gray-400">
          Platform overview · changes compare the {rangeLong} with the period before.
        </p>
        <div
          className="inline-flex self-start rounded-xl border border-gray-800 bg-gray-900/60 p-1"
          role="group"
          aria-label="Time range"
        >
          {RANGES.map((r) => (
            <button
              key={r.value}
              type="button"
              aria-pressed={range === r.value}
              onClick={() => setRange(r.value)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                range === r.value ? 'bg-primary text-on-flame' : 'text-gray-400 hover:text-white'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="flex flex-col gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-red-300">{error}</p>
          <button
            type="button"
            onClick={() => fetchAdminData(range)}
            className="self-start rounded-lg bg-red-500/20 px-3 py-1.5 text-sm font-medium text-red-200 hover:bg-red-500/30"
          >
            Try again
          </button>
        </div>
      )}

      {/* Key numbers */}
      <div className={`grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 ${loading && analytics ? 'opacity-60' : ''}`}>
        {loading && !analytics ? (
          Array.from({ length: 4 }).map((_, i) => <StatSkeleton key={i} />)
        ) : analytics ? (
          <>
            <StatCard
              label="Total users"
              value={formatNumber(analytics.totalUsers)}
              change={period?.change.users}
              sub={`${formatNumber(period?.newUsers)} joined`}
              icon="users"
            />
            <StatCard
              label="Creators"
              value={formatNumber(analytics.totalCreators)}
              change={period?.change.creators}
              sub={`${formatNumber(period?.newCreators)} new`}
              icon="dashboard"
            />
            <StatCard
              label="Tracks"
              value={formatNumber(analytics.totalTracks)}
              change={period?.change.tracks}
              sub={`${formatNumber(period?.newTracks)} uploaded`}
              icon="tracks"
            />
            <StatCard
              label="All-time plays"
              value={formatNumber(analytics.totalPlays)}
              change={period?.change.plays}
              sub={`${formatNumber(period?.plays)} in period`}
              icon="analytics"
            />
          </>
        ) : null}
      </div>

      {/* Needs attention */}
      {attention.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {attention.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`admin-stat flex items-center gap-3 p-4 ${item.count > 0 ? 'border-primary/40' : ''}`}
            >
              <span
                className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl ${
                  item.count > 0 ? 'bg-primary/15 text-primary' : 'bg-gray-800 text-gray-500'
                }`}
              >
                <AdminIcon name={item.icon} className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-gray-300">{item.label}</span>
                <span className={`text-xs ${item.count > 0 ? 'text-primary' : 'text-gray-500'}`}>
                  {item.count > 0 ? `${item.count} waiting` : 'All clear'}
                </span>
              </span>
              <span className="text-2xl font-bold tabular-nums text-white">{item.count}</span>
            </Link>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Recent users */}
        <section className="admin-panel p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold text-white">Newest users</h2>
            <Link href="/admin/users" className="text-sm text-primary hover:underline">
              All users
            </Link>
          </div>
          {loading && !analytics ? (
            <RowsSkeleton />
          ) : !analytics?.recentUsers?.length ? (
            <p className="py-8 text-center text-sm text-gray-500">No users yet.</p>
          ) : (
            <ul className="divide-y divide-gray-800/70">
              {analytics.recentUsers.map((u) => (
                <li key={u.id} className="flex items-center gap-3 py-3">
                  <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-gray-800 text-sm font-semibold text-gray-300">
                    {(u.name || '?').charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-white">{u.name}</span>
                    <span className="block truncate text-xs text-gray-500">{u.email}</span>
                  </span>
                  <span className={`hidden rounded-full px-2 py-0.5 text-xs font-medium capitalize sm:inline ${roleStyle(u.role)}`}>
                    {u.role}
                    {u.creatorType ? ` · ${u.creatorType}` : ''}
                  </span>
                  <span className="w-20 text-right text-xs text-gray-500">
                    {new Date(u.createdAt).toLocaleDateString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Top tracks */}
        <section className="admin-panel p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold text-white">Most played tracks</h2>
            <Link href="/admin/content" className="text-sm text-primary hover:underline">
              All content
            </Link>
          </div>
          {loading && !analytics ? (
            <RowsSkeleton />
          ) : !analytics?.trendingTracks?.length ? (
            <p className="py-8 text-center text-sm text-gray-500">No tracks yet.</p>
          ) : (
            <ol className="divide-y divide-gray-800/70">
              {analytics.trendingTracks.map((t, i) => (
                <li key={t.id} className="flex items-center gap-3 py-3">
                  <span className="w-6 text-center text-sm font-bold tabular-nums text-gray-500">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-white">{t.title}</span>
                    <span className="block truncate text-xs text-gray-500">
                      {t.creatorId?.name || 'Unknown creator'}
                      {t.type ? ` · ${t.type}` : ''}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block text-sm font-semibold tabular-nums text-white">{formatNumber(t.plays)}</span>
                    <span className="block text-xs text-gray-500">plays</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  )
}
