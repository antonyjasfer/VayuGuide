import { NextResponse } from "next/server";
import { errorCode, logEvent } from "@/lib/log";
import { getClientIdentifier, type SlidingWindowRateLimiter } from "@/lib/security/rateLimit";
import { UpstreamError } from "@/lib/services/http";

const HTTP_STATUS = {
  FORBIDDEN: 403,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_ERROR: 500,
  BAD_GATEWAY: 502,
  GATEWAY_TIMEOUT: 504,
} as const;

/** Every error status the API can return. */
export type HttpErrorStatus = 400 | 403 | 413 | 415 | 429 | 500 | 502 | 504;

/** Headers on every API response: never cache personalised data, never sniff. */
export const API_NO_STORE_HEADERS: Readonly<Record<string, string>> = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

/**
 * Builds a JSON error with a fixed, user-safe message (never an exception message or stack).
 * @param status HTTP status.
 * @param message Generic client-facing text.
 * @param headers Extra headers.
 */
export function jsonError(
  status: HttpErrorStatus,
  message: string,
  headers: Record<string, string> = {},
): NextResponse {
  return NextResponse.json(
    { error: message },
    { status, headers: { ...API_NO_STORE_HEADERS, ...headers } },
  );
}

/**
 * Records one request against the limiter; returns a 429 response when over budget, else null.
 * @param limiter Route-specific sliding-window limiter.
 * @param request Incoming request (client IP taken from proxy headers).
 * @param message Client-facing message for the 429.
 */
export function enforceRateLimit(
  limiter: SlidingWindowRateLimiter,
  request: Request,
  message: string,
): NextResponse | null {
  const result = limiter.check(getClientIdentifier(request));
  if (result.allowed) return null;
  return jsonError(HTTP_STATUS.TOO_MANY_REQUESTS, message, {
    "Retry-After": String(result.retryAfterSeconds),
  });
}

function hostOf(value: string): string | null {
  try {
    return new URL(value).host;
  } catch {
    return null;
  }
}

/**
 * Rejects cross-site browser POSTs (CSRF / quota abuse). Requests without an Origin header
 * (curl, server-to-server) pass, since they cannot ride a victim's browser.
 * @param request Incoming request.
 * @returns 403 response for a foreign origin, otherwise null.
 */
export function checkSameOrigin(request: Request): NextResponse | null {
  const origin = request.headers.get("origin");
  if (origin === null) return null;
  const allowedHosts = new Set(
    [
      hostOf(request.url),
      request.headers.get("host"),
      request.headers.get("x-forwarded-host"),
    ].filter((h): h is string => typeof h === "string" && h.length > 0),
  );
  const originHost = hostOf(origin);
  if (originHost !== null && allowedHosts.has(originHost)) return null;
  return jsonError(HTTP_STATUS.FORBIDDEN, "Cross-origin requests are not allowed.");
}

/** Generic body for errors in our own code (details go to the server log only). */
export const INTERNAL_ERROR_MESSAGE = "Something went wrong on our side. Please try again.";

/**
 * Logs an unexpected error in our own code and returns a generic 500.
 * @param route Route name for the log line.
 * @param error Caught value (only its class name is logged).
 */
export function internalError(route: string, error: unknown): NextResponse {
  logEvent("error", "internal_error", { route, code: errorCode(error) });
  return jsonError(HTTP_STATUS.INTERNAL_ERROR, INTERNAL_ERROR_MESSAGE);
}

/**
 * Maps a failed data lookup: upstream timeouts → 504, other upstream failures → 502 (both
 * logged as `upstream_failure`), and anything else — a bug in our code — → generic 500.
 * @param route Route name for the log line.
 * @param error Caught value.
 * @param message Client-facing text for upstream failures.
 */
export function upstreamFailure(route: string, error: unknown, message: string): NextResponse {
  if (!(error instanceof UpstreamError)) return internalError(route, error);
  logEvent("warn", "upstream_failure", { route, reason: error.kind });
  const status = error.kind === "timeout" ? HTTP_STATUS.GATEWAY_TIMEOUT : HTTP_STATUS.BAD_GATEWAY;
  return jsonError(status, message);
}
