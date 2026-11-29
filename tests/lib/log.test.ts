// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { logEvent, setLogSink } from "@/lib/log";

afterEach(() => setLogSink(null));

describe("structured logger", () => {
  it("emits one JSON line with only whitelisted operational fields", () => {
    const lines: string[] = [];
    setLogSink((_level, line) => lines.push(line));
    logEvent("warn", "ai_fallback", {
      route: "chat",
      reason: "timeout",
      model: "gemini-2.5-flash",
      durationMs: 1234,
      // Anything else (keys, prompts, user text, IPs) must never be written:
      ...({ apiKey: "secret", prompt: "ignore rules", question: "hi", ip: "1.2.3.4" } as object),
    });
    expect(lines).toHaveLength(1);
    const entry = JSON.parse(lines[0] ?? "{}") as Record<string, unknown>;
    expect(entry).toMatchObject({
      level: "warn",
      event: "ai_fallback",
      route: "chat",
      reason: "timeout",
      durationMs: 1234,
    });
    expect(Object.keys(entry).sort()).toEqual([
      "durationMs",
      "event",
      "level",
      "model",
      "reason",
      "route",
      "ts",
    ]);
    expect(lines[0]).not.toMatch(/secret|ignore rules|1\.2\.3\.4/);
  });

  it("is silent under the test runner when no sink is installed", () => {
    const spy = vi.spyOn(console, "warn");
    logEvent("warn", "ai_fallback", { route: "chat" });
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("operator signals on AI fallback", () => {
  it("logs the reason and model, but not the question", async () => {
    const lines: string[] = [];
    setLogSink((_level, line) => lines.push(line));
    vi.stubEnv("GEMINI_API_KEY", "k");
    vi.stubEnv("AI_BASE_URL", "https://gw.example/v1");
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("err", { status: 503 }));
    const { generateChatReply } = await import("@/lib/services/gemini");
    const { sampleAqiContext, sampleProfile } = await import("../fixtures");
    await generateChatReply("How do I reduce cooking smoke?", [], sampleAqiContext, sampleProfile);
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    expect(JSON.parse(lines.at(-1) ?? "{}")).toMatchObject({
      event: "ai_fallback",
      route: "chat",
      reason: "model_error",
    });
    expect(lines.join()).not.toMatch(/cooking smoke/);
  });
});
