export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message)
  }
}

const apiOrigin = (import.meta.env.VITE_API_ORIGIN ?? '').replace(/\/+$/, '')
export const apiUrl = (path: string) => `${apiOrigin}/api/v1${path}`

export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(apiUrl(path), options)
  if (!response.ok) {
    const problem = await response.json().catch(() => null)
    const message = typeof problem?.message === 'string' ? problem.message : 'The service is unavailable. Try again shortly.'
    throw new ApiError(response.status, message)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}
