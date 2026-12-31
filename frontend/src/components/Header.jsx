import { useEffect, useRef, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'

const PAGES = [
  ['/', 'Today'],
  ['/vehicles', 'Garage'],
  ['/rentals', 'Rentals'],
  ['/customers', 'Customers'],
  ['/maintenance', 'Workshop'],
  ['/reports', 'Reports'],
]

const linkClass = ({ isActive }) =>
  `block py-3 no-underline hover:text-navy ${isActive ? 'font-semibold text-navy' : 'text-ink'}`

export default function Header() {
  const { isAuthenticated, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const header = useRef(null)
  const button = useRef(null)

  useEffect(() => {
    if (!open) return
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      button.current?.focus()
    }
    const onPress = (event) => { if (!header.current.contains(event.target)) setOpen(false) }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPress)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPress)
    }
  }, [open])

  const close = () => setOpen(false)
  const links = PAGES.map(([to, label]) => (
    <NavLink key={to} to={to} end className={linkClass} onClick={close}>{label}</NavLink>
  ))

  return (
    <header ref={header} className="relative bg-white">
      <div className="wrap flex items-center justify-between gap-8 py-3 lg:py-3.5">
        <Link to="/" onClick={close} className="text-[23px] font-semibold text-navy no-underline lg:text-[25px]">
          Prestige Drive
        </Link>
        {isAuthenticated ? (
          <>
            <nav aria-label="Main" className="hidden items-center gap-[30px] text-[18px] lg:flex">
              {links}
              <Link to="/rentals/new" className="btn btn-main text-[18px]">New rental</Link>
            </nav>
            <button ref={button} type="button" className="btn lg:hidden" aria-expanded={open} aria-controls="menu"
              onClick={() => setOpen(!open)}>
              Menu
            </button>
          </>
        ) : (
          <Link to="/login" className="link py-3">Sign in</Link>
        )}
      </div>
      {isAuthenticated && open && (
        <nav id="menu" aria-label="Main"
          className="absolute inset-x-0 top-full z-20 border-y-2 border-navy bg-white px-5 pb-5 pt-2 text-[20px] lg:hidden">
          {links}
          <Link to="/rentals/new" onClick={close} className="btn btn-main mt-2 w-full">New rental</Link>
          <button type="button" className="link mt-3 min-h-[44px]" onClick={() => { close(); logout() }}>Sign out</button>
        </nav>
      )}
    </header>
  )
}
