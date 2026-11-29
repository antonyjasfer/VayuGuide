import { NextResponse } from "next/server";
import { INPUT_LIMITS, NETWORK } from "@/lib/constants";
import { readJsonBody } from "@/lib/http/body";
import {
  API_NO_STORE_HEADERS,
  checkSameOrigin,
  enforceRateLimit,
  jsonError,
} from "@/lib/http/responses";
import { chatRequestSchema } from "@/lib/schemas";
import { chatRateLimiter } from "@/lib/security/rateLimit";
import { generateChatReply } from "@/lib/services/gemini";

/**
 * POST /api/chat — conversational Q&A grounded in live city AQI and the household profile.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const blocked =
    checkSameOrigin(request) ??
    enforceRateLimit(
      chatRateLimiter,
      request,
      "Too many chat questions. Please pause briefly before asking again.",
    );
  if (blocked) return blocked;

  const body = await readJsonBody(request, NETWORK.MAX_JSON_BODY_BYTES);
  if (!body.ok) return body.response;

  const parsed = chatRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return jsonError(
      400,
      `Please enter a valid question (1-${INPUT_LIMITS.QUESTION_MAX_CHARS} characters).`,
    );
  }

  try {
    const { question, history, aqiContext, profile } = parsed.data;
    const reply = await generateChatReply(question, history, aqiContext, profile);
    return NextResponse.json(reply, { headers: API_NO_STORE_HEADERS });
  } catch {
    return jsonError(500, "Unable to answer your question right now.");
  }
}
