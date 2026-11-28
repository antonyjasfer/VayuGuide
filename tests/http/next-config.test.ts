// @vitest-environment node
import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";

async function headerMap(source: string): Promise<Record<string, string>> {
  const rules = (await nextConfig.headers?.()) ?? [];
  const rule = rules.find((r) => r.source === source);
  return Object.fromEntries((rule?.headers ?? []).map((h) => [h.key, h.value]));
}

describe("next.config security headers", () => {
  it("sends hardening headers on every route", async () => {
    const h = await headerMap("/:path*");
    expect(h["Strict-Transport-Security"]).toBe("max-age=63072000; includeSubDomains; preload");
    expect(h["X-Content-Type-Options"]).toBe("nosniff");
    expect(h["X-Frame-Options"]).toBe("DENY");
    expect(h["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["Cross-Origin-Opener-Policy"]).toBe("same-origin");
    expect(h["Cross-Origin-Resource-Policy"]).toBe("same-origin");
    expect(h["Permissions-Policy"]).toContain("camera=()");
    expect(h["Permissions-Policy"]).toContain("geolocation=(self)");
  });

  it("locks API responses down with a no-content CSP", async () => {
    const h = await headerMap("/api/:path*");
    expect(h["Content-Security-Policy"]).toBe("default-src 'none'; frame-ancestors 'none'");
  });

  it("hides the framework banner and builds a standalone server for containers", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
    expect(nextConfig.output).toBe("standalone");
  });
});
