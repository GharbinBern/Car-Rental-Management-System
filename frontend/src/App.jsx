import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import Header from './components/Header'
import Footer from './components/Footer'
import { PageShape } from './components/Feedback'

// Each page is its own download, so the chart library only comes with Reports
const Today = lazy(() => import('./pages/Today'))
const Garage = lazy(() => import('./pages/Garage'))
const NewRental = lazy(() => import('./pages/NewRental'))
const Rentals = lazy(() => import('./pages/Rentals'))
const Customers = lazy(() => import('./pages/Customers'))
const Workshop = lazy(() => import('./pages/Workshop'))
const Reports = lazy(() => import('./pages/Reports'))
const Login = lazy(() => import('./pages/Login'))
const About = lazy(() => import('./pages/About'))

function Layout() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1">
        <Suspense fallback={<PageShape />}><Outlet /></Suspense>
      </main>
      <Footer />
    </div>
  )
}

function StaffOnly() {
  const { isAuthenticated } = useAuth()
  const { pathname, search } = useLocation()
  if (!isAuthenticated) return <Navigate to={`/login?from=${encodeURIComponent(pathname + search)}`} replace />
  return <Outlet />
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/login" element={<Login />} />
            <Route path="/about" element={<About />} />
            <Route element={<StaffOnly />}>
              <Route path="/" element={<Today />} />
              <Route path="/vehicles" element={<Garage />} />
              <Route path="/rentals" element={<Rentals />} />
              <Route path="/rentals/new" element={<NewRental />} />
              <Route path="/customers" element={<Customers />} />
              <Route path="/maintenance" element={<Workshop />} />
              <Route path="/reports" element={<Reports />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
