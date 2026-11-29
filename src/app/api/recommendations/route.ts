import { NextResponse } from "next/server";
import { NETWORK } from "@/lib/constants";
import { readJsonBody } from "@/lib/http/body";
import {
  API_NO_STORE_HEADERS,
  checkSameOrigin,
  enforceRateLimit,
  internalError,
  jsonError,
} from "@/lib/http/responses";
import { recommendationsRequestSchema } from "@/lib/schemas";
import { recommendationsRateLimiter } from "@/lib/security/rateLimit";
import { getRecommendations } from "@/lib/services/advisory";

/**
 * POST /api/recommendations — grounded Morning/Afternoon/Evening routine, IAQ hacks and
 * sustainable swaps. Gemini when configured, deterministic rule engine otherwise.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const blocked =
    checkSameOrigin(request) ??
    enforceRateLimit(
      recommendationsRateLimiter,
      request,
      "Too many advisory requests. Please wait a moment and try again.",
    );
  if (blocked) return blocked;

  const body = await readJsonBody(request, NETWORK.MAX_JSON_BODY_BYTES);
  if (!body.ok) return body.response;

  const parsed = recommendationsRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return jsonError(400, "Invalid AQI context or household profile parameters.");
  }

  try {
    const { payload, cacheHit } = await getRecommendations(
      parsed.data.aqiContext,
      parsed.data.profile,
    );
    return NextResponse.json(payload, {
      headers: { ...API_NO_STORE_HEADERS, "X-Cache": cacheHit ? "HIT" : "MISS" },
    });
  } catch (error) {
    return internalError("recommendations", error);
  }
}
