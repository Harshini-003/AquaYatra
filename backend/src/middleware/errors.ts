import type { ErrorRequestHandler } from 'express'
import { ZodError } from 'zod'

export class ApiError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string) {
    super(message)
  }
}

export const handleError: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (response.headersSent) {
    next(error)
    return
  }
  if (error instanceof ApiError) {
    response.status(error.status).json({ code: error.code, message: error.message })
    return
  }
  if (error instanceof ZodError) {
    response.status(400).json({
      code: 'INVALID_INPUT',
      message: 'Check the submitted fields.',
      issues: error.issues.map(issue => ({ field: issue.path.join('.'), code: issue.code })),
    })
    return
  }
  if (error instanceof Error && 'type' in error) {
    if (error.type === 'encoding.unsupported' || error.type === 'charset.unsupported') {
      response.status(415).json({ code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Use a supported request encoding and character set.' })
      return
    }
    if (error.type === 'entity.parse.failed') {
      response.status(400).json({ code: 'INVALID_JSON', message: 'Send a valid JSON body.' })
      return
    }
    if (error.type === 'entity.too.large') {
      response.status(413).json({ code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large.' })
      return
    }
  }
  console.error('Unhandled API error', error instanceof Error ? error.name : typeof error)
  response.status(500).json({ code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' })
}
