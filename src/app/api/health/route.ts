import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { formatIstTimestamp } from "@/lib/domain/time";

/**
 * Health check endpoint verifying service readiness and active AI mode without exposing secrets.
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
    { status: 200 },
  );
}
