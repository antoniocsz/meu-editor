import { createApiClient } from '@saas/api-client'

export const api = createApiClient({ baseUrl: '' })

export function errorMessage(err: unknown) {
  if (err instanceof Error) return err.message
  return String(err)
}
