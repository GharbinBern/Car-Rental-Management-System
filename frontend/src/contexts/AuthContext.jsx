import { createContext, useContext, useEffect, useState } from 'react'
import { getCurrentUser, login as authLogin, logout as authLogout } from '../services/auth'
import { API_URL, clearCache } from '../services/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(getCurrentUser)

  useEffect(() => {
    // Wake the server and its database as soon as the site opens
    fetch(`${API_URL}/health/db`).catch(() => {})
  }, [])

  const login = async (username, password) => {
    const found = await authLogin(username, password)
    clearCache()
    setUser(found)
  }

  const logout = () => {
    authLogout()
    clearCache()
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, login, logout, isAuthenticated: !!user, isDemo: user?.username === 'demo' }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
