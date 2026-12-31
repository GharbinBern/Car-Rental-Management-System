import axios from 'axios'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api'

/** Sign in and remember the user. A failure is thrown as a sentence that can be shown. */
export async function login(username, password) {
  const name = username.trim()
  try {
    const body = new URLSearchParams({ username: name, password })
    // The free server can take more than a minute to wake up
    const { data } = await axios.post(`${API_URL}/auth/login`, body, { timeout: 90000 })
    const user = { ...data, username: name }
    localStorage.setItem('user', JSON.stringify(user))
    return user
  } catch (error) {
    const status = error.response?.status
    if (status === 401) throw new Error('The username or the password is not right.')
    if (status === 503) throw new Error('The database is not available. Try again in a minute.')
    if (status) throw new Error('The server could not sign you in. Try again in a minute.')
    throw new Error('The server did not answer. It may still be waking up, so try again in a minute.')
  }
}

export const logout = () => localStorage.removeItem('user')

export function getCurrentUser() {
  try {
    return JSON.parse(localStorage.getItem('user'))
  } catch {
    return null
  }
}
