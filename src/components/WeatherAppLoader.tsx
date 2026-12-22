"use client";

import dynamic from "next/dynamic";

function WeatherAppFallback() {
  return (
    <div
      className="flex h-dvh w-full items-center justify-center bg-[var(--background)] text-sm text-[var(--muted)]"
      data-testid="weather-app-loading"
    >
      Laden…
    </div>
  );
}

const WeatherApp = dynamic(
  () => import("./WeatherApp").then((mod) => mod.WeatherApp),
  { ssr: false, loading: () => <WeatherAppFallback /> },
);

export function WeatherAppLoader() {
  return <WeatherApp />;
}
