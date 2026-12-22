import { UpstreamError } from "@/lib/http/upstream-error";

export type RadarErrorCode =
  | "invalid_params"
  | "radar_unavailable"
  | "rate_limited"
  | "missing_key"
  | "upstream_error";

export class RadarUpstreamError extends UpstreamError<RadarErrorCode> {
  override readonly name = "RadarUpstreamError";
}