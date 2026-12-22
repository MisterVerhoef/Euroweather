import { WeatherAppLoader } from "@/components/WeatherAppLoader";

export default function Home() {
  return (
    <main className="map-first-page">
      <a href="#map-focus-target" className="map-first-skip-link focus-ring">
        Ga naar kaart
      </a>
      <h1 className="sr-only">KNMI Weer</h1>
      <WeatherAppLoader />
    </main>
  );
}