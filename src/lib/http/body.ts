import type { NextResponse } from "next/server";
import { jsonError } from "./responses";

const HTTP_STATUS = { BAD_REQUEST: 400, PAYLOAD_TOO_LARGE: 413, UNSUPPORTED_MEDIA: 415 } as const;

/** Outcome of {@link readJsonBody}: parsed data or a ready-to-return error response. */
export type JsonBodyResult = { ok: true; data: unknown } | { ok: false; response: NextResponse };

function tooLarge(): JsonBodyResult {
  return {
    ok: false,
    response: jsonError(HTTP_STATUS.PAYLOAD_TOO_LARGE, "Request body is too large."),
  };
}

async function readLimitedText(request: Request, maxBytes: number): Promise<string | null> {
  if (request.body === null) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let received = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    if (received > maxBytes) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

/**
 * Reads a JSON request body with a hard byte cap enforced while streaming, so an oversized
 * or lying Content-Length can never exhaust memory.
 * @param request Incoming request.
 * @param maxBytes Maximum accepted body size.
 * @returns Parsed JSON, or a 415/413/400 response with a generic message.
 */
export async function readJsonBody(request: Request, maxBytes: number): Promise<JsonBodyResult> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    return {
      ok: false,
      response: jsonError(HTTP_STATUS.UNSUPPORTED_MEDIA, "Content-Type must be application/json."),
    };
  }
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) return tooLarge();

  const text = await readLimitedText(request, maxBytes);
  if (text === null) return tooLarge();
  try {
    return { ok: true, data: JSON.parse(text) as unknown };
  } catch {
    return {
      ok: false,
      response: jsonError(HTTP_STATUS.BAD_REQUEST, "Invalid JSON request body."),
    };
  }
}
