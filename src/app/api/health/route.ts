import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { formatIstTimestamp } from "@/lib/domain/time";
import { API_NO_STORE_HEADERS } from "@/lib/http/responses";

/**
 * GET /api/health — readiness probe (Cloud Run / uptime checks). Reports the active AI
 * mode by model name only; the key itself is never echoed.
 */
export async function GET(): Promise<NextResponse> {
  const env = getServerEnv();
  return NextResponse.json(
    {
      status: "ok",
      service: "VayuGuide",
      aiMode: env.geminiApiKey ? env.geminiModel : "deterministic-fallback",
      timestampIst: formatIstTimestamp(new Date()),
    },
    { headers: API_NO_STORE_HEADERS },
  );
}
