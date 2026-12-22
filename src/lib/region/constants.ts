export type RegionScope = "nl" | "eu";

export const REGION_STORAGE_KEY = "knmi-weer:region";

/** Pan-European validation domain for Open-Meteo forecasts, ensemble and CAMS. */
export const EU_DOMAIN = {
  latMin: 34.0,
  latMax: 71.5,
  lonMin: -12.0,
  lonMax: 34.0,
} as const;

/** Outer pan limit when browsing in Europa mode. */
export const EU_MAP_MAX_BOUNDS = {
  minLon: -14.0,
  minLat: 33.5,
  maxLon: 35.0,
  maxLat: 70.5,
} as const;

/** Default initial framing when switching to Europa mode (UK to Poland, Alps to Stockholm). */
export const EU_MAP_FIT_BOUNDS = {
  minLon: -6.5,
  minLat: 42.5,
  maxLon: 20.5,
  maxLat: 59.5,
} as const;

export const EU_MAP_MIN_ZOOM = 3;
export const EU_MAP_DEFAULT_CENTER = { lon: 8.5, lat: 50.2 } as const;

export type EuCitySpec = {
  id: string;
  name: string;
  countryCode: string;
  latitude: number;
  longitude: number;
};

/** Major European cities displayed as clickable live temperature chips in Europa mode. */
export const EU_FEATURED_CITIES: readonly EuCitySpec[] = [
  { id: "eu-amsterdam", name: "Amsterdam", countryCode: "NL", latitude: 52.37, longitude: 4.9 },
  { id: "eu-brussels", name: "Brussel", countryCode: "BE", latitude: 50.85, longitude: 4.35 },
  { id: "eu-london", name: "Londen", countryCode: "GB", latitude: 51.51, longitude: -0.13 },
  { id: "eu-paris", name: "Parijs", countryCode: "FR", latitude: 48.86, longitude: 2.35 },
  { id: "eu-berlin", name: "Berlijn", countryCode: "DE", latitude: 52.52, longitude: 13.4 },
  { id: "eu-zurich", name: "Zürich", countryCode: "CH", latitude: 47.37, longitude: 8.54 },
  { id: "eu-vienna", name: "Wenen", countryCode: "AT", latitude: 48.21, longitude: 16.37 },
  { id: "eu-madrid", name: "Madrid", countryCode: "ES", latitude: 40.42, longitude: -3.7 },
  { id: "eu-rome", name: "Rome", countryCode: "IT", latitude: 41.9, longitude: 12.5 },
  { id: "eu-milan", name: "Milaan", countryCode: "IT", latitude: 45.46, longitude: 9.19 },
  { id: "eu-stockholm", name: "Stockholm", countryCode: "SE", latitude: 59.33, longitude: 18.07 },
  { id: "eu-copenhagen", name: "Kopenhagen", countryCode: "DK", latitude: 55.68, longitude: 12.57 },
  { id: "eu-oslo", name: "Oslo", countryCode: "NO", latitude: 59.91, longitude: 10.75 },
  { id: "eu-dublin", name: "Dublin", countryCode: "IE", latitude: 53.35, longitude: -6.26 },
  { id: "eu-prague", name: "Praag", countryCode: "CZ", latitude: 50.08, longitude: 14.44 },
  { id: "eu-warsaw", name: "Warschau", countryCode: "PL", latitude: 52.23, longitude: 21.01 },
] as const;

export function parseRegionParam(raw: string | null | undefined): RegionScope {
  return raw === "eu" ? "eu" : "nl";
}

export function isInEuDomain(lat: number, lon: number): boolean {
  return (
    lat >= EU_DOMAIN.latMin &&
    lat <= EU_DOMAIN.latMax &&
    lon >= EU_DOMAIN.lonMin &&
    lon <= EU_DOMAIN.lonMax
  );
}
