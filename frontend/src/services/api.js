import axios from 'axios'
import { getCurrentUser, logout } from './auth'

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api'

const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  timeout: 90000, // the free server can take more than a minute to wake up
})

api.interceptors.request.use((config) => {
  const user = getCurrentUser()
  if (user?.access_token) config.headers.Authorization = `Bearer ${user.access_token}`
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      logout()
      if (window.location.pathname !== '/login') {
        const from = encodeURIComponent(window.location.pathname + window.location.search)
        window.location.href = `/login?from=${from}`
      }
    }
    return Promise.reject(error)
  },
)

// Answers are kept for three minutes, so moving between pages is quick. Every change clears them.
const kept = new Map()
const KEEP_FOR = 3 * 60 * 1000

export const clearCache = () => kept.clear()

function read(url) {
  const hit = kept.get(url)
  if (hit && Date.now() - hit.time < KEEP_FOR) return Promise.resolve(hit.data)
  return api.get(url).then(({ data }) => {
    kept.set(url, { data, time: Date.now() })
    return data
  })
}

const write = (method, url, body) => api[method](url, body).then(({ data }) => data).finally(clearCache)

export const apiService = {
  getVehicles: () => read('/vehicles/'),
  getBranches: () => read('/vehicles/branches'),
  addVehicle: (data) => write('post', '/vehicles/', data),
  updateVehicle: (code, data) => write('put', `/vehicles/${encodeURIComponent(code)}`, data),
  // Never kept: this must be the latest answer
  getAvailability: (pickup, return_) =>
    api.get('/vehicles/availability', { params: { pickup, return: return_ } }).then(({ data }) => data),

  getCustomers: () => read('/customers/'),
  addCustomer: (data) => write('post', '/customers/', data),
  updateCustomer: (id, data) => write('put', `/customers/${id}`, data),

  getRentals: () => read('/rentals/'),
  getCalendar: (start, days) => read(`/rentals/calendar?start=${start}&days=${days}`),
  addRental: (data) => write('post', '/rentals/', data),
  pickUp: (id) => write('post', `/rentals/${id}/pickup`),
  cancelRental: (id) => write('post', `/rentals/${id}/cancel`),
  returnVehicle: (id, data) => write('post', `/rentals/${id}/return`, data),

  getMaintenance: () => read('/maintenance/'),
  addMaintenance: (data) => write('post', '/maintenance/', data),

  getSummary: () => read('/analytics/summary'),
  getRevenue: () => read('/analytics/revenue?period=month'),
  getFleetStatus: () => read('/analytics/fleet-status'),
}

/** Turn a failed request into a sentence that says what to do next. */
export function explain(error) {
  const status = error.response?.status
  const detail = error.response?.data?.detail
  if (status === 403) return 'This is the demo, so changes are not saved.'
  if (typeof detail === 'string' && status < 500) return detail
  if (Array.isArray(detail)) {
    const fields = detail.map((item) => String(item.loc?.at(-1)).replaceAll('_', ' '))
    return `Check ${[...new Set(fields)].join(', ')} and try again.`
  }
  if (!error.response) return 'The server did not answer. Check your connection and try again.'
  return 'Something went wrong on the server. Reload the page to see what was saved, then try again.'
}
