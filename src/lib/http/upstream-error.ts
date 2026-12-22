/** Shared typed upstream error base class used across all external API clients. */
export class UpstreamError<Code extends string = string> extends Error {
  readonly code: Code;
  readonly httpStatus: number;

  constructor(code: Code, httpStatus: number, message?: string) {
    super(message ?? code);
    this.name = "UpstreamError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}
