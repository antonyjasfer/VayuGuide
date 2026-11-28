/**
 * True when a fetch rejection was caused by an AbortController (superseded or unmounted request),
 * which callers should ignore rather than surface as an error.
 * @param error Value caught from a rejected promise.
 */
export function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" && error !== null && "name" in error && error.name === "AbortError"
  );
}
