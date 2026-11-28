# Security Policy

## Reporting a vulnerability

Please report vulnerabilities privately through
[GitHub Security Advisories](https://github.com/antonyjasfer/VayuGuide/security/advisories/new)
rather than a public issue. Include steps to reproduce and the affected route or file.
You can expect an acknowledgement within 72 hours.

## Supported versions

Only the latest commit on `main` (the version deployed to Vercel) receives fixes.

## Security design

| Concern                  | Control                                                                                                                                                                                                                                                                                     | Where                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Secrets                  | `GEMINI_API_KEY` read server-side only (`getServerEnv` throws in the browser); never logged, returned or prefixed `NEXT_PUBLIC_`. `.env*` is git-ignored.                                                                                                                                   | `src/lib/env.ts`                           |
| XSS / injection          | Per-request nonce CSP with `strict-dynamic`, no `unsafe-eval` outside dev, `object-src 'none'`, `base-uri 'self'`; React escaping; no `dangerouslySetInnerHTML`.                                                                                                                            | `src/middleware.ts`                        |
| Clickjacking & isolation | `frame-ancestors 'none'`, `X-Frame-Options: DENY`, COOP/CORP `same-origin`.                                                                                                                                                                                                                 | `next.config.ts`                           |
| Transport                | HSTS (2 years, preload), `upgrade-insecure-requests`.                                                                                                                                                                                                                                       | `next.config.ts`, middleware               |
| Input validation         | Every query/body validated with Zod; control characters stripped; lengths capped.                                                                                                                                                                                                           | `src/lib/schemas.ts`, routes               |
| Request size             | JSON bodies capped at 16 KB while streaming (413), JSON content type required (415).                                                                                                                                                                                                        | `src/lib/http/body.ts`                     |
| CSRF / quota abuse       | Cross-origin browser POSTs rejected (403); no cookies or sessions exist.                                                                                                                                                                                                                    | `src/lib/http/responses.ts`                |
| Abuse                    | Per-IP sliding-window rate limits on every data route (429 + `Retry-After`).                                                                                                                                                                                                                | `src/lib/security/rateLimit.ts`            |
| SSRF                     | Outbound calls only to an HTTPS host allowlist (Open-Meteo), with AbortController timeouts.                                                                                                                                                                                                 | `src/lib/services/http.ts`                 |
| Error leakage            | Generic client messages; upstream bodies and stack traces never returned.                                                                                                                                                                                                                   | `src/lib/http/responses.ts`                |
| Prompt injection         | User text sanitised and wrapped in `<user_question>` delimiters (angle brackets stripped so tags cannot be forged); system prompt declares tagged content as untrusted data; output schema-validated; canary-token leak detection; any failure falls back to the deterministic rule engine. | `src/lib/services/prompts.ts`, `gemini.ts` |
| Dependencies             | `npm audit --omit=dev` gate in CI; Dependabot for npm, Actions and Docker.                                                                                                                                                                                                                  | `.github/`                                 |

The in-memory rate limiter and caches are per instance. That suits this stateless demo; a
multi-region deployment should move them to a shared store (for example Redis).
