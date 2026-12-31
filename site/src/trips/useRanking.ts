import { useEffect, useMemo, useState } from 'react'
import { loadHoldings, loadRanking } from '../lib/api'
import { hasWeights, PAINTERS, readRules, type RankingFile, type Rules } from '../lib/ranking'
import type { ArtistHoldings } from '../lib/search'
import { readSavedRanking } from '../ranking/savedRanking'

export type RankingData = {
  file: RankingFile
  /** The visitor's saved ranking, with the paintings by its painters. Null without one. */
  own: { rules: Rules; holdings: ArtistHoldings[]; address: string } | null
}

/** What is needed to put museums in order. The files depend on the visitor's painters, never on the trip. */
export function useRanking(): { data: RankingData | null; failed: boolean } {
  const [address] = useState(readSavedRanking)
  const [data, setData] = useState<RankingData | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let current = true
    const load = async (): Promise<RankingData> => {
      const file = await loadRanking()
      const rules = readRules(new URLSearchParams(address), file.signals)
      const holdings = rules.weights[PAINTERS] ? await Promise.all(rules.artists.map(loadHoldings)) : []
      return { file, own: hasWeights(rules.weights) ? { rules, holdings, address } : null }
    }
    load().then((loaded) => { if (current) setData(loaded) }).catch(() => { if (current) setFailed(true) })
    return () => { current = false }
  }, [address])
  return useMemo(() => ({ data, failed }), [data, failed])
}
