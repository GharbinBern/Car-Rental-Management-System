import { useEffect, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import CarDrawing from '../components/CarDrawing'
import { Notice } from '../components/Feedback'
import { useAuth } from '../contexts/AuthContext'
import { useTitle } from '../utils/hooks'

export default function Login() {
  useTitle('Sign in')
  const { login, isAuthenticated } = useAuth()
  const [params] = useSearchParams()
  const [busy, setBusy] = useState(false)
  const [slow, setSlow] = useState(false)
  const [problem, setProblem] = useState('')

  useEffect(() => {
    if (!busy) return setSlow(false)
    const timer = setTimeout(() => setSlow(true), 2000)
    return () => clearTimeout(timer)
  }, [busy])

  if (isAuthenticated) {
    const from = params.get('from') || '/'
    return <Navigate to={/^\/(?!\/)/.test(from) ? from : '/'} replace />
  }

  const signIn = async (username, password) => {
    setBusy(true)
    setProblem('')
    try {
      await login(username, password)
    } catch (error) {
      setProblem(error.message)
      setBusy(false)
    }
  }

  const submit = (event) => {
    event.preventDefault()
    const form = new FormData(event.target)
    signIn(form.get('username'), form.get('password'))
  }

  return (
    <>
      <section className="on-navy bg-navy text-white">
        <div className="wrap grid items-end gap-x-16 gap-y-8 pb-10 pt-8 lg:grid-cols-2 lg:pb-14 lg:pt-14">
          <div>
            <h1>Which cars are out, and which are free</h1>
            <p className="mt-3 max-w-[34em] text-[19px]">
              Prestige Drive is the desk of a car rental company that does not exist. Look around with made-up data. Nothing you do is saved.
            </p>
            <button type="button" disabled={busy} onClick={() => signIn('demo', 'demo123')}
              className="btn mt-6 w-full text-[21px] sm:w-auto sm:px-12" style={{ minHeight: 60 }}>
              Try the demo
            </button>
            <div role="status" className="mt-4 min-h-[24px]">
              {busy && (slow ? 'Waking the server. This can take a minute.' : 'Signing in.')}
            </div>
            <Notice urgent>{problem}</Notice>
          </div>
          <div aria-hidden="true" className="hidden grid-cols-2 gap-x-6 gap-y-8 lg:grid">
            {['suv', 'convertible', 'saloon', 'super'].map((style) => (
              <div key={style} className="border-b-2 border-white px-2"><CarDrawing style={style} status="Rented" line="#fff" /></div>
            ))}
          </div>
        </div>
      </section>
      <section className="wrap pb-14 pt-9">
        <h2>Staff sign in</h2>
        <form onSubmit={submit} className="mt-5 grid max-w-sm gap-4">
          <label className="field"><span>Username</span><input name="username" required autoComplete="username" autoCapitalize="none" /></label>
          <label className="field"><span>Password</span><input name="password" type="password" required autoComplete="current-password" /></label>
          <button className="btn justify-self-start px-8" disabled={busy}>Sign in</button>
        </form>
      </section>
    </>
  )
}
