import type { AllMuseumsIndex, MuseumList, ProgressIndex, StateFile } from "./types";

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

/** Every museum, with only the fields the browse page needs. Made by scripts/sync-data.mjs. */
export function loadMuseumList(): Promise<MuseumList> {
  return fetchJson<MuseumList>("data/index/museum-list.json");
}

/** The full index, over 14 MB. Use loadMuseumList for lists. */
export function loadAllMuseums(): Promise<AllMuseumsIndex> {
  // Try enriched index first, fallback to base index
  return fetchJson<AllMuseumsIndex>(
    "data/index/all-museums-enriched.json"
  ).catch(() => fetchJson<AllMuseumsIndex>("data/index/all-museums.json"));
}

export function loadProgress(): Promise<ProgressIndex> {
  return fetchJson<ProgressIndex>("data/index/progress.json");
}

export function loadStateFile(stateCode: string): Promise<StateFile> {
  const code = stateCode.toUpperCase();
  return fetchJson<StateFile>(`data/states/${code}.json`);
}
