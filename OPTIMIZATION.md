# Codebase-optimalisatie & opschoning

Overzicht van de uitgevoerde optimalisaties om de codebase van **KNMI Weer** compacter, sneller en beter onderhoudbaar te maken — zonder verlies van functionaliteit, API-contracten, toegankelijkheid of E2E-selectors.

## Samenvatting meetresultaten

| Metriek | Voor | Na | Verschil |
|---|---:|---:|---:|
| Productiecode (`src/**/*.ts(x)`, excl. tests) | 21.160 regels | 19.981 regels | **−1.179 regels (−5,6%)** |
| Stylesheet (`src/app/globals.css`) | 2.074 regels | 1.897 regels | **−177 regels (−8,5%)** |
| NL-dekkingsmasker (`src/lib/radar/nl-coverage.ts`) | 854 regels / 87,0 KB | 241 regels / 21,2 KB | **−613 regels (−75,6% bytes)** |
| deck.gl WebGL-overlays per kaart | 3 instanties | 1 gedeelde instantie | **−67% WebGL-contexten** |
| Directe npm-dependencies | redundant `@loaders.gl/gltf` | verwijderd (transitief aanwezig) | schoner manifest |
| Unit tests (`vitest`) | 81 bestanden / 571 tests | 82 bestanden / 576 tests | **100% groen** |

## Doorgevoerde optimalisaties

### 1. Gecomprimeerd hillshade-dekkingsmasker (`src/lib/radar/nl-coverage.ts`)
- Het 460×400 dekkingsraster van Nederland was opgeslagen als 87 KB ruwe hex/JSON-rijen.
- Omgezet naar **lossless PackBits run-length encoding (base64)** met synchrone lazy decode bij de eerste aanroep.
- Resultaat: **100% bit-identiek**, ruim **65 KB kleiner** in broncode en client-bundel.

### 2. Eén gedeelde deck.gl WebGL-overlay (`src/components/radar/deck-overlay.ts`)
- De drie losse overlays (`atmosphere-overlay.ts`, `clouds-overlay.ts`, `terrain-overlay.ts`) zijn samengevoegd tot één `MapLibreOverlay` per `MaplibreMap` (beheerd via `WeakMap`) met vaste laagvolgorde `[clouds, buildings, atmosphere]`.
- Vermindert GPU-geheugen en WebGL-contexten van 3 naar 1 per kaartinstantie.
- Behoudt alle bestaande DOM- en E2E-hooks (`.deck-map-overlay`, `.deck-clouds-overlay`, `.deck-atmosphere-overlay`, `data-testid="atmosphere-overlay"`).

### 3. Gedeelde Open-Meteo client, foutklassen & API-route-factories
- **`src/lib/http/upstream-error.ts`**: generieke `UpstreamError<Code>`-basisklasse voor `LocationUpstreamError`, `StationUpstreamError`, `WeatherUpstreamError` en `RadarUpstreamError`.
- **`src/lib/http/open-meteo-client.ts`**: centrale URL-builder (direct tegen de publieke Open-Meteo API zonder API-sleutel), JSON-fetch met timeout/statusmapping, multi-locatie normalisatie, unixtime-conversie en `createCachedOpenMeteoHandler`.
- Toegepast op `/api/atmosphere`, `/api/clouds`, `/api/model-grid`, `src/lib/weather/open-meteo.ts`, `src/lib/ensemble/open-meteo.ts` en `src/lib/air/cams.ts`.

### 4. Gedeelde KNMI WMS- en radar-routehelpers
- **`src/lib/radar/route-helpers.ts`**: uniforme afhandeling van afmetingen, foutmapping en caching voor `/api/radar/times`, `/api/radar/forecast/times`, `/api/radar/frame` en `/api/radar/forecast/frame`.
- **`src/lib/radar/wms.ts`**: drie identieke auth-fallback-lussen en fetch-blokken samengebracht in `withWmsAuthFallback`, `fetchWmsResponse` en `getFreshCached`.

### 5. Uniforme client-laaghooks & persistentie
- **`src/lib/use-cached-layer.ts`**: één generieke visibility-aware fetch-hook met in-flight deduplicatie voor modelraster, atmosfeer en bewolking (vervangt ~170 regels gedupliceerde state/fetch-logica in `RainRadarSection.tsx`).
- **`src/lib/use-persistent-flag.ts`**: uitgebreid met `usePersistentString` voor persistente keuzes (atmosfeer-hoogtevlak en bewolkingsband).

### 6. Gedeelde `MapLayerToggle` & opgeruimde `RainRadarMap`
- **`src/components/radar/MapLayerToggle.tsx`**: gedeelde pill-toggle met consistente toegankelijkheid (`aria-pressed`, `aria-describedby`, mobile touch targets) als basis voor `ModelLayerToggle`, `AtmosphereToggle` en `CloudsToggle`.
- **`src/components/radar/RainRadarMap.tsx`**:
  - Losse `arrowTooltip`- en `cloudTooltip`-states, effecten en portals samengevoegd tot één `hoverTooltip`-pipeline.
  - Muisbewegingen (`mousemove`) ge-throttled via `requestAnimationFrame` met vroege exit wanneer geen atmosfeer- of bewolkingspunten geladen zijn.
  - Zes redundante prop-mirroring `useEffect`-hooks verwijderd.

### 7. CSS-deduplicatie & opruimen van dode code
- **`src/app/globals.css`**:
  - Gedupliceerde pill- en select-stijlen van Model, Atmosfeer en Bewolking samengebracht op `.map-layer-toggle`, `.map-layer-toggle__check` en gedeelde select-regels.
  - Gedupliceerde dark-mode MapLibre-controlregels (`@media (prefers-color-scheme: dark)` vs. `:root[data-theme="dark"]`) en `.cloud-cover-scale` vereenvoudigd via CSS custom properties en een `currentColor`-masker voor zoom-iconen.
  - Drie ongebruikte CSS-klassen verwijderd (`.rain-radar-status-overlay`, `.map-first-mobile-only`, `.forecast-panel-wind`).
- **`Intl.DateTimeFormat` gehoist** naar module-scope in `src/lib/air/cams.ts`, `src/lib/weather/hourly.ts` en `src/lib/weather/format.ts` om herhaalde formatter-constructie in render-loops te voorkomen.
- **Ongebruikte exports verwijderd**: `isPressureLevel`, `ENSEMBLE_SOURCE_SUFFIX_NL`, `MODEL_GRID_VARIABLE`, `HOURLY_FORECAST_HOURS`, `formatWindKmhNl`, `FORECAST_SOURCE_LINE_NL`.
- **Dependencies opgeschoond**: overbodige directe dependency `@loaders.gl/gltf` verwijderd uit `package.json` (peer dependencies van `@deck.gl/*` en `@loaders.gl/*` zijn bewust behouden).
