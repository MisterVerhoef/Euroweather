export type RegionScope = "nl" | "eu";

export const REGION_STORAGE_KEY = "knmi-weer:region";

/** Pan-European validation domain for Open-Meteo forecasts, ensemble and CAMS (incl. Malta, Crete, Canary Islands). */
export const EU_DOMAIN = {
  latMin: 26.5,
  latMax: 71.5,
  lonMin: -20.0,
  lonMax: 35.5,
} as const;

/** Outer pan limit when browsing in Europa mode — extra southern & western room for Malta, Crete and the Canary Islands above the playback bar. */
export const EU_MAP_MAX_BOUNDS = {
  minLon: -26.0,
  minLat: 12.0,
  maxLon: 40.0,
  maxLat: 72.5,
} as const;

/** Default initial framing when switching to Europa mode (Canary Islands, Malta & Crete to Scandinavia). */
export const EU_MAP_FIT_BOUNDS = {
  minLon: -18.5,
  minLat: 26.5,
  maxLon: 27.5,
  maxLat: 60.5,
} as const;

export const EU_MAP_MIN_ZOOM = 2.5;
export const EU_MAP_DEFAULT_CENTER = { lon: 6.5, lat: 46.5 } as const;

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
  { id: "eu-valletta", name: "Valletta", countryCode: "MT", latitude: 35.9, longitude: 14.51 },
  { id: "eu-heraklion", name: "Heraklion", countryCode: "GR", latitude: 35.34, longitude: 25.14 },
  { id: "eu-tenerife", name: "Tenerife", countryCode: "ES", latitude: 28.46, longitude: -16.25 },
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
