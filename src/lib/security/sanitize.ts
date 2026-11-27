const ALLOWED_UPSTREAM_HOSTS = new Set<string>([
  "geocoding-api.open-meteo.com",
  "air-quality-api.open-meteo.com",
]);

/**
 * Strips ASCII control characters, collapses excessive whitespace, and enforces a strict max length.
 */
export function sanitizeUserText(input: string, maxLength: number = 500): string {
  const withoutControlChars = input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
  const normalized = withoutControlChars.replace(/\s+/g, " ").trim();
  return normalized.slice(0, Math.max(1, maxLength));
}

/**
 * Validates that an outbound upstream URL uses HTTPS and matches the hardcoded Open-Meteo allowlist.
 */
export function assertSafeUpstreamUrl(url: URL): URL {
  if (url.protocol !== "https:") {
    throw new Error("Blocked non-HTTPS upstream request.");
  }
  if (!ALLOWED_UPSTREAM_HOSTS.has(url.hostname)) {
    throw new Error("Blocked unapproved upstream hostname.");
  }
  return url;
}

/**
 * Returns a safe generic error message without leaking stack traces or internal details.
 */
export function sanitizeErrorMessage(fallback: string): string {
  return fallback;
}
