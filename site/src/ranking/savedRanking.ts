/** The visitor's own ranking, as the ranking page writes it in its address. It stays in this browser. */
const SAVED = 'museumspark.ranking'

/** Storage can be full or switched off. The site works without it. */
export function readSavedRanking(): string {
  try {
    return localStorage.getItem(SAVED) ?? ''
  } catch {
    return ''
  }
}

export function writeSavedRanking(rules: string): boolean {
  try {
    if (rules) localStorage.setItem(SAVED, rules)
    else localStorage.removeItem(SAVED)
    return true
  } catch {
    return false
  }
}
