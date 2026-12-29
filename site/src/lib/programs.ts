import type { MuseumListItem, ProgramLimits } from './types'

/** What a card gets you. In our own words, from each program's published rules. */
export const PROGRAM_GUIDE: Record<string, { kind: string; /** Who runs it and how it began, only where the program says so. */ run: string; gets: string; people: string; know: string }> = {
  NARM: {
    kind: 'The largest: art, history, gardens, science and children’s museums',
    run: 'The NARM Association. It began in Florida in the 1980s with a small group of museums, was run by volunteers, and became a company in 2013.',
    gets: 'Free or member admission, member discounts in the shop and on concert and lecture tickets',
    people: 'Usually two people, or a family as the museum you visit defines it. Guests need their own card.',
    know: 'About one museum in twenty turns away members of a museum nearby, usually within 15 miles.',
  },
  ROAM: {
    kind: 'Art, history and culture, in North America and a few places abroad',
    run: 'A volunteer board of museum membership staff. It began in February 2013 and is free for museums.',
    gets: 'Member admission, member discount in the shop, often member prices for events',
    people: 'Usually two people. Each museum decides.',
    know: 'Some museums leave out members of another museum within 25 miles.',
  },
  'Mod/Co': {
    kind: 'Modern and contemporary art',
    run: 'The Museum of Contemporary Art Chicago',
    gets: 'Free admission. Other benefits differ by museum.',
    people: 'Each museum decides.',
    know: 'The program asks for a membership of at least $150 a year. Look for its logo on your card.',
  },
  MARP: {
    kind: 'Large art museums',
    run: 'We found no office of its own. The Baltimore Museum of Art answers questions.',
    gets: 'Free admission to the permanent collection, a shop discount, and some special exhibitions',
    people: 'Each museum decides.',
    know: 'It takes no new museums at the moment.',
  },
  AMRN: {
    kind: 'Large art museums',
    run: 'We found no office or website of its own.',
    gets: 'Free admission to the permanent collection and a shop discount',
    people: 'Each museum decides.',
    know: 'Its latest public list is from 2019, so call first.',
  },
}

export const ANY_PROGRAM = 'any'
export const PROGRAM_OPTIONS: [value: string, label: string][] = [
  ['', 'All museums'], [ANY_PROGRAM, 'In any program'], ...Object.keys(PROGRAM_GUIDE).map((id): [string, string] => [id, id]),
]

export function inProgram(museum: Pick<MuseumListItem, 'programs'>, program: string): boolean {
  if (!program) return true
  return program === ANY_PROGRAM ? Boolean(museum.programs?.length) : Boolean(museum.programs?.includes(program))
}

export function describeLimits(limits: ProgramLimits): string[] {
  return [
    limits.miles && `Not for members of a museum within ${limits.miles} miles`,
    limits.events && 'Special exhibitions and events may cost extra',
    limits.except && `Does not include: ${limits.except}`,
    limits.mutual && 'Not for members of museums that limit this one’s members',
    limits.note,
  ].filter((text): text is string => Boolean(text))
}
