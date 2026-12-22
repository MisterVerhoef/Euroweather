import { UpstreamError } from "@/lib/http/upstream-error";
import type { WeatherErrorCode } from "./types";

export class WeatherUpstreamError extends UpstreamError<WeatherErrorCode> {
  override readonly name = "WeatherUpstreamError";
}