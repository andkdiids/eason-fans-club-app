/** Settle a collection request once; a failed request never masquerades as an empty list. */
export async function settleCollectionList<T>(request: () => Promise<{ items: T[] }>): Promise<
  | { status: 'loaded'; items: T[] }
  | { status: 'error' }
> {
  try {
    const response = await request()
    if (!Array.isArray(response.items)) return { status: 'error' }
    return { status: 'loaded', items: response.items }
  } catch {
    return { status: 'error' }
  }
}
