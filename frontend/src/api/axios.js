import axios from 'axios'
import { emitToast } from '../toast/ToastContext.jsx'

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api'

export const api = axios.create({
  baseURL,
})

let last401ToastAt = 0

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token')
  if (token) {
    config.headers = config.headers ?? {}
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401) {
      const now = Date.now()
      if (now - last401ToastAt > 2500) {
        last401ToastAt = now
        emitToast({
          type: 'error',
          title: 'Session expired',
          message: 'Please log in again.',
        })
      }
      localStorage.removeItem('access_token')
      window.dispatchEvent(new Event('auth:logout'))
    }
    return Promise.reject(error)
  },
)
