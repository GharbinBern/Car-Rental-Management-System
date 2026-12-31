import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'

export default function Footer() {
  const { user, isDemo, logout } = useAuth()
  return (
    <footer className="wrap text-[16px]">
      <div className="flex flex-wrap items-center justify-between gap-x-7 gap-y-1 border-t border-rule pb-6 pt-3">
        <span>
          {!user && 'A demo with made-up data.'}
          {user && (isDemo ? 'Demo with sample data. You can look around but not save changes.' : `Signed in as ${user.username}.`)}
        </span>
        <span className="flex flex-wrap items-center gap-x-7">
          {user && <button type="button" className="link min-h-[44px]" onClick={logout}>Sign out</button>}
          <Link to="/about" className="link py-3">About this project</Link>
        </span>
      </div>
    </footer>
  )
}
