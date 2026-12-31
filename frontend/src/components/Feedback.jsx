import { explain } from '../services/api'

/** A message in the page: a problem, or the result of an action. */
export function Notice({ children, urgent = false, className = '' }) {
  if (!children) return null
  return (
    <p role={urgent ? 'alert' : 'status'} className={`rounded-md bg-pale px-4 py-3 font-medium text-ink ${className}`}>
      {children}
    </p>
  )
}

export function LoadError({ error, retry }) {
  return (
    <div className="wrap py-10" role="alert">
      <h1 className="text-navy">This page could not load</h1>
      <p className="mb-5 mt-3">{explain(error)}</p>
      <button type="button" className="btn btn-main" onClick={retry}>Try again</button>
    </div>
  )
}

const Block = ({ className }) => <div className={`block-shape ${className}`} />

export function RowsShape({ rows = 6 }) {
  return (
    <div aria-hidden="true" className="border-t-2 border-rule">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-5 border-b border-rule py-3.5">
          <Block className="h-8 w-[84px] flex-none" />
          <Block className="h-8 w-full max-w-md" />
        </div>
      ))}
    </div>
  )
}

/** The shape of a page while its data loads: a band, then rows. */
export function PageShape() {
  return (
    <div role="status">
      <span className="sr-only">The page is loading</span>
      <div aria-hidden="true" className="bg-pale">
        <div className="wrap py-9">
          <div className="h-11 w-full max-w-md rounded-md bg-white" />
          <div className="mt-4 h-6 w-full max-w-xs rounded-md bg-white" />
        </div>
      </div>
      <div className="wrap py-9"><RowsShape /></div>
    </div>
  )
}
