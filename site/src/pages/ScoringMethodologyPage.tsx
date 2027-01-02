import Rubrics from '../components/Rubrics'

export default function ScoringMethodologyPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-8 pb-20">
      {/* Header */}
      <div className="rounded-xl bg-gradient-to-br from-brand to-brand-deep p-8 text-white shadow-xl">
        <h1 className="text-4xl font-bold">Scoring Methodology</h1>
        <p className="mt-3 text-xl text-on-footer">
          Transparent, data-driven museum quality assessment — v3.1.T
        </p>
      </div>

      {/* Overview */}
      <div className="rounded-lg border border-line bg-panel p-6 shadow-sm">
        <h2 className="mb-4 text-2xl font-bold text-ink">Overview</h2>
        <p className="text-ink leading-relaxed">
          MuseumSpark uses a multi-dimensional scoring system to help art enthusiasts discover and prioritize museums.
          The methodology combines LLM-powered analysis of curated evidence with deterministic calculations to produce
          a <strong>Priority Score</strong> (lower = higher priority) and an <strong>Outcome Tier</strong> that reflects
          predicted visitor travel gravity — from Must-See anchors to Background institutions.
        </p>
      </div>

      {/* Two-Phase Scoring System */}
      <div className="rounded-lg border border-brand/30 bg-tint p-6 shadow-sm">
        <h2 className="mb-4 text-2xl font-bold text-brand">Two-Phase Scoring System</h2>
        <div className="space-y-4">
          <div className="rounded-lg bg-panel p-4 border border-brand/30">
            <h3 className="font-bold text-brand mb-2">Phase 1: LLM Judgment (Pipeline Phase 2)</h3>
            <p className="text-ink text-sm">
              An AI model analyzes curated evidence packets (Wikipedia articles, museum websites, Wikidata) to assign
              bounded scores for each collection axis and institutional signals. LLM is a judge, not a researcher —
              it only evaluates provided evidence and returns null when evidence is insufficient.
            </p>
          </div>
          <div className="rounded-lg bg-panel p-4 border border-brand/30">
            <h3 className="font-bold text-brand mb-2">People come first</h3>
            <p className="text-ink text-sm">
              The owner of this site scored many museums, and a few people with an account can score the museums they know. For
              each score, the owner’s counts first, then one by users, then one by AI. When users disagree, their score does not
              count until the owner chooses. Each museum’s page says who gave a score.
              For museums without a score, a small AI model on our own computer makes suggestions. The owner accepts or refuses each museum.
            </p>
          </div>
          <div className="rounded-lg bg-panel p-4 border border-brand/30">
            <h3 className="font-bold text-brand mb-2">Phase 2: Deterministic Calculation (Pipeline Phase 3)</h3>
            <p className="text-ink text-sm">
              Priority Score and Outcome Tier are computed using fixed formulas from MRD v3.1.T.
              Same inputs always produce the same outputs. Fully auditable and reproducible. No LLM involved.
            </p>
          </div>
        </div>
      </div>

      {/* The rules for each score */}
      <div className="rounded-lg border border-line bg-panel p-6 shadow-sm">
        <h2 className="mb-4 text-2xl font-bold text-ink">The Rubrics</h2>
        <p className="mb-6 text-muted">
          Each score has a rubric: what it measures and what each step means. The owner of this site, users and AI all follow the same ones.
          The examples in the first eight are museums that the owner scored.
        </p>
        <Rubrics />
      </div>

      {/* Priority Score Formula */}
      <div className="rounded-lg border border-success/30 bg-success-tint p-6 shadow-sm">
        <h2 className="mb-4 text-2xl font-bold text-success">Priority Score Formula (MRD v3.1.T)</h2>
        <p className="mb-4 text-ink">
          The <strong>Priority Score</strong> identifies museums with strong collections relative to their
          institutional profile. Lower scores = higher priority. Score has a <strong>floor of 1</strong>.
        </p>

        <div className="rounded-lg bg-panel p-6 border border-success/30 font-mono text-sm overflow-x-auto space-y-4">
          <div>
            <div className="text-muted text-xs mb-1">Step 1 — Collection-Based PAS</div>
            <div className="text-brand">Collection-Based PAS = MAX(Impressionist, Modern/Contemporary, HAT)</div>
          </div>
          <div>
            <div className="text-muted text-xs mb-1">Step 2 — Effective PAS (ECA may elevate)</div>
            <div className="text-brand">Effective PAS = MAX(Collection-Based PAS, ECA)</div>
          </div>
          <div>
            <div className="text-muted text-xs mb-1">Step 3 — Dual-Strength Bonus</div>
            <div className="text-ink">Dual-Strength Bonus = −2 if Impressionist ≥ 3 AND Modern/Contemporary ≥ 3</div>
            <div className="text-muted text-xs mt-1">HAT does not qualify. Threshold is ≥3 (not ≥4).</div>
          </div>
          <div className="pt-4 border-t border-line">
            <div className="text-muted mb-2">Priority Score =</div>
            <div className="ml-4 space-y-1 text-ink">
              <div className="font-bold">MAX(1,</div>
              <div className="ml-4">(6 − Effective PAS) × 2</div>
              <div className="ml-4">+ (6 − Historical Context Score)</div>
              <div className="ml-4">+ Reputation Penalty</div>
              <div className="ml-4">+ Collection Penalty</div>
              <div className="ml-4">+ Dual-Strength Bonus</div>
              <div className="font-bold">)</div>
            </div>
          </div>
        </div>

        <div className="mt-6 space-y-3">
          <h3 className="font-bold text-success">Penalty Reference</h3>
          <div className="grid sm:grid-cols-2 gap-4 text-sm">
            <div>
              <div className="font-semibold text-ink mb-1">Reputation Penalty</div>
              <div className="space-y-1 text-muted font-mono">
                <div>International / National = +0</div>
                <div>Regional               = +2</div>
                <div>Supra-Local            = +3</div>
                <div>Local                  = +4</div>
              </div>
            </div>
            <div>
              <div className="font-semibold text-ink mb-1">Collection Penalty</div>
              <div className="space-y-1 text-muted font-mono">
                <div>Flagship / Strong = +0</div>
                <div>Moderate          = +2</div>
                <div>Small             = +4</div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 rounded-lg bg-success-tint border border-success/30 p-4">
          <h3 className="font-bold text-success mb-2">Score Interpretation</h3>
          <ul className="space-y-1 text-sm text-ink">
            <li><strong>Score 1–5:</strong> Must-Visit destinations — exceptional quality</li>
            <li><strong>Score 6–9:</strong> High-priority with strong collections</li>
            <li><strong>Score 10–15:</strong> Worthwhile, plan if in the area</li>
            <li><strong>Score 16+:</strong> Community-oriented or lower institutional gravity</li>
            <li className="mt-2 pt-2 border-t border-success/30"><strong>★ Must-See:</strong> Collection-Based PAS = 5 or Historical Context = 5</li>
          </ul>
        </div>
      </div>

      {/* Outcome Tiers */}
      <div className="rounded-lg border border-line bg-soft p-6 shadow-sm">
        <h2 className="mb-4 text-2xl font-bold text-ink">Outcome Tiers (MRD v3.1.T — Behavioral Gravity Framework)</h2>
        <p className="mb-4 text-ink">
          Outcome Tiers reflect predicted visitor routing behavior and institutional merit. Tiers are assigned
          deterministically using the Priority Score and institutional signals.
        </p>

        <div className="space-y-3">
          {[
            {
              tier: "Must-See",
              icon: "★",
              color: "bg-success-tint border-success/30",
              headerColor: "text-success",
              rule: "Collection-Based PAS = 5 OR Historical Context = 5",
              desc: "Canon-defining collection or historical interpretation. A trip anchor. Worth a dedicated journey regardless of other plans.",
            },
            {
              tier: "High Priority",
              icon: "▲",
              color: "bg-tint border-brand/30",
              headerColor: "text-brand",
              rule: "Priority Score ≤ 9; OR Flagship Collection + PAS = 4; OR ECA ≥ 4; OR HC = 4 + National/International rep",
              desc: "Exceptional collection or curatorial authority. Worth a dedicated visit. Priority Score ≤ 9 alone is sufficient.",
            },
            {
              tier: "Regionally Important",
              icon: "◆",
              color: "bg-soft border-line",
              headerColor: "text-ink",
              rule: "Score 10–15 AND Regional reputation AND functions as a primary regional art or history reference",
              desc: "Primary regional art or history reference. Plan around it when visiting the region.",
            },
            {
              tier: "Detour",
              icon: "↗",
              color: "bg-warning-tint border-warning/30",
              headerColor: "text-warning",
              rule: "Specialization signal (Specialized Art Site, Specialized Cultural Site, or You Won't See This Again) AND (Effective PAS ≥ 3 OR HC ≥ 3)",
              desc: "A culturally motivated traveler would plausibly alter their route. Specialization alone is insufficient — institutional strength must also be present.",
            },
            {
              tier: "Consider",
              icon: "●",
              color: "bg-warning-tint border-warning/30",
              headerColor: "text-warning",
              rule: "Worth visiting when already in the area. No routing pull.",
              desc: "Proximity-dependent value. Subtypes: Generalized Collection Museum, Locally Historic, Quirky / Memorable, Kunsthalle.",
            },
            {
              tier: "Background",
              icon: "○",
              color: "bg-soft border-line",
              headerColor: "text-ink",
              rule: "Default classification. Limited travel gravity.",
              desc: "May provide local value but typically does not influence visitor routing decisions. Default for community-oriented institutions.",
            },
          ].map(({ tier, icon, color, headerColor, rule, desc }) => (
            <div key={tier} className={`rounded-lg border p-4 ${color}`}>
              <div className="flex items-start gap-3">
                <div className={`text-2xl font-bold flex-shrink-0 ${headerColor}`}>{icon}</div>
                <div>
                  <div className={`font-bold text-lg ${headerColor}`}>{tier}</div>
                  <div className="text-xs font-mono text-muted mt-1 mb-2">{rule}</div>
                  <div className="text-sm text-ink">{desc}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Design Principles */}
      <div className="rounded-lg border border-line bg-panel p-6 shadow-sm">
        <h2 className="mb-4 text-2xl font-bold text-ink">Design Principles</h2>
        <div className="grid md:grid-cols-2 gap-4">
          <div className="rounded-lg bg-page p-4 border border-line">
            <h3 className="font-bold text-ink mb-2">Evidence-Based</h3>
            <p className="text-sm text-ink">
              LLM judges only see curated evidence from reliable sources. Absence of evidence constrains scores
              downward. Null is preferred over a hallucinated score.
            </p>
          </div>
          <div className="rounded-lg bg-page p-4 border border-line">
            <h3 className="font-bold text-ink mb-2">Deterministic Calculation</h3>
            <p className="text-sm text-ink">
              Priority Score and Outcome Tier computed using fixed formulas. Same inputs always produce same outputs.
              Fully auditable and reproducible.
            </p>
          </div>
          <div className="rounded-lg bg-page p-4 border border-line">
            <h3 className="font-bold text-ink mb-2">Behavioral Gravity</h3>
            <p className="text-sm text-ink">
              Outcome Tiers reflect how a museum affects visitor routing decisions — not just institutional quality.
              Detour, Consider, and Background distinguish between route-altering, proximity-based, and low-gravity visits.
            </p>
          </div>
          <div className="rounded-lg bg-page p-4 border border-line">
            <h3 className="font-bold text-ink mb-2">Conservative by Default</h3>
            <p className="text-sm text-ink">
              Reputation defaults to Local. Collection Level defaults to Small. Borderline cases are classified
              downward, never upward. Strict evidentiary standards prevent inflation.
            </p>
          </div>
        </div>
      </div>

      {/* Known Limitations */}
      <div className="rounded-lg border border-warning/30 bg-warning-tint p-6 shadow-sm">
        <h2 className="mb-4 text-2xl font-bold text-warning">Known Limitations</h2>
        <ul className="space-y-2 text-sm text-ink">
          <li className="flex items-start gap-2">
            <span className="text-warning font-bold">•</span>
            <span><strong>Art Museum Focus:</strong> Currently only art museums are scored. Science, history, and specialty museums are included but not scored.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-warning font-bold">•</span>
            <span><strong>Scope:</strong> The dataset covers the Walker Art Reciprocal Program list, plus 39 museums with notable painting collections that are not on it. Not a comprehensive museum directory.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-warning font-bold">•</span>
            <span><strong>Evidence Dependent:</strong> Museums with limited Wikipedia coverage or unclear websites may have null scores or lower confidence ratings.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-warning font-bold">•</span>
            <span><strong>Snapshot in Time:</strong> Scores reflect permanent collections and are updated periodically but may not capture recent acquisitions.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-warning font-bold">•</span>
            <span><strong>Subjective Boundaries:</strong> The line between score levels (e.g., Strong vs. Flagship) involves judgment. We strive for consistency and document reasoning in score_notes.</span>
          </li>
        </ul>
      </div>

      {/* Version Info */}
      <div className="rounded-lg bg-soft p-4 text-center text-sm text-muted">
        <div><strong>Scoring Version:</strong> MRD v3.1.T (March 2026)</div>
        <div className="mt-1 text-xs text-muted">
          Key changes from v3.0: HAT (Historical Art Traditions) third scoring axis; Supra-Local reputation tier;
          Dual-Strength bonus threshold lowered to ≥3; new Priority Score formula with Effective PAS; Outcome Tier system;
          Kunsthalle Museum and Community Art Center institution types added.
        </div>
      </div>
    </div>
  )
}
