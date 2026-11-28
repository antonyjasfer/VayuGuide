# SESSION.md — VayuGuide hardening log

## Goal

Raise Prompt Wars Challenge 6 rubric scores (Code Quality, Security, Efficiency, Testing,
Accessibility, Problem Alignment) toward 100. Plan:
`docs/superpowers/plans/2026-11-28-vayuguide-score-hardening.md`.

## Hard rules

Single branch `main` only · repo < 10 MB · no secrets/build output committed · keep live Vercel deploy working.

## Before → after (2026-11-28)

| Metric                                      | Before (4a68ef7)                         | After                                                                             |
| ------------------------------------------- | ---------------------------------------- | --------------------------------------------------------------------------------- |
| `npm run check`                             | pass (no format/coverage gate)           | pass: typecheck → lint 0 warnings → Prettier → tests + 90 % coverage gate → build |
| Tests                                       | 30 in 6 files                            | 300 in 37 files                                                                   |
| Coverage scope                              | `src/lib` + `src/app/api`, no thresholds | all of `src` (+ next.config), 90 % thresholds                                     |
| Coverage (stmts / branches / funcs / lines) | 93.98 / 78.55 / 100 / 93.98              | 98.67 / 94.29 / 97.05 / 98.67                                                     |
| `npm audit --omit=dev`                      | 2 high, 1 moderate                       | 0 vulnerabilities                                                                 |
| Prettier                                    | 17 files dirty                           | clean (`format:check` in CI)                                                      |
| CSP                                         | `script-src 'unsafe-inline'`             | per-request nonce + `strict-dynamic`                                              |
| Real-browser axe (light/dark)               | not run                                  | 0 violations both; no reflow at 320 px / 200 %                                    |
| First-load JS (/)                           | 117 kB                                   | 130 kB (+ runtime response validation, decision panel)                            |
| Repo size                                   | —                                        | 1.75 MiB loose objects                                                            |

## Completed work (13 commits on main)

- chore: zod 4, postcss override, `format:check`, plan
- refactor: `src/lib/domain` (naqi, time, windows, impact, decisions, advisor), `constants.ts`, strict TS flags, lint bans on `!` / ts-comments / Error casts
- feat: decision engine (8 rules) + outdoor-worker persona and preset
- feat(security): nonce CSP middleware, HSTS/COOP/CORP, 16 KB body cap, 415/403/429, Open-Meteo service (allowlist, timeouts, cache, dedupe), thin routes
- feat(ai): schema-constrained Gemini, delimiters + canary, rules-first routing, SECURITY.md, Dependabot
- feat(ui): DecisionPanel ("why this recommendation"), validated hooks, dark mode, a11y fixes
- fix(security), fix(ai), fix (review findings); test (coverage gate); feat(deploy) (Dockerfile, cloudbuild.yaml); docs (README, CI, LICENSE)

## Key decisions

- Deleted the stale local session branch so only `main` exists (remote only ever had `main`).
- postcss CVE fixed via npm `overrides` rather than a Next 16 major upgrade (deploy risk).
- Server re-derives decision-engine verdicts; never trusts client conclusions.
- Client validators use `zod/mini` (full zod added ~30 kB to first load).
- No `next/dynamic` for chat: 2 kB chunk, and lazy chunks were blocked by the nonce CSP.
- No extra Google service beyond Gemini + Cloud Run artefacts (Maps/Logging need keys/billing).
- No committed Playwright suite; real-browser checks run ad hoc.
- Fallback plans never cached; plan cache keyed on every prompt field + IST hour.

## Verification environment notes

- Open-Meteo and vercel.app are blocked by this sandbox's network: routes verified with mocked fetch, UI with stubbed APIs in Chromium.
- `docker build` verified via a scratch Dockerfile variant that only injects the sandbox CA/proxy; container ran as uid 1001, `/api/health` 200 on :8080.

## Left over / next steps

- README live-demo URL is a placeholder: add the Vercel production URL.
- Check the live Vercel deploy after this push (pages are now dynamic for the nonce CSP; `GEMINI_API_KEY` must be set there).
- Deferred minors: persona/category unions duplicated in `types.ts` and `schemas.ts`; no `server-only` guard; "Regenerate" returns the cached plan within the hour; grounding default peak (19–22) vs windows default (06–09); client decision clock refreshes only with AQI data.
