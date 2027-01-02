import { readArtists, readPlaces, type Artist, type ArtistHoldings, type ArtistRow, type Place, type PlacesFile } from "./search";
import type { RankingFile } from "./ranking";
import type { AllMuseumsIndex, DirectoryEntry, Museum, MuseumList, ProgramsFile, CoverageFile, Rubric, ScoresFile } from "./types";

function assetUrl(pathname: string): string {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/?$/, "/");
  const path = pathname.replace(/^\//, "");
  return `${base}${path}`;
}

async function fetchJson<T>(pathname: string): Promise<T> {
  const url = assetUrl(pathname);
  // console.log(`Fetching: ${url}`)
  try {
    const resp = await fetch(url);
    if (!resp.ok) {
      throw new Error(
        `Fetch failed (${resp.status}) for ${pathname} (url: ${url})`
      );
    }
    return (await resp.json()) as T;
  } catch (e) {
    console.error(`Fetch error for ${url}`, e);
    throw e;
  }
}

declare const __LIST_SUMS__: Record<string, string>;

/** One of the lists that the browser can keep for trips. Its address has its content in it. See scripts/service-worker.js. */
function fetchList<T>(pathname: string): Promise<T> {
  const sum = __LIST_SUMS__[pathname];
  return fetchJson<T>(sum ? `${pathname}?v=${sum}` : pathname);
}

/** Every museum, with only the fields the browse page needs. Made by scripts/sync-data.mjs. */
export function loadMuseumList(): Promise<MuseumList> {
  return fetchList<MuseumList>("data/index/museum-list.json");
}

/** Every artist in the art facts, for the search page. Made by scripts/sync-data.mjs. */
export async function loadArtists(): Promise<Artist[]> {
  return readArtists(await fetchJson<ArtistRow[]>("data/art/artists.json"));
}

/** The museums that own paintings by one artist. */
export function loadHoldings(artistId: string): Promise<ArtistHoldings> {
  return fetchJson<ArtistHoldings>(`data/art/artists/${encodeURIComponent(artistId)}.json`);
}

/** The rules for each score. Made by scripts/sync-data.mjs from data/rubrics/. */
export function loadRubrics(): Promise<Rubric[]> {
  return fetchJson<Rubric[]>("data/rubrics/all.json");
}

/** The scores that a visitor can choose in the list of all museums. Made by scripts/scores.mjs. */
export function loadScores(): Promise<ScoresFile> {
  return fetchJson<ScoresFile>("data/index/scores.json");
}

/** What the ranking page can weigh, and the levels of each museum. */
export function loadRanking(): Promise<RankingFile> {
  return fetchJson<RankingFile>("data/index/ranking.json");
}

/** US and Canadian towns, to search from. */
export async function loadPlaces(): Promise<Place[]> {
  return readPlaces(await fetchList<PlacesFile>("data/places/places.json"));
}

/** The reciprocal membership programs. */
export function loadPrograms(): Promise<ProgramsFile> {
  return fetchJson<ProgramsFile>("data/programs/programs.json");
}

/** Every place in any program, for the directory. */
export function loadDirectory(): Promise<DirectoryEntry[]> {
  return fetchList<DirectoryEntry[]>("data/programs/directory.json");
}

/** The full index, over 14 MB. Use loadMuseumList for lists. */
export function loadAllMuseums(): Promise<AllMuseumsIndex> {
  // Try enriched index first, fallback to base index
  return fetchJson<AllMuseumsIndex>(
    "data/index/all-museums-enriched.json"
  ).catch(() => fetchJson<AllMuseumsIndex>("data/index/all-museums.json"));
}

export function loadCoverage(): Promise<CoverageFile> {
  return fetchJson<CoverageFile>("data/index/coverage.json");
}

/** One museum, or null if there is no museum with this ID. Files are made by scripts/sync-data.mjs. */
export async function loadMuseum(id: string): Promise<Museum | null> {
  if (!/^[a-z0-9-]+$/.test(id)) return null;
  const resp = await fetch(assetUrl(`data/museums/${id}.json`));
  // The dev and preview servers answer a missing file with the app's HTML page instead of a 404.
  if (resp.status === 404 || resp.headers.get("content-type")?.includes("text/html")) return null;
  if (!resp.ok) throw new Error(`Museum ${id} could not be loaded (${resp.status})`);
  return (await resp.json()) as Museum;
}
