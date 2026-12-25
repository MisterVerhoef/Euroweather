import { weatherGlyphFor, type WeatherIconKind } from "@/lib/weather/weather-code";
import { windArrowTowardsDeg } from "@/lib/weather/format";

import { glyphAnimClassName, WEATHER_GLYPHS } from "./weather-glyphs";

type IconProps = {
  className?: string;
  "aria-hidden"?: boolean;
};

export function IconPrecipitation({ className }: IconProps) {
  return (
    <svg
      className={className}
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
      <path d="M8 14a4 4 0 1 1 8 0" />
      <path d="M8 16c0 2 1 4 4 4s4-2 4-4" />
    </svg>
  );
}

export function IconWind({ className }: IconProps) {
  return (
    <svg
      className={className}
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M9.59 4.59A2 2 0 1 1 11 8H2m10.59 11.41A2 2 0 1 0 14 16H2m15.73-8.27A2.5 2.5 0 1 1 19.5 12H2" />
    </svg>
  );
}

export function IconCloud({ className }: IconProps) {
  return (
    <svg
      className={className}
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
    </svg>
  );
}

export function IconHumidity({ className }: IconProps) {
  return (
    <svg
      className={className}
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 22a7 7 0 0 0 7-7c0-5-7-13-7-13S5 10 5 15a7 7 0 0 0 7 7z" />
    </svg>
  );
}

export function IconPressure({ className }: IconProps) {
  return (
    <svg
      className={className}
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="m12 14 4-4" />
      <path d="M3.34 19a10 10 0 1 1 17.32 0" />
      <path d="M12 6v8" />
      <circle cx="12" cy="14" r="1" fill="currentColor" />
    </svg>
  );
}

export function IconLocate({ className }: IconProps) {
  return (
    <svg
      className={className}
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2" />
      <path d="m4.93 4.93 1.41 1.41M17.66 17.66l1.41 1.41M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
  );
}

export function IconAlert({ className }: IconProps) {
  return (
    <svg
      className={className}
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M12 8v5M12 16h.01" />
    </svg>
  );
}

/**
 * Colour weather pictogram (sun, moon, clouds, rain, showers, thunder, snow,
 * fog). Pass `isDay={false}` for the moon on clear nights.
 */
export function WeatherConditionIcon({
  kind,
  isDay = true,
  className,
  size = 32,
}: {
  kind: WeatherIconKind;
  isDay?: boolean;
  className?: string;
  size?: number;
}) {
  const glyph = weatherGlyphFor(kind, isDay);
  const svgClass = className ? `weather-glyph ${className}` : "weather-glyph";
  return (
    <svg
      className={svgClass}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden
      focusable="false"
      data-glyph={glyph}
    >
      {WEATHER_GLYPHS[glyph].map((shape, index) => {
        const props = toReactProps(shape.attrs);
        const animClass = glyphAnimClassName(shape.anim);
        const element =
          shape.tag === "circle" ? (
            <circle key={shape.groupTransform ? undefined : index} className={animClass} {...props} />
          ) : (
            <path key={shape.groupTransform ? undefined : index} className={animClass} {...props} />
          );
        return shape.groupTransform ? (
          <g key={index} transform={shape.groupTransform}>
            {element}
          </g>
        ) : (
          element
        );
      })}
    </svg>
  );
}

function toReactProps(attrs: Record<string, string>): Record<string, string> {
  const props: Record<string, string> = {};
  for (const [name, value] of Object.entries(attrs)) {
    props[name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())] = value;
  }
  return props;
}

/**
 * Wind arrow pointing where the wind blows TO ("waait naar"), the same
 * convention as the station chips and the atmosphere field arrows.
 * `directionDeg` is the meteorological "from" bearing (0° = north,
 * clockwise); the SVG arrow points up at 0° and CSS rotate() is clockwise,
 * so the drawn rotation is the "towards" bearing.
 */
export function IconWindArrow({
  className,
  directionDeg,
}: IconProps & { directionDeg: number }) {
  return (
    <svg
      className={className}
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden
      style={{ transform: `rotate(${windArrowTowardsDeg(directionDeg)}deg)` }}
    >
      <path d="M12 3l4 8H8l4-8zm0 18l-4-8h8l-4 8z" opacity="0.35" />
      <path d="M12 2L8 14h8L12 2z" />
    </svg>
  );
}

export function IconSunrise({ className }: IconProps) {
  return (
    <svg
      className={className}
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 2v5" />
      <path d="m9 5 3-3 3 3" />
      <path d="M4.93 10.93 6.34 12.34" />
      <path d="M19.07 10.93 17.66 12.34" />
      <path d="M2 18h20" />
      <path d="M7 18a5 5 0 0 1 10 0" />
    </svg>
  );
}

export function IconSunset({ className }: IconProps) {
  return (
    <svg
      className={className}
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 2v5" />
      <path d="m9 4 3 3 3-3" />
      <path d="M4.93 10.93 6.34 12.34" />
      <path d="M19.07 10.93 17.66 12.34" />
      <path d="M2 18h20" />
      <path d="M7 18a5 5 0 0 1 10 0" />
    </svg>
  );
}