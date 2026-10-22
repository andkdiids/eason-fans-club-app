export function findFittingFontSize(
  sizes: readonly number[],
  fits: (size: number) => boolean,
) {
  for (const size of sizes) {
    if (fits(size)) return size
  }
  return null
}
