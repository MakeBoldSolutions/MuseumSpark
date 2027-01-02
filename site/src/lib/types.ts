/** Who painted what a museum owns, from Wikidata. Made by scripts/builders/build-art-holdings.py. */
export type MuseumArt = {
  source: string;
  retrieved_on: string;
  /** All artists, also the ones that are not listed. */
  artist_count: number;
  /** The collection is shown at more than one museum. */
  shared: boolean;
  artists: { id: string; name: string; paintings: number; notable: { id: string; title: string }[] }[];
};

/** What a program's list says about one museum. Made by scripts/builders/build-memberships.py. */
export type ProgramLimits = {
  /** Events, special exhibitions and ticketed programs may cost extra. */
  events?: boolean;
  /** Not for members of a museum within this distance. */
  miles?: number;
  /** A part of the museum, or an event, that is not included. */
  except?: string;
  /** Not for members of museums that limit this one's members. */
  mutual?: boolean;
  note?: string;
};
export type Membership = {
  programs: { id: string; name: string; url: string; list_date: string; read_on?: string; limits: ProgramLimits }[];
  /** On the Walker Art Center's combined list. */
  walker: boolean;
};
/** data/programs/programs.json, made by scripts/sync-data.mjs. */
export type ProgramsFile = {
  programs: { id: string; name: string; url: string; list_date: string; read_on?: string; listed: number; museums: number; only: number; near_limit: number }[];
  walker: { url: string; read_on: string; listed: number; museums: number };
  /** With a page on this site. */
  museums: number;
  /** All, also without a page. */
  places: number;
  changes: { date: string; program: string; what: "joined" | "left"; name: string; city: string; place: string }[];
};
/** data/programs/directory.json: every place on any program's list. Without an ID it has no page here. */
export type DirectoryEntry = { id?: string; name: string; city: string; place: string; programs: Record<string, ProgramLimits>; walker?: boolean };

export type Museum = {
  art?: MuseumArt;
  membership?: Membership;
  /** Museums with a similar description, the most similar first. Made by scripts/builders/build-moods.py. */
  alike?: { id: string; name: string; city: string; place: string }[];

  // Identification
  museum_id: string;
  country: string;
  state_province: string;
  city: string;
  museum_name: string;
  alternate_names?: string[] | null;
  website?: string | null;

  // Classification & Status
  status?: "active" | "closed" | "seasonal" | "unknown" | null;
  museum_type?: string | null;
  primary_domain?:
    | "Art"
    | "History"
    | "Science"
    | "Culture"
    | "Specialty"
    | "Mixed"
    | null;
  primary_focus?: string | null;
  topics?: string[] | null;
  audience_focus?:
    | "General"
    | "Family"
    | "Academic"
    | "Children"
    | "Specialist"
    | null;

  // Location & Logistics
  street_address?: string | null;
  address_line2?: string | null;
  postal_code?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  place_id?: string | null;
  address_source?:
    | "official_website"
    | "google_places"
    | "wikipedia"
    | "manual"
    | "unknown"
    | null;
  address_last_verified?: string | null;

  neighborhood?: string | null;
  city_region?: string | null;
  timezone?: string | null;
  city_tier?: 1 | 2 | 3 | null;

  // Visiting Info
  open_hours_url?: string | null;
  tickets_url?: string | null;
  accessibility_url?: string | null;
  reservation_required?: boolean | null;
  best_season?: "Year-round" | "Spring" | "Summer" | "Fall" | "Winter" | null;
  /** v3.1.T: Quick stop ~1-1.25hr | Half day ~2.5-3hr | Most of the Day ~4-5hr | All Day ~6-7hr */
  time_needed?: "Quick stop" | "Half day" | "Most of the Day" | "All Day" | null;
  estimated_visit_minutes?: number | null;

  // Notes
  visit_priority_notes?: string | null;
  parking_notes?: string | null;
  public_transit_notes?: string | null;
  notes?: string | null;

  // ── Scoring & Metrics (MRD v3.1.T - March 2026) ──────────────────────────

  // Reputation & Collection Level (v3.1.T: named strings)
  /** Primary: International / National / Regional / Supra-Local / Local */
  reputation_level?: "International" | "National" | "Regional" | "Supra-Local" | "Local" | null;
  /** Primary: Flagship / Strong / Moderate / Small */
  collection_level?: "Flagship" | "Strong" | "Moderate" | "Small" | null;

  // Legacy integer fields (kept for backwards compatibility with existing data)
  /** @deprecated Use reputation_level. 0=International, 1=National, 2=Regional, 3=Local */
  reputation?: 0 | 1 | 2 | 3 | null;
  /** @deprecated Use collection_level. 0=Flagship, 1=Strong, 2=Moderate, 3=Small */
  collection_tier?: 0 | 1 | 2 | 3 | null;

  // Art Collection Strength Scores (0-5)
  /** Impressionist/Post-Impressionist collection strength */
  impressionist_strength?: 0 | 1 | 2 | 3 | 4 | 5 | null;
  /** Modern/Contemporary collection strength */
  modern_contemporary_strength?: 0 | 1 | 2 | 3 | 4 | 5 | null;
  /** Historical Art Traditions strength (v3.1.T). Tradition-based art: non-Western canons, workshop lineage, court art. */
  hat_strength?: 0 | 1 | 2 | 3 | 4 | 5 | null;
  /** Historical Context Score: quality and depth of historical interpretation (5 = Must-See qualifier) */
  historical_context_score?: 0 | 1 | 2 | 3 | 4 | 5 | null;
  /** Exhibitions & Curatorial Authority: programmatic influence beyond permanent holdings */
  eca_score?: 0 | 1 | 2 | 3 | 4 | 5 | null;
  /** The least the strengths can be, from the paintings we know of. Phase 3 writes it. */
  art_from_paintings?: Partial<Record<"impressionist_strength" | "modern_contemporary_strength" | "hat_strength", number>>;

  /** Scores by users that may count. A score on which users disagree is left out. Phase 1.95 writes it. */
  user_scores?: UserScores;
  /** Everything that users gave: who (a label), when, why and how they know. */
  user_scores_given?: { by: string; on: string; reason: string; source: string; scores: UserScores }[];

  /** Every rubric by a user, with the score of this museum when there is one. Made by scripts/scores.mjs for art museums. */
  scores_by_users?: ScoreByUsers[];
  /** Scores by users that count and were given before the rules changed. */
  older_rules?: string[];

  /** Suggestions of a small model that the owner accepted, and scores that the owner put in their place. Phase 1.96 writes it. */
  suggested_scores?: { model: string; rules: string; on: string; by_ai?: UserScores; by_owner?: UserScores };

  /** Overall depth/authority across all art categories */
  collection_based_strength?: 0 | 1 | 2 | 3 | 4 | 5 | null;

  // Derived Scoring Fields (v3.1.T)
  /** MAX(impressionist_strength, modern_contemporary_strength, hat_strength) */
  collection_based_pas?: number | null;
  /** MAX(collection_based_pas, eca_score) — used in Priority Score formula */
  effective_pas?: number | null;
  /** Primary art focus: strongest of the three collection axes */
  primary_art?: "Impressionist" | "Modern/Contemporary" | "Historical Art Traditions" | null;

  // Computed Scores
  /** Priority Score (lower = higher priority). Floor of 1. Formula: MAX(1, (6-eff_pas)*2 + (6-HC) + rep_penalty + coll_penalty + dual_bonus) */
  priority_score?: number | null;
  /** Behavioral routing tier (deterministic from priority score + qualifiers) */
  outcome_tier?: "Must-See" | "High Priority" | "Regionally Important" | "Detour" | "Consider" | "Background" | null;
  /** Subtype label for Detour/Consider tiers (e.g., Specialized Art Site, Kunsthalle, Locally Historic) */
  additional_labels?: string | null;
  /** Audit provenance: "v3.1.T | 2026-03-01 | NC" (NC=No Change, CH=Changed) */
  audit_tracker?: string | null;
  /** Flagged when historical_context_score = 5 or collection_based_pas = 5 */
  must_see_candidate?: boolean | null;

  nearby_museum_count?: number | null;
  is_scored?: boolean | null;
  is_scoreable?: boolean | null;
  scoring_version?: string | null;
  scored_by?: "assistant" | "manual" | "hybrid" | string | null;
  score_notes?: string | null;
  score_last_verified?: string | null;

  // ── Legacy planner fields from Phase 1.9 ─────────────────────────────────
  /** @deprecated Use priority_score */
  planner_priority_score?: number | null;
  /** @deprecated Use outcome_tier */
  planner_outcome_tier?: string | null;
  /** @deprecated Use additional_labels */
  planner_consider_label?: string | null;
  /** @deprecated Use historical_context_score */
  planner_historical_context?: number | null;
  /** @deprecated Use impressionist_strength */
  planner_impressionist_strength?: number | null;
  /** @deprecated Use modern_contemporary_strength */
  planner_modern_contemporary_strength?: number | null;
  /** @deprecated Use hat_strength */
  planner_traditional_strength?: number | null;
  /** @deprecated Use eca_score */
  planner_exhibition_advantage?: number | null;
  /** @deprecated Use collection_based_pas */
  planner_collection_pas?: number | null;
  /** @deprecated Use effective_pas */
  planner_effective_pas?: number | null;
  /** @deprecated Use reputation_level */
  planner_reputation_level?: string | null;
  /** @deprecated Use collection_level */
  planner_collection_level?: string | null;
  planner_notes?: string | null;
  planner_data_updated_at?: string | null;

  // Enriched Content (LLM-Generated Phase 2.5)
  content_summary?: string | null;
  content_description?: string | null;
  content_highlights?: string[] | null;
  content_generated_at?: string | null;
  content_model?: string | null;
  content_source?: string | null;

  // Legacy (removed field aliases)
  /** @deprecated Use primary_art */
  primary_art_focus?: "Impressionist" | "Modern/Contemporary" | "Historical Art Traditions" | null;
  /** @deprecated Use priority_score */
  overall_quality_score?: number | null;

  // Contact Info
  phone?: string | null;

  // Metadata
  data_sources?: string[] | null;
  confidence?: 1 | 2 | 3 | 4 | 5 | null;
  row_notes_internal?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
};

export type UserScores = Partial<
  Record<"impressionist_strength" | "modern_contemporary_strength" | "hat_strength" | "historical_context_score" | "eca_score", number>
  & Record<"reputation_level" | "collection_level", string>
>;

export type AllMuseumsIndex = {
  generated_at?: string;
  total_museums?: number;
  museums: Museum[];
};

export type MuseumListItem = Pick<
  Museum,
  | "museum_id" | "state_province" | "city" | "museum_name" | "alternate_names" | "museum_type"
  | "primary_domain" | "time_needed" | "reputation" | "collection_based_strength" | "eca_score"
  | "overall_quality_score" | "priority_score" | "nearby_museum_count" | "impressionist_strength"
  | "modern_contemporary_strength" | "historical_context_score" | "must_see_candidate" | "is_scoreable"
  | "website" | "open_hours_url" | "street_address" | "postal_code" | "latitude" | "longitude" | "phone" | "status"
> & { programs?: string[] };

export type MuseumList = {
  generated_at?: string;
  total_museums: number;
  museums: MuseumListItem[];
};

export type StateFile = {
  state?: string;
  state_code?: string;
  last_updated?: string;
  museums: Museum[];
};

export type ScoreByUsers = { id: string; name: string; made_by: string; score?: number; step?: string; older?: boolean; /** Users gave different scores, so none counts. */ disagree?: boolean };

/** data/index/scores.json. The number of a step is 0 for the lowest. A museum without a score is not in it. */
export type ScoresFile = {
  scores: { id: string; name: string; made_by?: string; steps: string[]; known: number }[];
  museums: Record<string, Record<string, number>>;
};

/** The rules for one score. Its ID is the name of the field. */
export type Rubric = {
  id: string;
  name: string;
  full_name?: string;
  version: string;
  /** "owner" or a label such as "user-1". Only for a rubric that is not one of the first eight. */
  made_by?: string;
  in_priority_score: boolean;
  about: string[];
  /** The highest first. A level is its own name. */
  steps: { value: number | string; name?: string; text: string; example?: { id: string; name: string; city: string } }[];
};

/** How many museums have something. Made by scripts/sync-data.mjs. */
export type Coverage = Record<"museums" | "website" | "position" | "membership" | "description" | "hours" | "art_museums" | "art_scored", number>;
/** data/index/coverage.json */
export type CoverageFile = { total: Coverage; places: Record<string, Coverage>; without_page: number };

/** Outcome tiers in priority order (highest to lowest travel gravity) */
export const OUTCOME_TIERS = [
  "Must-See",
  "High Priority",
  "Regionally Important",
  "Detour",
  "Consider",
  "Background",
] as const;

export type OutcomeTier = typeof OUTCOME_TIERS[number];

/** Reputation levels in priority order */
export const REPUTATION_LEVELS = [
  "International",
  "National",
  "Regional",
  "Supra-Local",
  "Local",
] as const;

export type ReputationLevel = typeof REPUTATION_LEVELS[number];

/** Collection levels in priority order */
export const COLLECTION_LEVELS = [
  "Flagship",
  "Strong",
  "Moderate",
  "Small",
] as const;

export type CollectionLevel = typeof COLLECTION_LEVELS[number];
