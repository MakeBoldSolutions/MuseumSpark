/**
 * What the ranking page can weigh. Each signal gives a museum a level from 0 to 5, or nothing when we do not know. To add
 * a slider, add a signal here: the page reads the list. Nothing here asks a language model.
 *
 * A normal signal goes from "none" to "outstanding". It can have a score (written with AI from Wikipedia and museum websites,
 * or by the product owner) and a number of paintings (a fact). The higher one counts, because our list of paintings is
 * incomplete: owning many is evidence, owning none that we know of is not. So no paintings means "not known", never 0.
 *
 * A spectrum has a name for each end (`ends`). Neither end is better: the visitor pulls the slider to the one they like.
 *
 * A mood is a spectrum that a small language model on our own computer read from the descriptions, so it is a guess. The page
 * keeps moods apart from the rest.
 */

/** A signal with fewer museums than this is left out until the data is there. */
export const fewestMuseums = 100
/** What a museum's paintings say about its taste means little below this number. */
export const fewestPaintings = 5

// Paintings needed for levels 2 to 5. Set from the museums that have both: those scored 2, 3, 4 and 5 for Impressionism
// own a median of 2, 16, 45 and 314 such paintings.
const somePainters = [1, 5, 25, 150]
const wholeCollection = [10, 50, 250, 1500]

/** A level from a number of paintings, with steps in between so that more paintings always count for more. */
export function levelOf(paintings, steps = somePainters) {
  if (!paintings || paintings < steps[0]) return null
  for (let i = 1; i < steps.length; i++) {
    if (paintings < steps[i]) return 1 + i + Math.log(paintings / steps[i - 1]) / Math.log(steps[i] / steps[i - 1])
  }
  return 5
}

// --- Painters, from their facts in Wikidata ---

const firstModernYear = 1869   // Matisse. Before it, painting was not abstract.
const impressionism = new Set(['Q40415', 'Q166713', 'Q150091', 'Q200034', 'Q24191572'])   // Also Post- and Neo-Impressionism, pointillism
const abstraction = new Set([
  'Q128115', 'Q177725', 'Q217213', 'Q173436', 'Q7971736', 'Q369418', 'Q1164982', 'Q207445', 'Q1054254', 'Q1147263', 'Q207103',
  'Q182331', 'Q1962478', 'Q191970', 'Q519443', 'Q2615798', 'Q2872628', 'Q16912393', 'Q1972942',
])   // Abstract art and expressionism, action painting, Minimalism, color field, hard-edge, De Stijl, Constructivism, op art and the like
const halfway = new Set(['Q42934', 'Q60367157', 'Q1086353', 'Q131221', 'Q80113', 'Q1362030', 'Q166593', 'Q212611', 'Q124354'])   // Cubism, Futurism, Expressionism, Fauvism, COBRA, Bauhaus
const home = new Set(['Q30', 'Q16'])   // The United States and Canada

const any = (values, set) => values?.some((value) => set.has(value)) ?? false

/** Every painter counts in at most one period. */
export function periodOf({ born, movements }) {
  if (!born) return null
  if (born < 1800) return 'older'
  if (born >= firstModernYear) return 'modern'
  return any(movements, impressionism) ? 'impressionist' : null
}

/** 0 for realistic, 1 for abstract, nothing for a later painter whose movement is not known. */
export function abstractionOf({ born, movements }) {
  if (born && born < firstModernYear) return 0
  if (any(movements, abstraction)) return 1
  if (any(movements, halfway)) return 0.5
  return movements?.length ? 0 : null
}

export const isFromHere = ({ countries }) => (countries?.length ? (any(countries, home) ? 1 : 0) : null)

// --- Signals ---

const first = (...values) => values.find((value) => value != null) ?? null
const named = (levels, ...values) => first(...values.map((value) => levels[value]))

function artOrHistory({ primary_domain: domain, museum_type: type }) {
  if (domain === 'Art' || type === 'Art Museum' || type === 'Contemporary Art') return 0
  if (domain === 'History' || ['History Museum', 'Historic Preservation', 'Historic Site'].includes(type)) return 5
  return domain === 'Mixed' || type === 'General Museum' ? 2.5 : null
}

export const signals = [
  {
    id: 'impressionist', group: 'art', label: 'Impressionist art', hint: 'Monet, Renoir, Van Gogh and others of their time',
    score: (m) => first(m.planner_impressionist_strength, m.impressionist_strength), paintings: 'impressionist',
  },
  {
    id: 'modern', group: 'art', label: 'Modern art', hint: 'Painters born from 1869 on, up to today',
    score: (m) => first(m.planner_modern_contemporary_strength, m.modern_contemporary_strength), paintings: 'modern',
  },
  {
    id: 'older', group: 'art', label: 'Older art', hint: 'Painters born before 1800, and older traditions',
    score: (m) => first(m.planner_traditional_strength, m.hat_strength), paintings: 'older',
  },
  { id: 'women', group: 'art', label: 'Art by women', hint: 'Cassatt, O’Keeffe, Morisot and others', paintings: 'women' },
  { id: 'abstract', group: 'taste', label: 'Realistic or abstract', ends: ['Realistic', 'Abstract'], hint: 'From the movements of its painters', share: abstractionOf },
  { id: 'local', group: 'taste', label: 'From abroad or from here', ends: ['From abroad', 'American, Canadian'], hint: 'From the citizenship of its painters', share: isFromHere },
  { id: 'field', group: 'place', label: 'Art or history', ends: ['Art', 'History'], hint: 'The kind of museum', score: artOrHistory },
  {
    id: 'fame', group: 'place', label: 'Hidden gem or famous', ends: ['Hidden gem', 'Famous'], hint: 'Known locally, or around the world',
    score: (m) => first(named({ International: 5, National: 4, Regional: 2.5, 'Supra-Local': 1.5, Local: 0.5 }, m.planner_reputation_level, m.reputation_level), [5, 4, 2.5, 0.5][m.reputation]),
  },
  {
    id: 'size', group: 'place', label: 'Small or large', ends: ['Small', 'Large'], hint: 'The collection, not the building',
    score: (m) => first(named({ Flagship: 5, Strong: 4, Moderate: 2.5, Small: 1 }, m.planner_collection_level, m.collection_level), [5, 4, 2.5, 1][m.collection_tier]),
    paintings: 'all', steps: wholeCollection,
  },
  { id: 'city', group: 'place', label: 'Quiet town or big city', ends: ['Quiet town', 'Big city'], hint: 'Where the museum is', score: (m) => [null, 5, 2.5, 0][m.city_tier] },
  { id: 'history', group: 'place', label: 'Tells its story well', hint: 'History and setting', score: (m) => first(m.planner_historical_context, m.historical_context_score) },
  { id: 'family', group: 'mood', label: 'For adults or for families', ends: ['For adults', 'For families'], hint: 'In-depth, or hands-on for children', mood: true },
  { id: 'lively', group: 'mood', label: 'Calm or lively', ends: ['Calm', 'Lively'], hint: 'Quiet looking, or lots going on', mood: true },
  { id: 'outdoors', group: 'mood', label: 'Indoors or outdoors', ends: ['Indoors', 'Outdoors'], hint: 'Galleries, or gardens and grounds', mood: true },
  { id: 'exhibitions', group: 'place', label: 'Exhibitions', hint: 'Known for the shows it makes', score: (m) => first(m.planner_exhibition_advantage, m.eca_score) },
]

const round = (value) => Math.round(value * 100) / 100

/** What the paintings of each museum add up to. */
function readPaintings({ artists, holdings }) {
  const shares = signals.filter(({ share }) => share)
  const owned = new Map()
  for (const { museum_id, artist, paintings } of holdings) {
    if (!owned.has(museum_id)) owned.set(museum_id, { all: 0, impressionist: 0, modern: 0, older: 0, women: 0, shares: Object.fromEntries(shares.map(({ id }) => [id, [0, 0]])) })
    const counts = owned.get(museum_id)
    const facts = artists[artist]
    const period = periodOf(facts)
    counts.all += paintings
    if (period) counts[period] += paintings
    if (facts.woman) counts.women += paintings
    for (const { id, share } of shares) {
      const value = share(facts)
      if (value == null) continue
      counts.shares[id][0] += value * paintings
      counts.shares[id][1] += paintings
    }
  }
  return owned
}

/** Spreads values evenly from 0 to 5 by comparing the museums: nearly all shares lean the same way, and moods have no unit. */
function spread(known, share) {
  const sorted = [...known.values()].sort((a, b) => a - b)
  return new Map([...known].map(([museum, value]) => {
    const below = sorted.findIndex((other) => other >= value)
    const same = sorted.findLastIndex((other) => other === value) - below
    const level = round((5 * (below + same / 2)) / Math.max(1, sorted.length - 1))
    return [museum, share ? [level, Math.round(value * 100)] : [level]]
  }))
}

/**
 * The file for the ranking page. A museum's entry is [level] for a score, and [level, number] for a fact: a number of
 * paintings, or the percentage of them at the high end of a spectrum.
 * "typical" is the level that stands in for what is not known: a low one, and for a spectrum also one for the other end.
 */
export function buildRanking(museums, art, moods = new Map()) {
  const owned = readPaintings(art)
  const levels = {}
  const used = []
  for (const { id, group, label, hint, ends, score, paintings, steps, share, mood } of signals) {
    let known = new Map()
    for (const museum of museums) {
      const counts = owned.get(museum.museum_id)
      if (mood) {
        const value = moods.get(museum.museum_id)?.[id]
        if (value != null) known.set(museum.museum_id, value)
        continue
      }
      if (share) {
        const [sum, of] = counts?.shares[id] ?? [0, 0]
        if (of >= fewestPaintings) known.set(museum.museum_id, sum / of)
        continue
      }
      const scored = score?.(museum) ?? null
      const counted = (counts && paintings && levelOf(counts[paintings], steps)) ?? null
      if (scored == null && counted == null) continue
      known.set(museum.museum_id, counted != null && counted >= (scored ?? 0) ? [round(counted), counts[paintings]] : [scored])
    }
    if (known.size < fewestMuseums) continue
    if (share || mood) known = spread(known, share)
    const sorted = [...known.values()].map(([level]) => level).sort((a, b) => a - b)
    used.push({
      id, group, label, hint, ...(ends && { ends }), ...(share && { share: true }), ...(mood && { mood }), known: known.size,
      facts: [...known.values()].filter((entry) => entry.length > 1).length,
      typical: [sorted[Math.floor(sorted.length / 4)], sorted[Math.floor((sorted.length * 3) / 4)]],
    })
    for (const [museum, entry] of known) (levels[museum] ??= {})[id] = entry
  }
  return { signals: used, museums: levels }
}
