import { api } from './api'
import { sessionToken } from './Account'

export function authenticatedApi<T>(path: string, method = 'GET', body?: object, signal?: AbortSignal) {
  return api<T>(path, {
    method, signal,
    headers: { Authorization: `Bearer ${sessionToken() ?? ''}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
}
