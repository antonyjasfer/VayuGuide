import type { z } from "zod";
import { ALLOWED_UPSTREAM_HOSTS, NETWORK } from "@/lib/constants";

/** Why an upstream call failed; routes map each kind to a generic client message. */
export type UpstreamErrorKind = "blocked" | "timeout" | "http" | "invalid" | "network";

/** Error raised for any failed upstream call. Messages never include upstream bodies. */
export class UpstreamError extends Error {
  readonly kind: UpstreamErrorKind;

  /**
   * @param kind Failure category.
   * @param message Internal, non-sensitive description.
   * @param options Optional underlying cause.
   */
  constructor(kind: UpstreamErrorKind, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "UpstreamError";
    this.kind = kind;
  }
}

/** Options for {@link fetchJson}. */
export interface FetchJsonOptions {
  readonly timeoutMs?: number;
}

function isTimeout(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error.name === "TimeoutError" || error.name === "AbortError")
  );
}

/**
 * Throws unless the URL is HTTPS and its host is on the upstream allowlist (SSRF guard).
 * @param url Destination URL.
 */
export function assertAllowedUpstream(url: URL): void {
  if (url.protocol !== "https:" || !ALLOWED_UPSTREAM_HOSTS.has(url.hostname)) {
    throw new UpstreamError("blocked", `Blocked upstream host ${url.hostname}`);
  }
}

/**
 * GETs JSON from an allowlisted upstream with a hard timeout and validates it with a schema.
 * @param url Allowlisted HTTPS URL.
 * @param schema Zod schema describing the expected body.
 * @param options Timeout override.
 * @throws {UpstreamError} on blocked host, timeout, non-2xx, invalid body or network failure.
 */
export async function fetchJson<T>(
  url: URL,
  schema: z.ZodType<T>,
  options: FetchJsonOptions = {},
): Promise<T> {
  assertAllowedUpstream(url);
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(new DOMException("Upstream timed out", "TimeoutError")),
    options.timeoutMs ?? NETWORK.UPSTREAM_TIMEOUT_MS,
  );

  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
      cache: "no-store",
      // An allowlisted host must not be able to bounce us to a non-allowlisted one.
      redirect: "error",
    });
  } catch (error) {
    clearTimeout(timer);
    const kind = isTimeout(error) ? "timeout" : "network";
    throw new UpstreamError(kind, `Upstream ${kind} for ${url.hostname}`, { cause: error });
  }

  if (!response.ok) {
    clearTimeout(timer);
    throw new UpstreamError("http", `Upstream ${url.hostname} returned ${response.status}`);
  }

  let body: unknown;
  try {
    // The timer stays armed until the body is fully read, so a stalled stream still times out.
    body = await response.json();
  } catch (error) {
    const kind = controller.signal.aborted ? "timeout" : "invalid";
    throw new UpstreamError(kind, `Upstream ${url.hostname} body ${kind}`, { cause: error });
  } finally {
    clearTimeout(timer);
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new UpstreamError("invalid", `Upstream ${url.hostname} sent an unexpected shape`);
  }
  return parsed.data;
}

const inFlight = new Map<string, Promise<unknown>>();

/**
 * Collapses concurrent identical requests into one: callers with the same key share the
 * pending promise, and the key is released once it settles (success or failure).
 * @param key Request identity, e.g. a cache key.
 * @param task Work to run when no identical request is pending.
 */
export function dedupeInFlight<T>(key: string, task: () => Promise<T>): Promise<T> {
  const pending = inFlight.get(key);
  if (pending) {
    // Sound by construction: a key is only ever registered by a task returning T.
    return pending as Promise<T>;
  }
  const promise = task().finally(() => inFlight.delete(key));
  inFlight.set(key, promise);
  return promise;
}
