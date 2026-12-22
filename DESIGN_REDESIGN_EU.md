# UI Redesign & Europese Variant (EuroWeer)

Dit document werkt twee uitbreidingen uit voor **KNMI Weer**:
1. Een rustig, eigentijds **UI-redesign** (desktop en mobiel) met het 1-uurs radarterugblikvenster (`-1u · nu · +2u`).
2. Een volledige **Europese variant ("EuroWeer")** die naadloos schakelt tussen hoog-detail Nederland (KNMI/PDOK) en pan-Europees weer (ECMWF, ICON-EU, OPERA-radar en MeteoAlarm), zonder betaalde API-sleutel lock-in.

> Alle vier gegenereerde UI-mockups zijn direct interactief te bekijken op **`/redesign`** in de draaiende app en opgeslagen onder `src/assets/images/`.

---

## 1. UI Redesign — Ontwerpprincipes & Verbeteringen

### Uitgangspunten
- **Kaart als primair instrument**: 100% viewport-vullende cartografie met rustige, hoog-contrast overlay-docks in plaats van gestapelde kaarten binnen kaarten.
- **Korter, doelgerichter radarvenster (`-1u · nu · +2u`)**: 12 waarnemingsbeelden (laatste uur, per 5 min) vóór de `nu`-markering en 24 nowcast-stappen (+2 uur) erna. Minder ballast in geheugen en snellere eerste afspeelcyclus.
- **Één geïntegreerde top-links command-bar**: Locatiezoekveld en enkelregelige laagsegmentatie (`Radar · Model · Atmosfeer · Bewolking · 3D`) in een compacte zwevende balk, met consistente 1px haarlijnen.
- **Redactioneel zijpaneel (360 px desktop / sleepbare sheet mobiel)**:
  - Tabulaire cijfers (`tabular-nums`) voor temperaturen, neerslag, wind in Beaufort en luchtkwaliteit.
  - Enkelvoudige dieptelaag: scheiding door witruimte en haarlijnen in plaats van geneste kaderboxen of pill-stapels.
  - Waarschuwingen (KNMI / MeteoAlarm) als rustige, direct scanbare melding bovenin het paneel én als luchtig gearceerde polygoon op de kaart.
  - Ensemble-spreiding als subtiele band per dag (10e–90e percentiel) naast de hoofdverwachting.
- **Dag- en nachtmodus met optische balans**:
  - *Licht*: koel albast (`#F4F6F8`), wit paneel (`#FFFFFF`), leigrijs (`#1A2332`), maritiem blauw accent (`#0066A1`).
  - *Donker*: diep nachtblauw kaartcanvas (`#0B1220`), leigrijs paneel (`#0F172A`), zacht contrast zonder neon-gloed.

### Mockup-overzicht
| Variant | Bestand | Focus |
|---|---|---|
| **NL Desktop (Licht)** | `src/assets/images/knmi_redesign_desktop_1797941658080.jpg` | Volledige NL-kaart, compacte laagbalk, `-1u · nu · +2u` dock, 360px zijpaneel met code geel & ensemble-spreiding |
| **NL Mobiel (Licht)** | `src/assets/images/knmi_redesign_mobile_1797941659520.jpg` | Eénhandsbediening: compacte zoekbalk, enkelregelige radartijdbalk direct boven de sleepbare weersheet |
| **Europa Desktop (Licht)** | `src/assets/images/euroweer_desktop_light_1797941664402.jpg` | `NL \| Europa`-schakelaar, pan-Europese OPERA-radar, modelvergelijking (ECMWF IFS vs. ICON-EU) & MeteoAlarm |
| **Europa Desktop (Donker)** | `src/assets/images/euroweer_desktop_dark_1797941662245.jpg` | Nachtmodus met isobaren, lichtgevende neerslagbanden, MeteoAlarm-arcering en CAMS-luchtkwaliteit |

---

## 2. Europese Variant ("EuroWeer") — Volledige Uitwerking

### 2.1 Regio-gedrag (`NL | Europa`)
De gebruiker kiest expliciet via een compacte segmentknop (`NL | Europa`) of laat de app automatisch schakelen op basis van de gekozen locatie en het zoomniveau:
- **Modus `NL`** *(zoom ≥ 6, locatie binnen NL)*: behoudt de bestaande, ultra-gedetailleerde Nederlandse bronnen (KNMI HARMONIE-AROME 2 km, KNMI WMS-radar, KNMI EDR-stations, PDOK BRT/3D/AHN en KNMI-waarschuwingen).
- **Modus `Europa`** *(zoom 3–10, elke Europese stad of regio)*: schakelt naadloos over naar pan-Europese open databronnen met behoud van exact dezelfde UI, eenheden (Beaufort of km/u/m/s), legenda en tijdlijnstructuur.

### 2.2 Databronnen-architectuur (Open & zonder betaalde API-sleutel)

| Domein | Nederland (huidig) | Europa (EuroWeer) | Sleutel nodig? |
|---|---|---|---|
| **Weer & 15-daagse verwachting** | Open-Meteo `knmi_seamless` (HARMONIE 2 km → ECMWF) | Open-Meteo regionale router: `icon_seamless` (DE/Centraal-EU, 2–7 km), `meteofrance_seamless` (FR/Alpen, 1,3–10 km), `metno_seamless` (Scandinavië, 2,5 km), `knmi_seamless` (NL) met `ecmwf_ifs025` (9 km) als doorlopende basis | Nee (publieke Open-Meteo API) |
| **Ensemble-spreiding** | Open-Meteo `ecmwf_ifs025` ensemble | Identiek (`ecmwf_ifs025` + optioneel `icon_eu_eps` voor Europa) — werkt nu al pan-Europees | Nee |
| **Regenradar (waarneming + nowcast)** | KNMI WMS (`nl_rdr_data_rtcor_5m_1.0` & `radar_forecast_2.0a`), `-1u` tot `+2u` | **EUMETNET OPERA** Europees radarcomposiet (15-min/5-min via DWD GeoServer WMS / RainViewer / MeteoGate) met automatische overlay van KNMI-radar boven Nederland | Nee (publieke WMS / open tiles) |
| **Modelkaartlaag (temp/wind/druk)** | HARMONIE-AROME NL raster | Open-Meteo `ecmwf_ifs025` / `icon_eu` grover Europees raster + optionele isobaren (`pressure_msl`) | Nee |
| **Atmosfeer op hoogte** | HARMONIE NL 50–300 m + Europe `925–300 hPa` | Bestaande drukvlakken `925–300 hPa` uitbreiden naar Europees bounding box (`35°N–71°N, -12°W–32°E`) | Nee |
| **Luchtkwaliteit & Pollen** | Open-Meteo **CAMS Europe** (`air-quality-api.open-meteo.com`) | **Nu al 100% Europees dekkend** (PM2.5, PM10, NO₂, O₃ en pollen voor heel Europa) | Nee |
| **Weerwaarschuwingen** | KNMI Open Data (`KNMI-public-weather-warnings`) | **EUMETNET MeteoAlarm** CAP-feeds (Atom/GeoJSON) voor 38 Europese landen — identieke schaal (geel / oranje / rood) en hergebruik van `warnings-overlay.ts` | Nee (publieke CAP-feeds) |
| **Kaartondergrond & 3D** | PDOK BRT + OSM fallback + PDOK AHN 3D | **OpenFreeMap / Protomaps** Europese vector-tegels (eigen lichte & donkere cartografiestijl in MapLibre) + Mapzen/AWS Terrarium hillshade voor de Alpen/Pyreneeën; PDOK BRT/3D blijft actief bij inzoomen op NL | Nee |
| **Locatiezoek (Geocoding)** | PDOK Locatieserver (alleen NL) | **Open-Meteo Geocoding API** (`geocoding-api.open-meteo.com`) of **Photon (OSM)** met Europese landcode, meertalige plaatsnamen en directe NL-prioriteit | Nee |
| **Actuele metingen (stations)** | KNMI EDR (10-min NL stations) | Hybride: KNMI EDR (NL), DWD Open Data / Bright Sky (DE), Met.no Frost/Locationforecast (NO/SE) en Open-Meteo `current` als uniforme fallback voor overige landen | Alleen KNMI EDR optioneel voor NL |

### 2.3 Technische Architectuur & Hergebruik van Bestaande Codebase

De recente opschoning van de codebase maakt een Europese uitbreiding opvallend schoon:

1. **Regio-abstractie (`src/lib/region/types.ts`)**:
   - Introduceer `RegionScope = "nl" | "eu"` met viewport-configuratie (`bounds`, `defaultCenter`, `minZoom`, `maxZoom`) en bronselectie per domein.
   - Bewaar de voorkeur in `usePersistentString("weer-region", "nl")` en ondersteun `?regio=eu` in deelbare URL's.
2. **Automatische Open-Meteo modelrouter (`src/lib/weather/model-router.ts`)**:
   - Kies op basis van `(lat, lon)` het hoogst-resolutie open model via de bestaande sleutelloze `open-meteo-client.ts`:
     - NL/BE/LU → `knmi_seamless`
     - DE/AT/CH/PL/CZ → `icon_seamless`
     - FR → `meteofrance_seamless`
     - NO/SE/FI/DK → `metno_seamless`
     - Overig Europa → `ecmwf_ifs025` / `best_match`
   - Toon in het paneel subtiel welk model de verwachting levert (bijv. `ECMWF IFS 9 km · ICON-EU 7 km`) en bied een modelvergelijkings-strip voor temperatuur en neerslag.
3. **Waarschuwingen-adapter (`src/lib/warnings/meteoalarm.ts`)**:
   - Normaliseer MeteoAlarm CAP-berichten naar het bestaande `WarningView`-type (`yellow | orange | red` + GeoJSON-polygonen).
   - De zojuist gerepareerde, re-entrancy-veilige `warnings-overlay.ts` tekent MeteoAlarm-regio's direct op de Europese kaart zonder dubbele MapLibre-code.
4. **Kaartlagen & gedeelde WebGL-overlay (`deck-overlay.ts`)**:
   - Één gedeelde `MapLibreOverlay` blijft ook voor Europa geldig: bewolking, drukvlak-windpijlen en optionele isobaren delen dezelfde WebGL-context.
   - Kaart-bounds en zoombeperkingen in `src/lib/radar/map-view.ts` worden geparametriseerd op `RegionScope` (`NL_BOUNDS` vs. `EU_BOUNDS: [-12, 34, 34, 71]`).
5. **Meertaligheid & eenheden**:
   - Standaard Nederlands met optionele Engels/Duits/Frans vertaallaag via een lichte dictionary-tabel.
   - Windsnelheid instelbaar tussen **Beaufort** (standaard NL), **km/u** en **m/s** (gebruikelijk in Europa/Alpen).

### 2.4 Gefaseerd Implementatieplan

| Fase | Scope | Belangrijkste bestanden |
|---|---|---|
| **Fase E1 — Regio & Geocoding** | `NL \| Europa`-schakelaar, Europese kaartbounds, Open-Meteo Geocoding + modelrouter | `src/lib/region/`, `src/lib/weather/model-router.ts`, `src/app/api/geocode/` |
| **Fase E2 — Pan-Europese Radar & Model** | OPERA WMS/tile-proxy naast KNMI WMS (`-1u · nu · +2u`), Europees temperatuur-/druk- en windraster | `src/lib/radar/opera.ts`, `src/app/api/radar/eu/` |
| **Fase E3 — MeteoAlarm & CAMS** | MeteoAlarm CAP-adapter naar `WarningView`, CAMS-kaartlaag & luchtkwaliteitspaneel voor elke Europese stad | `src/lib/warnings/meteoalarm.ts`, `src/lib/air/cams.ts` |
| **Fase E4 — UI Redesign & Donkere Cartografie** | Nieuwe zwevende top-command-bar, vernieuwde `-1u · nu · +2u` dock, OpenFreeMap vectorstijl (licht + donker) en modelvergelijking | `src/components/radar/`, `src/app/globals.css` |
