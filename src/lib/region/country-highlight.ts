import countriesData from "./eu-countries.json";

export type LngLatRing = [number, number][];
export type PolygonCoords = LngLatRing[];

export type EuropeanCountryPolygon = {
  code: string;
  name: string;
  bbox: [number, number, number, number];
  polygons: PolygonCoords[];
};

const EU_COUNTRIES = countriesData as EuropeanCountryPolygon[];

/**
 * Signed area of a lon/lat ring (shoelace formula).
 * Positive => counter-clockwise, negative => clockwise.
 */
export function ringSignedArea(ring: readonly [number, number][]): number {
  let area = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    const [x1, y1] = ring[i]!;
    const [x2, y2] = ring[i + 1]!;
    area += x1 * y2 - x2 * y1;
  }
  return area / 2;
}

function ensureClosedRing(ring: readonly [number, number][]): [number, number][] {
  if (ring.length === 0) return [];
  const first = ring[0]!;
  const last = ring[ring.length - 1]!;
  if (first[0] === last[0] && first[1] === last[1]) {
    return ring.map(([x, y]) => [x, y]);
  }
  return [...ring.map(([x, y]): [number, number] => [x, y]), [first[0], first[1]]];
}

function withWinding(ring: readonly [number, number][], ccw: boolean): [number, number][] {
  const closed = ensureClosedRing(ring);
  const area = ringSignedArea(closed);
  if (ccw ? area < 0 : area > 0) {
    closed.reverse();
  }
  return closed;
}

function pointInRing(lon: number, lat: number, ring: readonly [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    const intersects =
      yi > lat !== yj > lat &&
      lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersects) {
      inside = !inside;
    }
  }
  return inside;
}

function pointInPolygon(lon: number, lat: number, poly: PolygonCoords): boolean {
  if (poly.length === 0 || !pointInRing(lon, lat, poly[0]!)) {
    return false;
  }
  for (let h = 1; h < poly.length; h += 1) {
    if (pointInRing(lon, lat, poly[h]!)) {
      return false;
    }
  }
  return true;
}

function minSquaredVertexDist(
  lon: number,
  lat: number,
  country: EuropeanCountryPolygon,
): number {
  let best = Number.POSITIVE_INFINITY;
  for (const poly of country.polygons) {
    const outer = poly[0];
    if (!outer) continue;
    for (const [x, y] of outer) {
      const dx = (x - lon) * Math.cos((lat * Math.PI) / 180);
      const dy = y - lat;
      const d2 = dx * dx + dy * dy;
      if (d2 < best) {
        best = d2;
      }
    }
  }
  return best;
}

/**
 * Finds the European country containing `(latitude, longitude)`.
 * Falls back to the closest coastline within ~0.35° so coastal cities
 * (e.g. Marseille, Nice, Venice, Rotterdam harbor) still highlight reliably.
 */
export function findEuropeanCountryAt(
  latitude: number,
  longitude: number,
): EuropeanCountryPolygon | null {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }

  for (const country of EU_COUNTRIES) {
    const [minLon, minLat, maxLon, maxLat] = country.bbox;
    if (longitude < minLon || longitude > maxLon || latitude < minLat || latitude > maxLat) {
      continue;
    }
    for (const poly of country.polygons) {
      if (pointInPolygon(longitude, latitude, poly)) {
        return country;
      }
    }
  }

  // Coastal fallback: check countries whose expanded bbox contains the point.
  const margin = 0.45;
  let nearest: EuropeanCountryPolygon | null = null;
  let bestDist2 = 0.35 * 0.35;
  for (const country of EU_COUNTRIES) {
    const [minLon, minLat, maxLon, maxLat] = country.bbox;
    if (
      longitude < minLon - margin ||
      longitude > maxLon + margin ||
      latitude < minLat - margin ||
      latitude > maxLat + margin
    ) {
      continue;
    }
    const d2 = minSquaredVertexDist(longitude, latitude, country);
    if (d2 < bestDist2) {
      bestDist2 = d2;
      nearest = country;
    }
  }
  return nearest;
}

/**
 * Inverse world mask polygon with the active country's outer landmasses cut out
 * as clockwise holes, dimming surrounding countries while keeping the chosen
 * country crisp and bright.
 */
export function buildCountryInverseMaskGeoJson(
  country: EuropeanCountryPolygon,
): GeoJSON.FeatureCollection<GeoJSON.Polygon> {
  const worldRing: [number, number][] = [
    [-180, -85],
    [180, -85],
    [180, 85],
    [-180, 85],
    [-180, -85],
  ];
  const holes = country.polygons
    .filter((poly) => poly.length > 0 && poly[0]!.length >= 4)
    .map((poly) => withWinding(poly[0]!, false));

  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: { code: country.code, name: country.name },
        geometry: {
          type: "Polygon",
          coordinates: [worldRing, ...holes],
        },
      },
    ],
  };
}

/** MultiPolygon feature for rendering the active country's frontier outline. */
export function buildCountryOutlineGeoJson(
  country: EuropeanCountryPolygon,
): GeoJSON.FeatureCollection<GeoJSON.MultiPolygon> {
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: { code: country.code, name: country.name },
        geometry: {
          type: "MultiPolygon",
          coordinates: country.polygons,
        },
      },
    ],
  };
}
