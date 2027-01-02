import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { loadMuseumList } from '../lib/api'
import { inProgram, PROGRAM_OPTIONS } from '../lib/programs'
import type { MuseumListItem } from '../lib/types'
import ProgramBadges from '../components/ProgramBadges'
import { useMembers } from '../members/context'
import FavoriteButton from '../members/FavoriteButton'
import AddToTrip from '../trips/AddToTrip'
import { useHideVisited } from '../trips/hideVisited'
import { HideVisited, VisitButton, VisitedText } from '../trips/VisitParts'

type SortKey = 'state_province' | 'city' | 'museum_name' | 'museum_type' | 'time_needed' | 'reputation' | 'collection_based_strength' | 'overall_quality_score' | 'priority_score' | 'nearby_museum_count' | 'eca_score'

const REPUTATION_MAP: Record<number, string> = {
  0: 'International',
  1: 'National',
  2: 'Regional',
  3: 'Local',
}

// MRD v3: Collection-Based Strength (0-5 scale)
const COLLECTION_STRENGTH_MAP: Record<number, string> = {
  5: 'Canon-Defining',
  4: 'Major Scholarly',
  3: 'Strong Regional',
  2: 'Modest',
  1: 'Limited',
  0: 'None',
}

// MRD v3: ECA (0-5 scale)
const ECA_MAP: Record<number, string> = {
  5: 'Field-Shaping',
  4: 'Nationally Recognized',
  3: 'Strong Regional',
  2: 'Competent',
  1: 'Minimal',
  0: 'None',
}

export default function BrowsePage() {
  const { open } = useMembers()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [museums, setMuseums] = useState<MuseumListItem[]>([])

  const [q, setQ] = useState('')
  const [stateFilter, setStateFilter] = useState<string>('')
  const [domainFilter, setDomainFilter] = useState<string>('')
  const [params, setParams] = useSearchParams()
  const programFilter = params.get('program') ?? ''   // In the address, so that other pages can link to it
  const setProgramFilter = (program: string) => setParams(program ? { program } : {}, { replace: true })
  const [showScoredOnly, setShowScoredOnly] = useState(false)
  const [sortKey, setSortKey] = useState<SortKey>('overall_quality_score')
  const [sortDesc, setSortDesc] = useState(true)
  const [page, setPage] = useState(1)
  const pageSize = 100

  useEffect(() => {
    let cancelled = false
    loadMuseumList()
      .then((data) => {
        if (cancelled) return
        setMuseums(data.museums ?? [])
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

  const scoredCount = useMemo(() => {
    return museums.filter(m => m.is_scoreable && (m.impressionist_strength || m.modern_contemporary_strength)).length
  }, [museums])

  const facets = useMemo(() => {
    const states = new Set<string>()
    const domains = new Set<string>()
    for (const m of museums) {
      if (m.state_province) states.add(String(m.state_province))
      if (m.primary_domain) domains.add(String(m.primary_domain))
    }
    const sortAlpha = (a: string, b: string) => String(a).localeCompare(String(b))
    return {
      states: Array.from(states).sort(sortAlpha),
      domains: Array.from(domains).sort(sortAlpha),
    }
  }, [museums])

  const hiding = useHideVisited()
  const { hide, visited } = hiding
  const matching = useMemo(() => {
    const qn = q.trim().toLowerCase()

    const out: MuseumListItem[] = []
    for (const m of museums) {
      // Text search
      if (qn) {
        const hay = [m.museum_name, m.city, ...(m.alternate_names ?? [])].filter(Boolean).map(s => String(s).toLowerCase()).join(' | ')
        if (!hay.includes(qn)) continue
      }

      // Filters
      if (stateFilter && String(m.state_province).toLowerCase() !== stateFilter.toLowerCase()) continue
      if (domainFilter && String(m.primary_domain ?? '').toLowerCase() !== domainFilter.toLowerCase()) continue
      
      if (!inProgram(m, programFilter)) continue

      // Scoring filters
      if (showScoredOnly && (!m.is_scoreable || (!m.impressionist_strength && !m.modern_contemporary_strength))) continue

      out.push(m)
    }
    return out
  }, [museums, q, stateFilter, domainFilter, programFilter, showScoredOnly])

  const filtered = useMemo(() => (hide ? matching.filter(({ museum_id }) => !visited.has(museum_id)) : matching), [matching, hide, visited])

  const sorted = useMemo(() => {
    const arr = [...filtered]
    arr.sort((a, b) => {
      let comparison = 0

      if (sortKey === 'museum_name') {
        comparison = String(a.museum_name || '').localeCompare(String(b.museum_name || ''))
      } else if (sortKey === 'state_province') {
        comparison = String(a.state_province || '').localeCompare(String(b.state_province || ''))
      } else if (sortKey === 'city') {
        comparison = String(a.city || '').localeCompare(String(b.city || ''))
      } else if (sortKey === 'museum_type') {
        comparison = String(a.museum_type || '').localeCompare(String(b.museum_type || ''))
      } else if (sortKey === 'time_needed') {
        comparison = String(a.time_needed || '').localeCompare(String(b.time_needed || ''))
      } else if (sortKey === 'reputation') {
        comparison = (a.reputation ?? 999) - (b.reputation ?? 999)
      } else if (sortKey === 'collection_based_strength') {
        comparison = (a.collection_based_strength ?? -1) - (b.collection_based_strength ?? -1)
      } else if (sortKey === 'eca_score') {
        comparison = (a.eca_score ?? -1) - (b.eca_score ?? -1)
      } else if (sortKey === 'overall_quality_score') {
        comparison = (a.overall_quality_score ?? -1) - (b.overall_quality_score ?? -1)
      } else if (sortKey === 'priority_score') {
        comparison = (a.priority_score ?? 999) - (b.priority_score ?? 999)
      } else if (sortKey === 'nearby_museum_count') {
        comparison = (a.nearby_museum_count ?? 0) - (b.nearby_museum_count ?? 0)
      }

      if (sortDesc) comparison = -comparison
      if (comparison === 0) {
        comparison = String(a.museum_name).localeCompare(String(b.museum_name))
      }
      return comparison
    })
    return arr
  }, [filtered, sortKey, sortDesc])

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize))
  const paged = useMemo(() => {
    const start = (page - 1) * pageSize
    return sorted.slice(start, start + pageSize)
  }, [sorted, page, pageSize])

  // Reset to page 1 when filters change - this is intentional UX behavior
  useEffect(() => {
    setPage(1) // eslint-disable-line react-hooks/set-state-in-effect
  }, [q, stateFilter, domainFilter, programFilter, showScoredOnly, hide])

  const handleDownloadCSV = () => {
    // Define the columns we want to export
    const columns = [
      { key: 'state_province', header: 'State' },
      { key: 'city', header: 'City' },
      { key: 'museum_name', header: 'Museum Name' },
      { key: 'museum_type', header: 'Type' },
      { key: 'primary_domain', header: 'Domain' },
      { key: 'programs', header: 'Reciprocal Programs' },
      { key: 'time_needed', header: 'Time Needed' },
      { key: 'reputation', header: 'Reputation', format: (val: number | null | undefined) => val !== null && val !== undefined ? REPUTATION_MAP[val] : '' },
      { key: 'collection_based_strength', header: 'Collection Strength', format: (val: number | null | undefined) => val !== null && val !== undefined ? COLLECTION_STRENGTH_MAP[val] : '' },
      { key: 'eca_score', header: 'ECA Score', format: (val: number | null | undefined) => val !== null && val !== undefined ? ECA_MAP[val] : '' },
      { key: 'overall_quality_score', header: 'Quality Score' },
      { key: 'priority_score', header: 'Priority Score' },
      { key: 'nearby_museum_count', header: 'Nearby Museums' },
      { key: 'impressionist_strength', header: 'Impressionist Strength' },
      { key: 'modern_contemporary_strength', header: 'Modern/Contemporary Strength' },
      { key: 'historical_context_score', header: 'Historical Context' },
      { key: 'must_see_candidate', header: 'Must-See Candidate' },
      { key: 'website', header: 'Website' },
      { key: 'street_address', header: 'Address' },
      { key: 'postal_code', header: 'Postal Code' },
      { key: 'latitude', header: 'Latitude' },
      { key: 'longitude', header: 'Longitude' },
      { key: 'phone', header: 'Phone' },
    ]

    // Escape CSV values
    const escapeCSV = (value: unknown): string => {
      if (value === null || value === undefined) return ''
      const str = Array.isArray(value) ? value.join('; ') : String(value)
      // Escape double quotes and wrap in quotes if contains comma, quote, or newline
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`
      }
      return str
    }

    // Build CSV content
    const headers = columns.map(col => col.header).join(',')
    const rows = sorted.map(museum => {
      return columns.map(col => {
        const value = (museum as Record<string, unknown>)[col.key]
        const formatted = col.format ? col.format(value as number | null | undefined) : value
        return escapeCSV(formatted)
      }).join(',')
    })

    const csvContent = [headers, ...rows].join('\n')

    // Create blob and download
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)
    
    // Generate filename with timestamp and filter info
    const timestamp = new Date().toISOString().split('T')[0]
    let filename = `museums-${timestamp}`
    if (stateFilter) filename += `-${stateFilter}`
    if (domainFilter) filename += `-${domainFilter}`
    if (programFilter) filename += `-${programFilter.replace(/\W/g, '')}`
    if (showScoredOnly) filename += '-scored'
    filename += '.csv'
    
    link.href = url
    link.download = filename
    link.style.display = 'none'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-center">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-brand border-r-transparent"></div>
          <p className="mt-4 text-muted">Loading museums...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="rounded-lg border border-danger/30 bg-danger-tint p-6">
        <h2 className="text-lg font-semibold text-danger">Error Loading Data</h2>
        <p className="mt-2 text-danger">{error}</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Hero Section */}
      <div className="rounded-xl bg-gradient-to-br from-brand to-brand-deep p-8 text-white shadow-xl">
        <h1 className="text-4xl font-bold">Museum Master Data</h1>
        <p className="mt-3 text-xl text-on-footer">
          {museums.length.toLocaleString()} museums • {scoredCount} with AI-powered art scoring
        </p>
      </div>

      {/* Filters */}
      <div className="rounded-lg border border-line bg-panel p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold text-ink">Filters & Search</h2>
        
        {/* Search */}
        <div className="mb-4">
          <input
            type="text"
            placeholder="Search by museum name or city..."
            className="w-full rounded-md border border-line px-4 py-2 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>

        {/* Filters Row */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <div>
            <label className="block text-sm font-medium text-ink mb-2">State</label>
            <select
              className="w-full rounded-md border border-line px-4 py-2 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
            >
              <option value="">All States</option>
              {facets.states.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-ink mb-2">Type</label>
            <select
              className="w-full rounded-md border border-line px-4 py-2 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              value={domainFilter}
              onChange={(e) => setDomainFilter(e.target.value)}
            >
              <option value="">All Types</option>
              {facets.domains.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="program-filter" className="block text-sm font-medium text-ink mb-2">Reciprocal membership</label>
            <select
              id="program-filter"
              className="w-full rounded-md border border-line px-4 py-2 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              value={programFilter}
              onChange={(e) => setProgramFilter(e.target.value)}
            >
              {PROGRAM_OPTIONS.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-line text-brand focus:ring-2 focus:ring-brand/20"
                checked={showScoredOnly}
                onChange={(e) => setShowScoredOnly(e.target.checked)}
              />
              <span className="text-sm font-medium text-ink">AI-Scored Only ({scoredCount})</span>
            </label>
          </div>
        </div>
      </div>

      {/* Results Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
        <div className="flex items-center gap-4">
          <span>
            Showing {((page - 1) * pageSize) + 1}–{Math.min(page * pageSize, sorted.length)} of {sorted.length.toLocaleString()} museums
          </span>
          <button
            onClick={handleDownloadCSV}
            className="flex items-center gap-2 rounded-md border border-success bg-success-tint px-3 py-1.5 text-sm font-medium text-success hover:bg-success-tint"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            Download CSV ({sorted.length})
          </button>
        </div>
        {totalPages > 1 && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage(Math.max(1, page - 1))}
              disabled={page === 1}
              className="rounded-md border border-line px-3 py-1.5 text-sm font-medium text-ink hover:bg-page disabled:opacity-50 disabled:cursor-not-allowed"
            >
              ← Prev
            </button>
            <span>Page {page} of {totalPages}</span>
            <button
              onClick={() => setPage(Math.min(totalPages, page + 1))}
              disabled={page === totalPages}
              className="rounded-md border border-line px-3 py-1.5 text-sm font-medium text-ink hover:bg-page disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Next →
            </button>
          </div>
        )}
      </div>

      <HideVisited hiding={hiding} hidden={matching.length - filtered.length} />

      {/* Table */}
      <div className="relative overflow-x-auto rounded-lg border border-line bg-panel shadow-sm">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-line bg-page">
              <th className="px-2 py-3"><span className="sr-only">Save</span></th>
              <SortableHeader label="State" sortKey="state_province" currentSort={sortKey} desc={sortDesc} onSort={setSortKey} onToggleDesc={() => setSortDesc(!sortDesc)} />
              <SortableHeader label="City" sortKey="city" currentSort={sortKey} desc={sortDesc} onSort={setSortKey} onToggleDesc={() => setSortDesc(!sortDesc)} />
              <SortableHeader label="Museum Name" sortKey="museum_name" currentSort={sortKey} desc={sortDesc} onSort={setSortKey} onToggleDesc={() => setSortDesc(!sortDesc)} />
              <SortableHeader label="Type" sortKey="museum_type" currentSort={sortKey} desc={sortDesc} onSort={setSortKey} onToggleDesc={() => setSortDesc(!sortDesc)} />
              <SortableHeader label="Time Needed" sortKey="time_needed" currentSort={sortKey} desc={sortDesc} onSort={setSortKey} onToggleDesc={() => setSortDesc(!sortDesc)} />
              <SortableHeader label="Reputation" sortKey="reputation" currentSort={sortKey} desc={sortDesc} onSort={setSortKey} onToggleDesc={() => setSortDesc(!sortDesc)} />
              <SortableHeader label="Collection" sortKey="collection_based_strength" currentSort={sortKey} desc={sortDesc} onSort={setSortKey} onToggleDesc={() => setSortDesc(!sortDesc)} />
              <SortableHeader label="Quality ↑" sortKey="overall_quality_score" currentSort={sortKey} desc={sortDesc} onSort={setSortKey} onToggleDesc={() => setSortDesc(!sortDesc)} />
              <SortableHeader label="Priority ↓" sortKey="priority_score" currentSort={sortKey} desc={sortDesc} onSort={setSortKey} onToggleDesc={() => setSortDesc(!sortDesc)} />
              <SortableHeader label="Nearby" sortKey="nearby_museum_count" currentSort={sortKey} desc={sortDesc} onSort={setSortKey} onToggleDesc={() => setSortDesc(!sortDesc)} />
            </tr>
          </thead>
          <tbody>
            {paged.map((museum, idx) => (
              <tr key={museum.museum_id} className={`border-b border-line hover:bg-page ${idx % 2 === 0 ? 'bg-panel' : 'bg-page/30'}`}>
                <td className="px-2 py-1">
                  <div className="flex items-center gap-1">
                    <AddToTrip museum={museum} compact />
                    {open && <FavoriteButton museum={museum} compact />}
                    <VisitButton museum={museum} compact />
                  </div>
                </td>
                <td className="px-4 py-3 text-ink">{museum.state_province}</td>
                <td className="px-4 py-3 text-ink">{museum.city}</td>
                <td className="px-4 py-3">
                  <Link
                    to={`/museums/${museum.museum_id}`}
                    className="font-medium text-brand hover:underline"
                  >
                    {museum.museum_name}
                    {museum.must_see_candidate && <span className="ml-1 text-brand" title="Must-See Candidate">★</span>}
                  </Link>
                  <span className="block"><VisitedText id={museum.museum_id} /></span>
                  <ProgramBadges programs={museum.programs} />
                </td>
                <td className="px-4 py-3 text-muted">{museum.museum_type || '—'}</td>
                <td className="px-4 py-3 text-muted">{museum.time_needed || '—'}</td>
                <td className="px-4 py-3 text-muted">
                  {museum.reputation !== null && museum.reputation !== undefined ? REPUTATION_MAP[museum.reputation] : '—'}
                </td>
                <td className="px-4 py-3 text-muted">
                  {museum.collection_based_strength !== null && museum.collection_based_strength !== undefined ? COLLECTION_STRENGTH_MAP[museum.collection_based_strength] : '—'}
                </td>
                <td className="px-4 py-3 text-center font-medium text-success">
                  {museum.overall_quality_score !== null && museum.overall_quality_score !== undefined ? museum.overall_quality_score : '—'}
                </td>
                <td className="px-4 py-3 text-center font-medium text-brand">
                  {museum.priority_score !== null && museum.priority_score !== undefined ? museum.priority_score.toFixed(1) : '—'}
                </td>
                <td className="px-4 py-3 text-center text-muted">
                  {museum.nearby_museum_count || '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination Bottom */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 border-t border-line pt-6">
          <button
            onClick={() => setPage(Math.max(1, page - 1))}
            disabled={page === 1}
            className="rounded-md border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-page disabled:opacity-50 disabled:cursor-not-allowed"
          >
            ← Previous
          </button>
          <span className="px-4 py-2 text-sm text-muted">
            Page {page} of {totalPages}
          </span>
          <button
            onClick={() => setPage(Math.min(totalPages, page + 1))}
            disabled={page === totalPages}
            className="rounded-md border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-page disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Next →
          </button>
        </div>
      )}
    </div>
  )
}

function SortableHeader({ 
  label, 
  sortKey, 
  currentSort, 
  desc, 
  onSort, 
  onToggleDesc 
}: { 
  label: string
  sortKey: SortKey
  currentSort: SortKey
  desc: boolean
  onSort: (key: SortKey) => void
  onToggleDesc: () => void
}) {
  const isActive = currentSort === sortKey
  return (
    <th 
      className="px-4 py-3 text-left font-semibold text-ink cursor-pointer hover:bg-soft select-none"
      onClick={() => {
        if (isActive) {
          onToggleDesc()
        } else {
          onSort(sortKey)
        }
      }}
    >
      <div className="flex items-center gap-1">
        {label}
        {isActive && (
          <span className="text-brand">{desc ? '↓' : '↑'}</span>
        )}
      </div>
    </th>
  )
}
