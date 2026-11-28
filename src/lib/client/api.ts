import * as z from "zod/mini";
import { isAbortError } from "./abort";

/** Result of a browser → API call: validated data, or a user-safe message. */
export type ApiResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: string; readonly aborted: boolean };

/** Options for {@link requestJson}. */
export interface RequestJsonOptions {
  /** Message shown when the server gives none or the response is unusable. */
  readonly fallbackError: string;
  /** JSON body; presence switches the method to POST. */
  readonly body?: unknown;
  readonly signal?: AbortSignal;
}

/** Anything with zod's `safeParse` contract (full zod or zod/mini). */
export interface Validator<T> {
  safeParse(value: unknown): { success: true; data: T } | { success: false };
}

const ERROR_MAX_CHARS = 300;
const errorBodySchema = z.object({
  error: z.string().check(z.minLength(1), z.maxLength(ERROR_MAX_CHARS)),
});

async function readServerError(response: Response): Promise<string | undefined> {
  try {
    const parsed = errorBodySchema.safeParse(await response.json());
    return parsed.success ? parsed.data.error : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Calls a same-origin API route and validates the JSON response with a schema, so UI code
 * never trusts an unchecked shape. Never throws: failures become `{ ok: false }`.
 * @param url Same-origin path.
 * @param schema Expected response schema.
 * @param options Body, abort signal and fallback message.
 */
export async function requestJson<T>(
  url: string,
  schema: Validator<T>,
  options: RequestJsonOptions,
): Promise<ApiResult<T>> {
  const hasBody = options.body !== undefined;
  try {
    const init: RequestInit = hasBody
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(options.body),
        }
      : { method: "GET" };
    const response = await fetch(url, { ...init, signal: options.signal ?? null });
    if (!response.ok) {
      const error = (await readServerError(response)) ?? options.fallbackError;
      return { ok: false, aborted: false, error };
    }
    const parsed = schema.safeParse(await response.json());
    return parsed.success
      ? { ok: true, data: parsed.data }
      : { ok: false, aborted: false, error: options.fallbackError };
  } catch (error) {
    return { ok: false, aborted: isAbortError(error), error: options.fallbackError };
  }
}
