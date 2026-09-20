export type ApiErrorPayload = {
  code?: string
  message?: string
  requestId?: string
  errors?: Record<string, string>
}

export type ApiListResponse<T> = {
  items: T[]
  page: number
  hasMore: boolean
}
