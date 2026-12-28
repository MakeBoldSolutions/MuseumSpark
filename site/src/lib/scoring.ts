import type { Museum, OutcomeTier, ReputationLevel, CollectionLevel } from "./types";

// ── Priority Score display helpers ───────────────────────────────────────────
// v3.1.T: Priority Score has a floor of 1. Lower = higher priority.

export function getPriorityScoreColor(score: number | null | undefined): string {
  if (score == null) return "text-muted";
  if (score <= 5) return "text-success font-bold";
  if (score <= 9) return "text-brand font-semibold";
  if (score <= 15) return "text-warning";
  return "text-muted";
}

export function getPriorityScoreBadgeColor(score: number | null | undefined): string {
  if (score == null) return "bg-soft text-muted";
  if (score <= 5) return "bg-success-tint text-success ring-success/20";
  if (score <= 9) return "bg-tint text-brand ring-brand/20";
  if (score <= 15) return "bg-warning-tint text-warning ring-warning/20";
  return "bg-soft text-muted";
}

export function getPriorityScoreLabel(score: number | null | undefined): string {
  if (score == null) return "Not Scored";
  if (score <= 5) return "Must-Visit";
  if (score <= 9) return "High Priority";
  if (score <= 15) return "Worth Visiting";
  return "If In Area";
}

// Legacy aliases (kept for backwards compat with existing components)
export const getScoreColor = getPriorityScoreColor;
export const getScoreBadgeColor = getPriorityScoreBadgeColor;
export const getScoreLabel = getPriorityScoreLabel;

// ── Outcome Tier display helpers ─────────────────────────────────────────────

export function getOutcomeTierColor(tier: OutcomeTier | string | null | undefined): string {
  switch (tier) {
    case "Must-See":         return "text-success font-bold";
    case "High Priority":    return "text-brand font-semibold";
    case "Regionally Important": return "text-ink font-semibold";
    case "Detour":           return "text-warning font-semibold";
    case "Consider":         return "text-warning";
    case "Background":       return "text-muted";
    default:                 return "text-muted";
  }
}

export function getOutcomeTierBadgeColor(tier: OutcomeTier | string | null | undefined): string {
  switch (tier) {
    case "Must-See":         return "bg-success-tint text-success ring-success/20";
    case "High Priority":    return "bg-tint text-brand ring-brand/20";
    case "Regionally Important": return "bg-soft text-ink ring-line/20";
    case "Detour":           return "bg-warning-tint text-warning ring-warning/20";
    case "Consider":         return "bg-warning-tint text-warning ring-warning/20";
    case "Background":       return "bg-soft text-muted ring-line";
    default:                 return "bg-soft text-muted";
  }
}

export function getOutcomeTierIcon(tier: OutcomeTier | string | null | undefined): string {
  switch (tier) {
    case "Must-See":         return "★";
    case "High Priority":    return "▲";
    case "Regionally Important": return "◆";
    case "Detour":           return "↗";
    case "Consider":         return "●";
    case "Background":       return "○";
    default:                 return "—";
  }
}

export function getOutcomeTierDescription(tier: OutcomeTier | string | null | undefined): string {
  switch (tier) {
    case "Must-See":
      return "Canon-defining collection or historical interpretation. A trip anchor.";
    case "High Priority":
      return "Exceptional collection or curatorial authority. Worth a dedicated visit.";
    case "Regionally Important":
      return "Primary regional art or history reference. Plan around it if in the region.";
    case "Detour":
      return "Specialized destination that plausibly alters your route.";
    case "Consider":
      return "Worth visiting when already in the area. Proximity-dependent.";
    case "Background":
      return "Limited travel gravity. Primarily serves local community.";
    default:
      return "Not yet classified.";
  }
}

// ── Reputation Level helpers ─────────────────────────────────────────────────

export function getReputationBadgeColor(level: ReputationLevel | string | null | undefined): string {
  switch (level) {
    case "International": return "bg-soft text-ink";
    case "National":      return "bg-tint text-brand";
    case "Regional":      return "bg-soft text-ink";
    case "Supra-Local":   return "bg-warning-tint text-warning";
    case "Local":         return "bg-soft text-muted";
    default:              return "bg-soft text-muted";
  }
}

// ── Collection Level helpers ──────────────────────────────────────────────────

export function getCollectionLevelBadgeColor(level: CollectionLevel | string | null | undefined): string {
  switch (level) {
    case "Flagship": return "bg-success-tint text-success";
    case "Strong":   return "bg-tint text-brand";
    case "Moderate": return "bg-warning-tint text-warning";
    case "Small":    return "bg-soft text-muted";
    default:         return "bg-soft text-muted";
  }
}

// ── Effective PAS / Collection-Based PAS helpers ──────────────────────────────

/** Compute Collection-Based PAS client-side when not pre-computed. */
export function computeCollectionBasedPas(museum: Museum): number | null {
  const values = [
    museum.collection_based_pas,
    museum.impressionist_strength,
    museum.modern_contemporary_strength,
    museum.hat_strength,
    museum.planner_collection_pas,
  ].filter((v): v is number => v != null);
  return values.length > 0 ? Math.max(...values) : null;
}

/** Compute Effective PAS client-side when not pre-computed. */
export function computeEffectivePas(museum: Museum): number | null {
  const cbp = museum.effective_pas ?? computeCollectionBasedPas(museum);
  const eca = museum.eca_score ?? museum.planner_exhibition_advantage ?? null;
  const values = [cbp, eca].filter((v): v is number => v != null);
  return values.length > 0 ? Math.max(...values) : null;
}

// ── Legacy TourPlanningScores helpers ─────────────────────────────────────────
// Kept for backwards compatibility with Phase 1.9 planner data

export type TourPlanningScores = {
  collection_quality?: number | null;
  collection_depth?: number | null;
  family_friendly_score?: number | null;
  educational_value_score?: number | null;
  contemporary_score?: number | null;
  modern_score?: number | null;
  impressionist_score?: number | null;
  expressionist_score?: number | null;
  classical_score?: number | null;
  american_art_score?: number | null;
  european_art_score?: number | null;
  asian_art_score?: number | null;
  african_art_score?: number | null;
  painting_score?: number | null;
  sculpture_score?: number | null;
  decorative_arts_score?: number | null;
  photography_score?: number | null;
};

export function getTopScores(
  scores: TourPlanningScores | null | undefined
): Array<{ label: string; score: number }> {
  if (!scores) return [];

  const allScores = [
    { label: "Contemporary", score: scores.contemporary_score },
    { label: "Modern", score: scores.modern_score },
    { label: "Impressionist", score: scores.impressionist_score },
    { label: "Expressionist", score: scores.expressionist_score },
    { label: "Classical", score: scores.classical_score },
    { label: "American Art", score: scores.american_art_score },
    { label: "European Art", score: scores.european_art_score },
    { label: "Asian Art", score: scores.asian_art_score },
    { label: "African Art", score: scores.african_art_score },
    { label: "Painting", score: scores.painting_score },
    { label: "Sculpture", score: scores.sculpture_score },
    { label: "Decorative Arts", score: scores.decorative_arts_score },
    { label: "Photography", score: scores.photography_score },
  ];

  return allScores
    .filter((s) => s.score && s.score >= 5)
    .sort((a, b) => (b.score || 0) - (a.score || 0))
    .slice(0, 5)
    .map((s) => ({ label: s.label, score: s.score || 0 }));
}

export function hasAnyScore(
  scores: TourPlanningScores | null | undefined
): boolean {
  if (!scores) return false;
  return !!(
    scores.collection_quality ||
    scores.collection_depth ||
    scores.family_friendly_score ||
    scores.educational_value_score
  );
}
