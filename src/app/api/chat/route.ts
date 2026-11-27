import { NextResponse } from "next/server";
import { chatRequestSchema } from "@/lib/ai/schemas";
import { generateChatReply } from "@/lib/ai/gemini";
import { chatRateLimiter, getClientIdentifier } from "@/lib/security/rateLimit";
import { sanitizeErrorMessage, sanitizeUserText } from "@/lib/security/sanitize";

/**
 * Conversational air quality Q&A endpoint grounded in live city AQI and household profile.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const clientId = getClientIdentifier(request);
  const limit = chatRateLimiter.check(clientId);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many chat questions. Please pause briefly before asking again." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please enter a valid question (1-500 characters)." },
      { status: 400 },
    );
  }

  const cleanQuestion = sanitizeUserText(parsed.data.question, 500);
  if (!cleanQuestion) {
    return NextResponse.json(
      { error: "Question cannot be empty." },
      { status: 400 },
    );
  }

  try {
    const reply = await generateChatReply(
      cleanQuestion,
      parsed.data.history,
      parsed.data.aqiContext,
      parsed.data.profile,
    );
    return NextResponse.json(reply, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: sanitizeErrorMessage("Unable to answer your question right now.") },
      { status: 500 },
    );
  }
}
