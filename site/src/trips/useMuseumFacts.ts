import { useEffect, useState } from 'react'
import { loadDirectory, loadMuseumList } from '../lib/api'
import type { MuseumListItem, ProgramLimits } from '../lib/types'

export type MuseumFacts = Map<string, { museum: MuseumListItem; programs: Record<string, ProgramLimits> }>

/**
 * What a trip shows about its museums. It loads the lists of all museums: a file for each museum would tell the web server
 * which museums are in the trip.
 */
export function useMuseumFacts(): { facts: MuseumFacts | null; failed: boolean; /** When the list was made. */ from?: string } {
  const [facts, setFacts] = useState<MuseumFacts | null>(null)
  const [from, setFrom] = useState<string>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    Promise.all([loadMuseumList(), loadDirectory()]).then(([list, directory]) => {
      setFrom(list.generated_at)
      const programs = new Map(directory.map((entry) => [entry.id, entry.programs]))
      setFacts(new Map(list.museums.map((museum) => [museum.museum_id, { museum, programs: programs.get(museum.museum_id) ?? {} }])))
    }).catch(() => setFailed(true))
  }, [])
  return { facts, failed, from }
}
