import { useEffect, useState } from 'react'

export function useTitle(title) {
  useEffect(() => { document.title = `${title}, Prestige Drive` }, [title])
}

/** Load data for a page. Old data stays on the page while it loads again, and late answers are ignored. */
export function useData(load, deps = []) {
  const [state, setState] = useState({ data: null, error: null })
  const [round, setRound] = useState(0)
  useEffect(() => {
    let current = true
    load().then(
      (data) => current && setState({ data, error: null }),
      (error) => current && setState((old) => ({ data: old.data, error })),
    )
    return () => { current = false }
  }, [...deps, round])
  return { ...state, reload: () => setRound((n) => n + 1) }
}

export function useWide() {
  const query = '(min-width: 1024px)'
  const [wide, setWide] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const media = window.matchMedia(query)
    const update = () => setWide(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  return wide
}
