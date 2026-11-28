// @vitest-environment node
import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { buildContentSecurityPolicy, config, proxy } from "@/proxy";

describe("CSP proxy (Next 16 request interception)", () => {
  it("issues a fresh nonce per request and forwards it to the renderer", () => {
    const first = proxy(new NextRequest("https://vayu.example/"));
    const second = proxy(new NextRequest("https://vayu.example/"));
    const csp = first.headers.get("Content-Security-Policy") ?? "";
    const nonce = /'nonce-([A-Za-z0-9+/=]+)'/.exec(csp)?.[1];
    expect(nonce).toBeTruthy();
    expect(first.headers.get("x-middleware-request-x-nonce")).toBe(nonce);
    expect(second.headers.get("Content-Security-Policy")).not.toBe(csp);
  });

  it("builds a strict production policy without unsafe-eval or inline scripts", () => {
    const csp = buildContentSecurityPolicy("abc123", false);
    expect(csp).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("upgrade-insecure-requests");
  });

  it("allows unsafe-eval only in development (React dev tooling)", () => {
    expect(buildContentSecurityPolicy("n", true)).toContain("'unsafe-eval'");
  });

  it("skips API routes and static assets", () => {
    const matcher = JSON.stringify(config.matcher);
    expect(matcher).toContain("api");
    expect(matcher).toContain("_next/static");
  });
});
