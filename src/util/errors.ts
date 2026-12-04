export type ErrorCode =
  | "HTTP_ERROR"
  | "RATE_LIMITED"
  | "TIMEOUT"
  | "REPLAY_MISS"
  | "CACHE_ERROR"
  | "INVALID_SNAPSHOT"
  | "INVALID_ARGUMENT"
  | "COLLECT_FAILED"
  | "IO_ERROR";

export class NrtwError extends Error {
  readonly code: ErrorCode;
  readonly details?: Record<string, unknown>;

  constructor(code: ErrorCode, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = "NrtwError";
    this.code = code;
    this.details = details;
  }
}

export function toError(value: unknown): Error {
  if (value instanceof Error) return value;
  return new Error(typeof value === "string" ? value : JSON.stringify(value));
}

export function errorCode(value: unknown): ErrorCode {
  return value instanceof NrtwError ? value.code : "COLLECT_FAILED";
}
