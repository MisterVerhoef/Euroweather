import { UpstreamError } from "@/lib/http/upstream-error";
import type { StationErrorCode } from "./types";

export class StationUpstreamError extends UpstreamError<StationErrorCode> {
  override readonly name = "StationUpstreamError";
}