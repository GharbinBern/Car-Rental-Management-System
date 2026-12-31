import { useEffect, useId, useRef } from 'react'

/** A dialog in the page. The browser keeps the focus inside, and Escape or a press outside closes it. */
export default function Dialog({ title, onClose, children }) {
  const dialog = useRef(null)
  const id = useId()

  useEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [])

  return (
    <dialog ref={dialog} aria-labelledby={id}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onPointerDown={(event) => { if (event.target === dialog.current) onClose() }}
      className="m-auto max-h-[92vh] w-[min(720px,calc(100vw-24px))] max-w-none overflow-y-auto rounded-md bg-white p-0 text-ink">
      <div className="p-5 lg:p-8">
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 id={id} className="pt-1.5 text-navy">{title}</h2>
          <button type="button" className="btn flex-none" onClick={onClose}>Close</button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
