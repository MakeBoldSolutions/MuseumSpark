declare const __BUILD_INFO__: Info

type Info = { version: string; commit: string; builtAt: string; dataAt: string }

const format = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' })
const zone = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' })

/** A date and time in the visitor's own time zone. */
function When({ at }: { at: string }) {
  const date = new Date(at)
  const name = zone.formatToParts(date).find((part) => part.type === 'timeZoneName')?.value
  return <time dateTime={at}>{format.format(date)} {name}</time>
}

/** The site's version, and when it was built and its museum data last changed. See scripts/build-info.mjs. */
export default function BuildInfo({ info = __BUILD_INFO__ }: { info?: Info }) {
  return (
    <p className="mt-2 text-xs">
      Version {info.version}
      {info.commit && (
        <> (<a href={`https://github.com/MakeBoldSolutions/MuseumSpark/commit/${info.commit}`} className="hover:underline">{info.commit}</a>)</>
      )}
      {' · '}<span className="inline-block">Built <When at={info.builtAt} /></span>
      {' · '}<span className="inline-block">Museum data updated <When at={info.dataAt} /></span>
    </p>
  )
}
