import { useEffect, useState } from 'react'
import { loadProgress } from '../lib/api'
import type { ProgressIndex } from '../lib/types'

export default function ProgressPage() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState<ProgressIndex | null>(null)

  useEffect(() => {
    let cancelled = false
    loadProgress()
      .then((p) => {
        if (cancelled) return
        setProgress(p)
        setLoading(false)
      })
      .catch((e: unknown) => {
        if (cancelled) return
        setError(e instanceof Error ? e.message : String(e))
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (loading) {
    return (
      <div className="rounded-lg border border-line bg-panel p-6">
        <div className="text-ink">Loading progress…</div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="rounded-lg border border-danger/30 bg-panel p-6">
        <div className="font-semibold text-danger">Failed to load progress</div>
        <div className="mt-2 text-sm text-ink">{error}</div>
      </div>
    )
  }

  if (!progress) {
    return null
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-line bg-panel p-4">
        <h1 className="text-xl font-semibold">Dataset progress</h1>
        <div className="mt-2 text-sm text-muted">Generated at {progress.generated_at}</div>

        <div className="mt-4 grid gap-3 md:grid-cols-4">
          <div className="rounded-lg border border-line bg-page p-3">
            <div className="text-xs font-semibold text-muted">Total</div>
            <div className="mt-1 text-2xl font-semibold">{progress.total_museums.toLocaleString()}</div>
          </div>
          <div className="rounded-lg border border-success/30 bg-success-tint p-3">
            <div className="text-xs font-semibold text-success">FULL</div>
            <div className="mt-1 text-2xl font-semibold text-success">{progress.full.toLocaleString()}</div>
          </div>
          <div className="rounded-lg border border-warning/30 bg-warning-tint p-3">
            <div className="text-xs font-semibold text-warning">Placeholder</div>
            <div className="mt-1 text-2xl font-semibold text-warning">
              {progress.placeholder.toLocaleString()}
            </div>
          </div>
          <div className="rounded-lg border border-line bg-page p-3">
            <div className="text-xs font-semibold text-muted">FULL %</div>
            <div className="mt-1 text-2xl font-semibold">{progress.full_pct}%</div>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-line bg-panel">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">By state/province</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-line text-sm">
            <thead className="bg-page">
              <tr>
                <th className="px-4 py-2 text-left font-semibold text-ink">State</th>
                <th className="px-4 py-2 text-right font-semibold text-ink">Total</th>
                <th className="px-4 py-2 text-right font-semibold text-ink">FULL</th>
                <th className="px-4 py-2 text-right font-semibold text-ink">Placeholder</th>
                <th className="px-4 py-2 text-right font-semibold text-ink">FULL %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {Object.entries(progress.by_state).map(([state, row]) => {
                const pct = row.total ? Math.round((row.full / row.total) * 10000) / 100 : 0
                return (
                  <tr key={state} className="hover:bg-page">
                    <td className="px-4 py-2 font-medium text-ink">{state}</td>
                    <td className="px-4 py-2 text-right text-ink">{row.total}</td>
                    <td className="px-4 py-2 text-right text-ink">{row.full}</td>
                    <td className="px-4 py-2 text-right text-ink">{row.placeholder}</td>
                    <td className="px-4 py-2 text-right text-ink">{pct}%</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
