import { Link } from 'react-router-dom'
import RoadmapNav from '../components/RoadmapNav'

export default function RoadmapPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-12 pb-20">
      <RoadmapNav />
      
      {/* Header */}
      <div className="rounded-xl bg-gradient-to-br from-brand to-brand-deep p-8 text-white shadow-xl">
        <h1 className="text-4xl font-bold">Project Roadmap</h1>
        <p className="mt-3 text-xl text-on-footer">
          What MuseumSpark can do today, and what comes next
        </p>
      </div>

      {/* Phase 1 */}
      <Section status="current" title="Phase 1: Open Data Public Records">
        <p className="mb-4 text-ink">
          <strong>Focus:</strong> Establishing a comprehensive baseline using public data sources.
        </p>
        <ul className="list-inside list-disc space-y-2 text-sm text-muted">
          <li><strong>Foundation:</strong> Walker Art Reciprocal Program seed list, plus major art museums outside it.</li>
          <li><strong>Automated Enrichment:</strong> Using scripts to gather data from Wikidata, Wikipedia, and IMLS.</li>
          <li><strong>Structural Classification:</strong> Identifying "City Tiers" (Major Hub vs. Small Town) and inferring initial tiers for Reputation and Collections.</li>
          <li><strong>Art Facts:</strong> Which museum owns paintings by which artist, from Wikidata, checked again every week. <Link to="/search" className="text-brand hover:underline">Find art near you</Link> uses them.</li>
          <li><strong>Web Interface:</strong> Browse all museums, or search by artist and distance.</li>
          <li className="font-semibold text-brand">Status: In progress. Most museum records are still missing some details.</li>
        </ul>
      </Section>

      {/* Phase 2 */}
      <Section status="current" title="Phase 2: AI & LLM Enrichment (MRD v3)">
        <p className="mb-4 text-ink">
          <strong>Focus:</strong> Deepening the dataset with qualitative insights using advanced AI models.
        </p>
        <ul className="list-inside list-disc space-y-2 text-sm text-muted">
          <li><strong>Comprehensive Scoring:</strong> Language models score art museums, and a fixed formula turns the scores into a priority. About 250 museums have one so far.</li>
          <li><strong>MRD v3 Rubrics:</strong> 0-5 scales for Impressionist, Modern/Contemporary, Historical Context, ECA, and Collection-Based Strength.</li>
          <li><strong>Must-See Candidates:</strong> Automatic flagging of museums with field-defining historical importance (Historical Context = 5).</li>
          <li><strong>Evidence:</strong> The models are given Wikipedia articles and museum websites. They can still make mistakes, and people have not checked every score or description.</li>
          <li className="font-semibold text-brand">Status: First pass done in January 2026. More than 140 art museums still need a score.</li>
        </ul>
      </Section>

      {/* Phase 3 */}
      <Section status="planned" title="Phase 3: Validation & Stakeholder Review">
         <p className="mb-4 text-ink">
          <strong>Focus:</strong> Ensuring data integrity and alignment with the project vision.
        </p>
        <ul className="list-inside list-disc space-y-2 text-sm text-muted">
          <li><strong>Full Dataset Audit:</strong> Algorithmic and manual checks for consistency and completeness.</li>
          <li><strong>Stakeholder Feedback:</strong> Reviewing the "Priority Scores" and categorization with art experts and primary users.</li>
        </ul>
      </Section>

      {/* Phase 4 */}
      <Section status="current" title="Phase 4: Accounts and Trip Planning">
         <p className="mb-4 text-ink">
          <strong>Focus:</strong> Saving museums and planning visits.
        </p>
        <ul className="list-inside list-disc space-y-2 text-sm text-muted">
          <li><strong>Backend API:</strong> The shared Make Bold Spark API stores accounts and what members save. Browsing works without it.</li>
          <li><strong>Accounts and Favorites:</strong> Open. Ask for an account, and an administrator approves it.</li>
          <li><strong>Visited Museums and Trips:</strong> Planned next: mark museums as visited and collect them in trips.</li>
          <li><strong>Trip Planning:</strong> Later: museums along a route and day plans.</li>
          <li><strong>Search by Meaning:</strong> Later: questions such as "a quiet house with gardens".</li>
          <li><strong>Visitor Contributions:</strong> An idea for later: visit notes and corrections from members.</li>
        </ul>
      </Section>

       {/* Vision */}
       <div className="rounded-xl bg-soft p-8">
        <h2 className="mb-4 text-xl font-bold text-ink">Long-Term Vision</h2>
        <p className="text-ink">
          MuseumSpark aims to be the definitive tool for art lovers planning travel across North America. 
          By combining rigorous data curation with modern AI planning tools and community contributions, 
          we enable travelers to prioritize visits that match their specific cultural interests
          and logistical constraints.
        </p>
      </div>

      {/* Documentation Links */}
      <div className="rounded-xl border-2 border-brand/30 bg-tint p-8">
        <h2 className="mb-4 text-xl font-bold text-brand">📚 Technical Documentation</h2>
        <p className="mb-6 text-ink">
          Explore the details of how MuseumSpark collects, processes, and scores museum data.
        </p>
        <div className="grid md:grid-cols-3 gap-4">
          <Link 
            to="/roadmap/pipeline"
            className="group rounded-lg border border-brand/30 bg-panel p-6 shadow-sm transition-all hover:shadow-md hover:border-brand"
          >
            <div className="flex items-center gap-3 mb-2">
              <span className="text-3xl">🔄</span>
              <h3 className="text-lg font-bold text-ink group-hover:text-brand">Data Pipeline</h3>
            </div>
            <p className="text-sm text-muted">
              Complete walkthrough of our 10-phase enrichment process from raw roster to validated, scored data.
            </p>
            <div className="mt-4 text-sm font-medium text-brand group-hover:text-brand">
              View Pipeline →
            </div>
          </Link>

          <Link 
            to="/roadmap/scoring"
            className="group rounded-lg border border-brand/30 bg-panel p-6 shadow-sm transition-all hover:shadow-md hover:border-brand"
          >
            <div className="flex items-center gap-3 mb-2">
              <span className="text-3xl">⭐</span>
              <h3 className="text-lg font-bold text-ink group-hover:text-brand">Scoring Methodology</h3>
            </div>
            <p className="text-sm text-muted">
              Detailed explanation of our scoring rubrics, formulas, and how Priority and Quality scores are calculated.
            </p>
            <div className="mt-4 text-sm font-medium text-brand group-hover:text-brand">
              View Methodology →
            </div>
          </Link>

          <Link 
            to="/roadmap/data-model"
            className="group rounded-lg border border-brand/30 bg-panel p-6 shadow-sm transition-all hover:shadow-md hover:border-brand"
          >
            <div className="flex items-center gap-3 mb-2">
              <span className="text-3xl">🗂️</span>
              <h3 className="text-lg font-bold text-ink group-hover:text-brand">Data Model</h3>
            </div>
            <p className="text-sm text-muted">
              Complete field reference with data sources, pipeline phases, and examples for every museum record field.
            </p>
            <div className="mt-4 text-sm font-medium text-brand group-hover:text-brand">
              View Data Model →
            </div>
          </Link>
        </div>
      </div>
     
      <div className="flex justify-center pt-8">
        <Link className="text-sm font-medium text-brand hover:underline" to="/">
           &larr; Back to Home
        </Link>
      </div>

    </div>
  )
}

function Section({ title, children, status }: { title: string; children: React.ReactNode; status: 'completed' | 'current' | 'planned' }) {
  const borderColors = {
    completed: 'border-success',
    current: 'border-brand',
    planned: 'border-line',
  }
  
  const bgColors = {
    completed: 'bg-success-tint',
    current: 'bg-tint',
    planned: 'bg-panel',
  }

  return (
    <div className={`relative border-l-4 ${borderColors[status]} ${bgColors[status]} rounded-r-lg p-6 shadow-sm`}>
      <div className="mb-4 flex items-center gap-3">
        <h2 className="text-xl font-bold text-ink">{title}</h2>
        {status === 'current' && <span className="rounded-full bg-tint px-2 py-0.5 text-xs font-semibold text-brand">In Progress</span>}
        {status === 'completed' && <span className="rounded-full bg-success-tint px-2 py-0.5 text-xs font-semibold text-success">Done</span>}
        {status === 'planned' && <span className="rounded-full bg-soft px-2 py-0.5 text-xs font-semibold text-muted">Planned</span>}
      </div>
      <div>{children}</div>
    </div>
  )
}
