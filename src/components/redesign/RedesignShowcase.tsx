"use client";

import { useState } from "react";
import Link from "next/link";

import knmiDesktopImg from "@/assets/images/knmi_redesign_desktop_1797941658080.jpg";
import knmiMobileImg from "@/assets/images/knmi_redesign_mobile_1797941659520.jpg";
import euroLightImg from "@/assets/images/euroweer_desktop_light_1797941664402.jpg";
import euroDarkImg from "@/assets/images/euroweer_desktop_dark_1797941662245.jpg";

type MockupId = "nl-desktop" | "nl-mobile" | "eu-light" | "eu-dark";

type MockupItem = {
  id: MockupId;
  label: string;
  region: "Nederland" | "Europa";
  viewport: "Desktop 16:9" | "Mobiel 9:16";
  theme: "Licht" | "Donker";
  title: string;
  summary: string;
  highlights: string[];
  src: string;
  alt: string;
  portrait?: boolean;
};

const MOCKUPS: MockupItem[] = [
  {
    id: "nl-desktop",
    label: "NL Desktop",
    region: "Nederland",
    viewport: "Desktop 16:9",
    theme: "Licht",
    title: "KNMI Weer — Rustig kaart-eerst desktop redesign",
    summary:
      "Volledige PDOK-cartografie met enkelregelige laagbalk, een compacter -1u · nu · +2u radardock en een 360px redactioneel zijpaneel zonder geneste kaders.",
    highlights: [
      "1-uurs waarnemingshistorie + 2-uurs nowcast op één heldere tijdbalk",
      "Geïntegreerde zoekbalk en enkelregelige laagsegmentatie linksboven",
      "Rustige KNMI Code geel/oranje/rood balk en ensemble-spreiding per dag",
    ],
    src: knmiDesktopImg.src,
    alt: "UI redesign mockup van KNMI Weer voor desktop in lichte modus",
  },
  {
    id: "nl-mobile",
    label: "NL Mobiel",
    region: "Nederland",
    viewport: "Mobiel 9:16",
    theme: "Licht",
    title: "KNMI Weer — Eénhands mobiele ervaring",
    summary:
      "Bovenste tweederde blijft volledig vrij voor kaart en buien; direct boven de sleepbare weersheet zit een slanke enkelregelige radartijdbalk.",
    highlights: [
      "Minder dan 15% vaste chrome op mobiel — maximale kaarthoogte",
      "Directe 2-uurs neerslaggrafiek en Beaufort-samenvatting in de sheet",
      "Grote aanraakvlakken (>= 44px) voor afspelen en tijdschuif",
    ],
    src: knmiMobileImg.src,
    alt: "UI redesign mockup van KNMI Weer voor mobiel in portretweergave",
    portrait: true,
  },
  {
    id: "eu-light",
    label: "Europa Licht",
    region: "Europa",
    viewport: "Desktop 16:9",
    theme: "Licht",
    title: "EuroWeer — Pan-Europees overzicht met NL | Europa-schakelaar",
    summary:
      "Naadloze overgang van Nederland naar heel Europa: OPERA-regenradar, regionale modelkeuze (ECMWF IFS & ICON-EU) en officiële MeteoAlarm-waarschuwingen.",
    highlights: [
      "NL | Europa-regioschakelaar met automatische detailverrijking in Nederland",
      "Multi-model vergelijking tussen ECMWF IFS (9 km) en ICON-EU (7 km)",
      "MeteoAlarm CAP-waarschuwingen voor 38 Europese landen in dezelfde kleurschaal",
    ],
    src: euroLightImg.src,
    alt: "UI mockup van EuroWeer voor desktop in lichte cartografische modus",
  },
  {
    id: "eu-dark",
    label: "Europa Donker",
    region: "Europa",
    viewport: "Desktop 16:9",
    theme: "Donker",
    title: "EuroWeer — Nachtmodus met isobaren en CAMS-luchtkwaliteit",
    summary:
      "Kalme, contrastrijke donkere cartografie met luchtdruk-isobaren, lichtgevende neerslagbanden, gearceerde MeteoAlarm-regio's en Europese CAMS-luchtkwaliteit.",
    highlights: [
      "Laag-verblindend nachtpalet (#0B1220 / #0F172A) zonder overdreven gloed",
      "Hergebruik van de bestaande CAMS Europe luchtkwaliteits- en pollen-API",
      "Drukvlak-wind en isobaren binnen dezelfde gedeelde WebGL-context",
    ],
    src: euroDarkImg.src,
    alt: "UI mockup van EuroWeer voor desktop in donkere atmosferische modus",
  },
];

type SourceRow = {
  domain: string;
  nl: string;
  eu: string;
  keyRequired: string;
};

const EUROPEAN_SOURCES: SourceRow[] = [
  {
    domain: "Weer & 15-daagse verwachting",
    nl: "Open-Meteo knmi_seamless (HARMONIE 2 km → ECMWF)",
    eu: "Regio-router: ICON-EU, Météo-France AROME, Met.no & ECMWF IFS",
    keyRequired: "Geen sleutel",
  },
  {
    domain: "Ensemble-spreiding",
    nl: "Open-Meteo ECMWF IFS 0,25°",
    eu: "Identiek (+ optioneel ICON-EU EPS) — nu al pan-Europees",
    keyRequired: "Geen sleutel",
  },
  {
    domain: "Regenradar (-1u · nu · +2u)",
    nl: "KNMI WMS (waarneming + nowcast)",
    eu: "EUMETNET OPERA composiet + automatische KNMI-detailoverlay in NL",
    keyRequired: "Geen sleutel",
  },
  {
    domain: "Weerwaarschuwingen",
    nl: "KNMI Open Data (geel / oranje / rood)",
    eu: "EUMETNET MeteoAlarm CAP-feeds (38 landen, zelfde overlay-engine)",
    keyRequired: "Geen sleutel",
  },
  {
    domain: "Luchtkwaliteit & Atmosfeer",
    nl: "Open-Meteo CAMS Europe & drukvlakken",
    eu: "Nu al 100% Europees dekkend (925–300 hPa, PM2.5/PM10/NO₂/pollen)",
    keyRequired: "Geen sleutel",
  },
  {
    domain: "Kaart & Locatiezoek",
    nl: "PDOK BRT / 3D / AHN + PDOK Locatieserver",
    eu: "OpenFreeMap / Protomaps vector (licht & donker) + Open-Meteo Geocoding",
    keyRequired: "Geen sleutel",
  },
];

const MODEL_ROUTING = [
  { region: "Benelux (NL / BE / LU)", model: "knmi_seamless", resolution: "2 km → 9 km", notes: "HARMONIE-AROME + ECMWF" },
  { region: "DACH & Centraal-Europa", model: "icon_seamless", resolution: "2–7 km → 11 km", notes: "DWD ICON-D2 / ICON-EU" },
  { region: "Frankrijk & West-Alpen", model: "meteofrance_seamless", resolution: "1,3–10 km", notes: "AROME / ARPEGE" },
  { region: "Scandinavië & Noordzee", model: "metno_seamless", resolution: "2,5 km → 9 km", notes: "MEPS / MET Nordic" },
  { region: "Overig Europa & Synoptisch", model: "ecmwf_ifs025", resolution: "9 km", notes: "Uniforme Europese basis" },
];

export function RedesignShowcase() {
  const [selectedId, setSelectedId] = useState<MockupId>("nl-desktop");
  const active = MOCKUPS.find((item) => item.id === selectedId) ?? MOCKUPS[0]!;

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--card)]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <Link
            href="/"
            className="shrink-0 whitespace-nowrap text-base font-semibold tracking-tight text-[var(--foreground)]"
          >
            KNMI Weer
          </Link>
          <nav
            aria-label="Secties"
            className="hidden items-center gap-6 text-sm text-[var(--muted)] md:flex"
          >
            <a
              href="#mockups"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-[var(--foreground)]"
            >
              Mockups
            </a>
            <a
              href="#europa"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-[var(--foreground)]"
            >
              Europese variant
            </a>
            <a
              href="#modellen"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-[var(--foreground)]"
            >
              Modelrouter
            </a>
            <a
              href="#roadmap"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-[var(--foreground)]"
            >
              Stappenplan
            </a>
          </nav>
          <Link
            href="/"
            className="shrink-0 whitespace-nowrap rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90"
          >
            Terug naar kaart
          </Link>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-16 px-6 py-12">
        <section className="flex flex-col gap-4">
          <p className="text-xs font-medium text-[var(--muted)]">
            Ontwerpvoorstel · Nederland &amp; Europa · Regenradar -1u tot +2u
          </p>
          <h1 className="max-w-3xl text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
            UI-redesign &amp; Europese variant (EuroWeer)
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-[var(--muted)]">
            Vier uitgewerkte schermvoorstellen voor een rustigere, scherpere weergave van KNMI Weer en
            een naadloze uitbreiding naar heel Europa op basis van open meteorologische bronnen zonder
            betaalde API-sleutel.
          </p>
        </section>

        <section id="mockups" className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
            <div>
              <h2 className="text-xl font-semibold tracking-tight">Schermmockups</h2>
              <p className="mt-1 text-sm text-[var(--muted)]">
                Vergelijk de vernieuwde Nederlandse desktop- en mobielweergave met de Europese variant.
              </p>
            </div>
            <div
              role="tablist"
              aria-label="Kies een UI-mockup"
              className="flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--background)] p-1"
            >
              {MOCKUPS.map((item) => {
                const isSelected = item.id === active.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setSelectedId(item.id)}
                    className={`shrink-0 whitespace-nowrap rounded-md px-3.5 py-2 text-xs font-medium transition-colors ${
                      isSelected
                        ? "bg-[var(--card)] text-[var(--foreground)] shadow-sm"
                        : "text-[var(--muted)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
            <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] lg:col-span-8">
              <div
                className={`flex items-center justify-center bg-[var(--background)] ${
                  active.portrait ? "p-6" : ""
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={active.src}
                  alt={active.alt}
                  referrerPolicy="no-referrer"
                  className={
                    active.portrait
                      ? "max-h-[620px] w-auto rounded-lg border border-[var(--border)] object-contain"
                      : "aspect-video w-full object-cover"
                  }
                />
              </div>
            </div>

            <div className="flex flex-col gap-5 lg:col-span-4">
              <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                <span>{active.region}</span>
                <span aria-hidden="true">·</span>
                <span>{active.viewport}</span>
                <span aria-hidden="true">·</span>
                <span>{active.theme}</span>
              </div>
              <h3 className="text-balance text-lg font-semibold leading-snug">{active.title}</h3>
              <p className="text-sm leading-relaxed text-[var(--muted)]">{active.summary}</p>
              <ul className="flex flex-col gap-3 border-t border-[var(--border)] pt-4 text-sm">
                {active.highlights.map((point) => (
                  <li key={point} className="leading-snug text-[var(--foreground)]">
                    {point}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-2 sm:grid-cols-4">
            {MOCKUPS.map((item) => {
              const isSelected = item.id === active.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`group flex flex-col overflow-hidden rounded-lg border text-left transition-colors ${
                    isSelected
                      ? "border-[var(--accent)] bg-[var(--card)]"
                      : "border-[var(--border)] bg-[var(--card)]/60 hover:border-[var(--muted)]"
                  }`}
                >
                  <div className="aspect-video w-full overflow-hidden bg-[var(--background)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.src}
                      alt={item.alt}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-top transition-transform duration-200 group-hover:scale-[1.02]"
                    />
                  </div>
                  <div className="flex flex-col gap-0.5 px-3 py-2.5">
                    <span className="text-xs font-semibold text-[var(--foreground)]">
                      {item.label}
                    </span>
                    <span className="text-[11px] text-[var(--muted)]">
                      {item.region} · {item.theme}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section id="europa" className="flex flex-col gap-6 border-t border-[var(--border)] pt-12">
          <div className="max-w-2xl">
            <h2 className="text-xl font-semibold tracking-tight">
              Europese variant (EuroWeer) — Databronnen
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted)]">
              Door één regio-abstractie (<code className="font-mono text-xs">NL | Europa</code>) toe te
              voegen blijft Nederland draaien op maximale KNMI/PDOK-precisie, terwijl heel Europa direct
              beschikbaar wordt op publieke Europese databronnen.
            </p>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--card)]">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-xs text-[var(--muted)]">
                  <th className="px-4 py-3 font-medium">Domein</th>
                  <th className="px-4 py-3 font-medium">Nederland (huidig)</th>
                  <th className="px-4 py-3 font-medium">Europa (EuroWeer)</th>
                  <th className="px-4 py-3 font-medium">Toegang</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {EUROPEAN_SOURCES.map((row) => (
                  <tr key={row.domain} className="align-top">
                    <td className="px-4 py-3.5 font-medium text-[var(--foreground)]">
                      {row.domain}
                    </td>
                    <td className="px-4 py-3.5 text-[var(--muted)]">{row.nl}</td>
                    <td className="px-4 py-3.5 text-[var(--foreground)]">{row.eu}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs tabular-nums text-[var(--muted)]">
                      {row.keyRequired}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section id="modellen" className="flex flex-col gap-6 border-t border-[var(--border)] pt-12">
          <div className="max-w-2xl">
            <h2 className="text-xl font-semibold tracking-tight">
              Automatische Europese modelrouter (Open-Meteo)
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted)]">
              De bestaande sleutelloze <code className="font-mono text-xs">open-meteo-client.ts</code>{" "}
              kan per coördinaat automatisch het hoogst-resolutie nationale weermodel kiezen, met ECMWF
              IFS als doorlopende achtergrond.
            </p>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--card)]">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-xs text-[var(--muted)]">
                  <th className="px-4 py-3 font-medium">Regio</th>
                  <th className="px-4 py-3 font-medium">Open-Meteo model</th>
                  <th className="px-4 py-3 font-medium">Resolutie</th>
                  <th className="px-4 py-3 font-medium">Achterliggend model</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {MODEL_ROUTING.map((row) => (
                  <tr key={row.region}>
                    <td className="px-4 py-3 font-medium">{row.region}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[var(--accent)]">
                      {row.model}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-[var(--muted)]">
                      {row.resolution}
                    </td>
                    <td className="px-4 py-3 text-[var(--muted)]">{row.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section id="roadmap" className="flex flex-col gap-6 border-t border-[var(--border)] pt-12">
          <h2 className="text-xl font-semibold tracking-tight">Stappenplan implementatie</h2>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="flex flex-col gap-2 border-t border-[var(--border)] pt-4">
              <p className="text-xs font-medium text-[var(--muted)]">01 · Regio &amp; Geocoding</p>
              <h3 className="text-base font-semibold">NL | Europa-schakelaar en modelrouter</h3>
              <p className="text-sm leading-relaxed text-[var(--muted)]">
                Voeg Europese kaartbounds, Open-Meteo Geocoding voor Europese steden en automatische
                modelselectie per coördinaat toe naast PDOK.
              </p>
            </div>
            <div className="flex flex-col gap-2 border-t border-[var(--border)] pt-4">
              <p className="text-xs font-medium text-[var(--muted)]">02 · Pan-Europese radar</p>
              <h3 className="text-base font-semibold">OPERA-composiet met 1-uurs historie</h3>
              <p className="text-sm leading-relaxed text-[var(--muted)]">
                Sluit EUMETNET OPERA-radarlagen aan op dezelfde -1u · nu · +2u tijdbalk, met
                automatische overschakeling naar KNMI WMS zodra Nederland in beeld staat.
              </p>
            </div>
            <div className="flex flex-col gap-2 border-t border-[var(--border)] pt-4">
              <p className="text-xs font-medium text-[var(--muted)]">03 · MeteoAlarm &amp; CAMS</p>
              <h3 className="text-base font-semibold">Europese waarschuwingen en luchtkwaliteit</h3>
              <p className="text-sm leading-relaxed text-[var(--muted)]">
                Map MeteoAlarm CAP-feeds op het bestaande WarningView-formaat en schakel de al
                aanwezige CAMS Europe luchtkwaliteit vrij voor iedere Europese locatie.
              </p>
            </div>
            <div className="flex flex-col gap-2 border-t border-[var(--border)] pt-4">
              <p className="text-xs font-medium text-[var(--muted)]">04 · UI-redesign</p>
              <h3 className="text-base font-semibold">Nieuwe command-bar, dock en vectorstijl</h3>
              <p className="text-sm leading-relaxed text-[var(--muted)]">
                Breng het redesign door in het hoofdscherm met OpenFreeMap vector-cartografie (licht
                &amp; donker), enkelregelige laagbalk en modelvergelijking in het zijpaneel.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
