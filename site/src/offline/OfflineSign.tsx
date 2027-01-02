import { savedCopy, useOnline } from './offline'

/** Says that the site cannot be reached, and what still works. */
export default function OfflineSign() {
  const online = useOnline()
  const saved = savedCopy()
  return (
    <div role="status" className="print:hidden">
      {(!online || saved) && (
        <p className="mb-6 rounded-md bg-warning-tint p-3 text-sm text-warning">
          <strong className="font-semibold">{online ? 'The site did not answer in time, so this is the copy saved in your browser.' : 'No signal.'}</strong>{' '}
          Your trips, notes and visits are here. Directions, websites of museums and most other pages need a signal.
          {online && <> <button type="button" onClick={() => window.location.reload()} className="font-medium underline">Try again</button></>}
        </p>
      )}
    </div>
  )
}
