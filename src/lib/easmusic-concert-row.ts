export function getConcertRowTourName(
  concertTour: { name?: string | null } | null | undefined,
  parentTourName?: string | null,
): string | null {
  const parentName = parentTourName?.trim()
  if (parentName) return parentName

  const concertName = concertTour?.name?.trim()
  return concertName || null
}
