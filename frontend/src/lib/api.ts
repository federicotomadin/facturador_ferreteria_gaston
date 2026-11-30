import { getStoredToken, setStoredToken } from './auth-storage'

const API_URL = import.meta.env.VITE_API_URL

type ApiFetchInit = RequestInit & { skipAuth?: boolean }

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export async function apiFetch<T>(path: string, init: ApiFetchInit = {}): Promise<T> {
  const { skipAuth, ...requestInit } = init
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (!skipAuth) {
    const token = getStoredToken()
    if (token) headers.Authorization = `Bearer ${token}`
  }
  const response = await fetch(`${API_URL}${path}`, {
    ...requestInit,
    headers: { ...headers, ...(requestInit.headers as Record<string, string> | undefined) },
  })

  if (response.status === 401 && !skipAuth) {
    setStoredToken(null)
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null)
    throw new ApiError(response.status, body?.message ?? response.statusText)
  }
  return response.status === 204 ? (undefined as T) : response.json()
}
