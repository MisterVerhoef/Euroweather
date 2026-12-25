/**
 * Quantize a geographic coordinate for API query strings to maximize CDN edge
 * cache hit rates across nearby users.
 *
 * At 2 decimal places (~1.1 km latitude, ~0.7 km longitude in NL), resolution
 * stays finer than KNMI HARMONIE-AROME (2 km), CAMS air quality (10 km), and
 * KNMI station spacing (~30 km) while collapsing noisy GPS drifts onto shared
 * CDN cache entries.
 */
export function quantizeCoordForCache(value: number, decimals = 2): string {
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  // Normalize -0 so cache keys never split between "-0.00" and "0.00".
  const normalized = Object.is(rounded, -0) ? 0 : rounded;
  return normalized.toFixed(decimals);
}
