/** The reciprocal programs of a museum, in a list. Shows nothing when it is in none. */
export default function ProgramBadges({ programs }: { programs?: string[] }) {
  if (!programs?.length) return null
  return (
    <p className="mt-1 flex flex-wrap gap-1 text-xs">
      <span className="sr-only">Reciprocal programs:</span>
      {programs.map((program) => <span key={program} className="rounded bg-tint px-1.5 py-0.5 font-medium text-brand">{program}</span>)}
    </p>
  )
}
