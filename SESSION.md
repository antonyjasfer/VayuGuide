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

---

# Final-attempt run (2026-11-29) — target: Code Quality 97+, Security 100, Accessibility 100

Last scores: CQ 89 · Security 99 · Efficiency 100 · Testing 100 · A11y 99 · Problem Alignment 100 (total 97.06; need > 97.78).

## BEFORE (commit 468e029)

- `npm ci` OK · `npm run check` PASS (tsc, eslint 0 warnings, prettier, tests, build)
- Tests 300/300 in 37 files · coverage stmts 98.67 / branches 94.39 / funcs 97.05 / lines 98.67
- `npm audit --omit=dev`: 0 vulnerabilities

## Phase 1 audit — measured metrics (ESLint complexity / sonarjs cognitive / max-lines-per-function)

| file                                   | lines | longest fn (lines) | max cyclomatic | max cognitive | issues                                                                                     |
| -------------------------------------- | ----- | ------------------ | -------------- | ------------- | ------------------------------------------------------------------------------------------ |
| src/lib/domain/advisor.ts              | 333   | 176                | 25             | 25            | persona if-chain (6 branches), nested ternaries on purifier/commute, chat intent OR-chains |
| src/lib/domain/decisions.ts            | 339   | 120                | 21             | 24            | `evaluateDecisions` does all 8 rules inline                                                |
| src/components/AdvisoryTabs.tsx        | 302   | 261                | 14             | 11            | 3 panels inline, nested icon ternary, key if-chain                                         |
| src/components/LocationSelector.tsx    | 230   | 195                | 7              | 8             | search fetch + debounce + GPS + presets in one component                                   |
| src/components/AiChatPanel.tsx         | 218   | 172                | 9              | 5             | fetching/state/rendering mixed                                                             |
| src/components/AqiHourlyChart.tsx      | 162   | 141                | 6              | 1             | geometry maths inside JSX component                                                        |
| src/components/AqiOverview.tsx         | 153   | 125                | 11             | 12            | nested states in one render                                                                |
| src/lib/services/openMeteo.ts          | 239   | 35                 | 13             | 2             | repetitive `??` reading per pollutant                                                      |
| src/components/PersonaConfigurator.tsx | 207   | 89                 | 5              | 4             | distance field logic inline                                                                |
| src/app/page.tsx                       | 85    | 77                 | 1              | 0             | repeated nav-link markup                                                                   |
| src/components/ImpactBreakdown.tsx     | 86    | 72                 | 2              | 1             | long render                                                                                |
| src/components/VayuGuideWorkspace.tsx  | 110   | 69                 | 4              | 3             | —                                                                                          |
| src/components/DecisionPanel.tsx       | 134   | 67                 | 5              | 6             | —                                                                                          |
| src/lib/domain/impact.ts               | 226   | 51                 | 6              | 5             | `calculateDirectImpact` slightly long                                                      |
| src/lib/services/gemini.ts             | 319   | 41                 | 10             | 6             | bare catches, no operator signal                                                           |
| all other src files                    | ≤ 123 | ≤ 44               | ≤ 9            | ≤ 8           | —                                                                                          |

Stricter lint probe (complexity 10, max-lines-per-function 50, max-depth 3, sonarjs recommended, import/order,
explicit-module-boundary-types, no-magic-numbers): 94 magic numbers, 32 import-order, 17 nested conditionals,
15 long functions, 11 missing boundary types, 7 complexity, 3 cognitive, + a few sonarjs regex/protocol notes.

## Phase 1 — ranked findings (6 audit agents + metrics), highest expected Code Quality impact first

| #   | Finding                                                 | Evidence                                                                                                                                                                                                              | Planned fix                                                                                                                                                                     | Impact |
| --- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 1   | Complexity hotspots in domain logic                     | advisor.ts CC 25 / cognitive 25 / 176-line fn; decisions.ts CC 21 / cognitive 24 / 120-line fn; nested ternaries on purifier/commute; persona if-chain                                                                | Typed lookup maps (persona → guidance, purifier → hack, commute → swap, chat intents → keyword table); one function per decision rule, same order and logic                     | H      |
| 2   | Oversized components mixing fetch/state/render          | AdvisoryTabs 302 lines (261-line component), LocationSelector 230, AiChatPanel 218, AqiHourlyChart 162, AqiOverview 153 (CC 11), page.tsx repeated nav markup                                                         | Extract `useCitySearch`, `useChatSession`, `buildChartGeometry`; split panels/sub-components; nav-link table                                                                    | H      |
| 3   | Enum unions defined 2–3 times                           | PersonaId, CommuteMode, PurifierStatus, Sensitivity, Language, CpcbCategory, PollutantId, Engine, period, budgetTier in types.ts + schemas.ts + client/responseSchemas.ts; server response schemas unused for parsing | One `as const` tuple per union in the domain layer; types derived from tuples; both zod builds consume them                                                                     | H      |
| 4   | Lint rules don't enforce the quality bar                | no complexity / max-lines / max-depth / cognitive / import-order / boundary-type rules                                                                                                                                | Add complexity ≤ 10, max-lines-per-function 50, max-depth 3, sonarjs cognitive ≤ 15 (+ selected sonarjs rules), import/order, explicit-module-boundary-types; fix to 0 warnings | H      |
| 5   | Duplicated thresholds / magic numbers                   | N95 threshold 150 ×3, AQI 200 ×3, 100, distance cap 120 vs 150, chat limit 400 vs 500, error texts hard-code "1-500"/"2-80", budget tier string ×5, default model string ×2                                           | Move to `constants.ts` / shared tuples                                                                                                                                          | M–H    |
| 6   | Silent failures, inconsistent error mapping             | bare catches in gemini.ts & routes; non-upstream bugs reported as 502; no operator signal (console banned)                                                                                                            | `lib/log.ts` structured logger (single lint exception); typed route error mapper; ErrorBoundary `componentDidCatch`                                                             | M      |
| 7   | Stale / missing TSDoc                                   | gemini.ts step order wrong; ttlCache says "oldest" (is LRU); impact.ts "negligible" (is 10%); naqi mask copy "(>200)" contradicts mask rule; types.ts & schemas.ts exports undocumented                               | Correct and add TSDoc                                                                                                                                                           | M      |
| 8   | Missing explicit return types / style inconsistency     | 9 exported components + page/layout lack return types; ErrorBoundary default React import; mixed relative vs `@/` imports                                                                                             | `JSX.Element` return types; named imports; consistent alias                                                                                                                     | M      |
| 9   | Test layout doesn't mirror src; review-round file names | tests/code-review-fixes, ts-review-fixes, security-fixes at root                                                                                                                                                      | Move tests into `tests/` paths mirroring `src/`, named by module; keep every assertion                                                                                          | M      |
| 10  | Needlessly exported internals                           | parseDistanceKm, assertAllowedUpstream, POLLUTANTS, 11 sub-schemas                                                                                                                                                    | Un-export                                                                                                                                                                       | L      |
| 11  | Type tightening                                         | no `readonly` in types.ts; `jsonError(status: number)`                                                                                                                                                                | readonly fields; HTTP error status union                                                                                                                                        | L      |
| 12  | `eslint-config-next` 15 with `next` 16                  | package.json                                                                                                                                                                                                          | Align to 16 if the flat config works                                                                                                                                            | L      |

Out of scope (would change API contracts / wire format — hard rule 2): discriminated no-data union, dropping
`dominantPollutant` label, nested forecast object in the request schema, health-endpoint fallback counters.

## Final attempt — AFTER (2026-11-29)

| Metric                           | Before                        | After                                                                             |
| -------------------------------- | ----------------------------- | --------------------------------------------------------------------------------- |
| Tests                            | 300 / 37 files                | 333 / 42 files                                                                    |
| Coverage (stmt/branch/func/line) | 98.67 / 94.39 / 97.05 / 98.67 | 98.72 / 95.12 / 97.29 / 98.72                                                     |
| ESLint (`--max-warnings 0`)      | 0 (basic rules)               | 0 with complexity/cognitive/depth/size/return-type rules at **error**, 0 disables |
| `npm audit --omit=dev`           | 0                             | 0                                                                                 |
| Branches                         | main                          | main only                                                                         |
| Repo size                        | ~3.4 MiB                      | ~3.4 MiB; 0 node_modules/.next/coverage/.env files tracked                        |

Commits (main): 0ae4d3e findings doc · 58aee91 domain rule tables/enums/constants/TSDoc · 1271f10 UI split + lint at error · b6fe133 logger + 500/502 mapping · 4031e6f tests mirror src · 75517a1 readonly types · 509b68c README tree · 70be731 security.txt + server/client boundary test · 71341da a11y fixes · (this) chip-clears-input regression fix + README metrics.

Decisions:

- Finding 12 (eslint-config-next 16): attempted; flat-config switch worked but new React Compiler rules (`react-hooks/set-state-in-effect`) flag 2 errors in data-fetching hooks → reverted per instruction.
- `server-only` package not added (would be a runtime dep); enforced by a boundary test instead.
- /api/health `aiMode` field left unchanged (API shape).
- A11y reviewer finding "search result count not announced" was incorrect (`searchMessageFor` already announces it); only the redundant landmark was removed.
- Code review: no blocking findings; one behaviour drift (chip ask no longer cleared typed text) fixed with a regression test.

Next: user to confirm the Vercel deploy (`/api/health`, home page) — the sandbox cannot reach vercel.app.
