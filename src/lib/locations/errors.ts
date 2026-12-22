import { UpstreamError } from "@/lib/http/upstream-error";
import type { LocationErrorCode } from "./types";

export class LocationUpstreamError extends UpstreamError<LocationErrorCode> {
  override readonly name = "LocationUpstreamError";
}