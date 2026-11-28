# VayuGuide Score-Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline, no subagent branches — user directive) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Close every gap the Prompt Wars rubric (Code Quality, Security, Efficiency, Testing, Accessibility, Problem Alignment) would penalise, without breaking the live Vercel deploy.

**Architecture:** Layered: `src/lib/domain` (pure NAQI math, windows, impact, decision rules, rule-based advisor), `src/lib/services` (Open-Meteo + Gemini clients with timeout/allowlist/dedupe/cache), `src/lib/http` (body-size-limited JSON, rate-limit + error helpers), thin `src/app/api/*/route.ts`, client components in `src/components`. A new explicit decision engine turns persona × AQI × IST hour × forecast trend into a verdict plus the fired rules, shown in the UI as "Why this recommendation" and fed to Gemini as grounding.

**Tech Stack:** Next.js 15 App Router, TypeScript strict, Zod 4, @google/genai, Vitest + Testing Library + vitest-axe, Tailwind v4.

**Spec:** the user's phase brief in this session (Phases 0–8, hard rules, final verification), summarised in `SESSION.md`.

## Gap list (scored against the rubric)

| Area              | Gap found in baseline                                                                                                                                                                                              | Fix (task)                                                                                                            |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| Problem alignment | Advice ignores time of day and forecast trend; no "why"; no outdoor-worker persona; rule logic implicit in prose                                                                                                   | Decision engine + UI panel + Gemini grounding (T3, T6, T7)                                                            |
| Code quality      | Flat `lib/aqi`, `lib/ai`; fetch logic inside routes; magic numbers; 10+ `!` assertions; `as` casts on form values; Prettier dirty (17 files); no `format:check`                                                    | Layering, constants, remove `!`/casts, Prettier (T2, T4)                                                              |
| Security          | CSP has `'unsafe-inline'` scripts; no HSTS/COOP; no body-size limit; geocode/aqi not rate limited; Gemini SDK call has no timeout; user text not delimited; `zod` + `postcss` high CVEs; no SECURITY.md/dependabot | Nonce CSP middleware, headers, body limit, limits on all routes, timeouts, delimiters, dep upgrades (T1, T5, T6, T11) |
| Testing           | Branch coverage 78.6 %; components not in coverage; no thresholds; no breakpoint-boundary tests; no timeout / injection / 413 tests                                                                                | T2, T3, T5, T6, T9                                                                                                    |
| Accessibility     | No dark mode; tab panels missing for inactive tabs (dangling `aria-controls`); focus lost after picking a search result; chart has no text alternative for the data; chat log not `role="log"`                     | T8                                                                                                                    |
| Efficiency        | No in-flight dedupe; Gemini uses thinking tokens and no `maxOutputTokens` on advisory; chat panel not code-split; no standalone output / container                                                                 | T4, T6, T10                                                                                                           |

## Global Constraints

- Commit only on `main`; no branches, worktrees or tags. Push to `origin main` after each phase.
- Repo < 10 MB; never commit `node_modules`, `.next`, `coverage`, `.env`, build output, images > 100 KB.
- No secrets in git; `GEMINI_API_KEY` only via env.
- Existing env contract (`GEMINI_API_KEY`, `GEMINI_MODEL`, `AI_BASE_URL`) keeps working; fallback works with no key.
- `npm run check` = typecheck → lint (`--max-warnings 0`) → format:check → test:coverage → build.
- Coverage thresholds ≥ 90 % lines/branches/functions/statements over `src/**` (excluding type-only files and `app/layout.tsx`).
- `npm audit --omit=dev`: 0 high/critical.

## Review Focus

1. Open-Meteo returns all-null hourly arrays or < 3 points → windows/decisions still return sensible defaults (test in T3).
2. Gemini returns valid JSON that violates the plan schema, or hangs → fallback within timeout (test in T6).
3. Prompt-injection text in chat ("ignore previous instructions…", fake `</user_question>` tags) → stays inside the delimiter, never alters system rules (test in T6).
4. Oversized request body (> 16 KB) or wrong content type → 413/415 with generic message, no stack (test in T5).
5. Selecting a search suggestion removes the focused button → focus returns to the search input (test in T8).

---

### Task 1: Baseline, deps and tooling

**Files:** `package.json`, `.prettierignore`, `SESSION.md`

- [ ] Upgrade `zod` to ^4.6.7; add `"overrides": { "postcss": "^8.5.34" }` (Next 15 pins vulnerable postcss 8.4.31).
- [ ] Scripts: `format:check` = `prettier --check .`; `check` = `typecheck && lint && format:check && test:coverage && build`.
- [ ] Verify: `npm audit --omit=dev` → 0 high/critical; full suite green.

### Task 2: Shared constants + domain layer

**Files:** Create `src/lib/constants.ts`, `src/lib/domain/{naqi,windows,impact,time,types}.ts`; delete `src/lib/aqi/*`, `src/lib/impact/*`.
**Produces:** `calculateSubIndex(p, c): number`, `getCategoryMetadata(aqi)`, `computeCpcbNaqi(readings)`, `analyzeHourlyWindows(hourly): DailyWindows` (each `TimeWindow` gains `startHourIst`, `endHourIst`), `calculateDirectImpact(aqi, profile)`, `formatIstTimestamp(date)`, `getIstHourInfo(iso)`.

- [ ] Constants: `UPSTREAM_TIMEOUT_MS=8000`, `GEMINI_TIMEOUT_MS=20000`, cache TTLs, rate limits, `MAX_JSON_BODY_BYTES=16384`, AQI thresholds, breathing/infiltration factors.
- [ ] Remove every non-null `!`; tsconfig adds `exactOptionalPropertyTypes`, `noImplicitReturns`, `noUnusedLocals`, `noUnusedParameters`.
- [ ] Tests: every breakpoint edge (`bLo`, `bHi`, `bHi + ε`) of all 6 pollutants maps to the CPCB sub-index; category boundaries 50/51, 100/101, 200/201, 300/301, 400/401.

### Task 3: Decision engine (problem alignment core)

**Files:** Create `src/lib/domain/decisions.ts`, `tests/decisions.test.ts`; add persona `outdoor_worker` to `PersonaId`, schemas, configurator, advisor.
**Produces:**

```ts
type Verdict = "go" | "caution" | "limit" | "avoid";
type MaskLevel = "none" | "surgical" | "n95" | "n99";
interface FiredRule {
  id: RuleId;
  title: string;
  detail: string;
  evidence: string;
}
interface DecisionResult {
  outdoorVerdict: Verdict;
  maskLevel: MaskLevel;
  ventilateNow: boolean;
  isSensitive: boolean;
  trend: Trend;
  headline: string;
  rules: FiredRule[];
}
function buildDecisionContext(aqi: AqiSnapshot, profile: UserProfile, now?: Date): DecisionContext;
function evaluateDecisions(ctx: DecisionContext): DecisionResult;
```

Rule ids: `base-aqi`, `sensitive-group` (senior/family/asthma/elderly_child → thresholds shift down one band), `exertion` (student → one level stricter), `outdoor-worker` (never "avoid"; "limit" + N95 + breaks), `time-of-day` (current IST hour inside peak window → one level stricter; inside safest window → one level lighter, never below base for sensitive), `forecast-trend` (max of next 6 h − now ≥ 20 → rising; ≤ −20 → falling), `mask-level`, `ventilation-now`.

- [ ] Tests: each rule fires / doesn't fire at its threshold; verdict ordering; empty hourly.

### Task 4: Services layer

**Files:** Create `src/lib/services/{http,openMeteo,gemini,prompts}.ts`, `src/lib/domain/advisor.ts` (ex-`ai/fallback.ts`), `src/lib/schemas.ts` (ex-`ai/schemas.ts`).

- [ ] `fetchJson(url, schema, { timeoutMs })` with host allowlist + AbortController; `dedupeInFlight(key, fn)`.
- [ ] `getAqiSnapshot(query)` and `searchIndianCities(q)` own caching + dedupe; routes only parse and respond.

### Task 5: HTTP hardening

**Files:** Create `src/lib/http/{body,responses}.ts`, `src/middleware.ts`; modify `next.config.ts`, all routes.

- [ ] `readJsonBody(req, maxBytes)` → `{ ok: true, data } | { ok: false, response }` (400/413/415).
- [ ] Rate limit all data routes; generic error JSON; `Cache-Control` on GETs.
- [ ] Middleware nonce CSP (`script-src 'self' 'nonce-…' 'strict-dynamic'`, no `unsafe-eval` outside dev) + HSTS, nosniff, Referrer-Policy, Permissions-Policy, X-Frame-Options DENY, `frame-ancestors 'none'`, COOP/CORP same-origin.
- [ ] Tests: 413 on 20 KB body, 415 on wrong content type, 429 per route, middleware sets nonce + headers.

### Task 6: Gemini hardening

- [ ] `responseJsonSchema` from `z.toJSONSchema(advisoryPlanSchema)`, `maxOutputTokens`, `thinkingBudget: 0`, `abortSignal` timeout.
- [ ] User text wrapped in `<user_question>` after stripping `<`/`>`; system prompt says tag content is data only. Output schema-validated; failure → fallback.
- [ ] Skip Gemini when rules suffice: chat intents `safe-now`/`mask` answered by decision engine (`engine: "rules"`); recommendations at AQI ≤ 50 use the deterministic plan.
- [ ] Tests: injection string, malformed JSON, schema-invalid JSON, timeout/reject, rules-skip (`generateContent` not called).

### Task 7: UI — "Why this recommendation"

**Files:** Create `src/components/DecisionPanel.tsx`, `src/lib/client/api.ts` (typed fetch, zod-validated responses).

- [ ] Panel shows verdict (icon + text + colour), mask level, ventilate-now, each fired rule with its evidence.

### Task 8: Accessibility

- [ ] Dark mode by palette remap in `globals.css`; chart uses `currentColor` and has a data-table alternative.
- [ ] All tab panels rendered (`hidden`), chat log `role="log"`, focus returns to search input, status announcer for AQI updates.
- [ ] Axe tests for loading/error/empty/results/chat states; real-browser axe (Playwright, nothing committed) for contrast in light + dark and 320 px reflow.

### Task 9: Coverage ≥ 90 %

- [ ] `vitest.config.ts` include `src/**/*.{ts,tsx}`, thresholds 90 × 4; component + route tests until met.

### Task 10: Efficiency + deploy

- [ ] `output: "standalone"`, `next/dynamic` for `AiChatPanel`; Dockerfile (multi-stage, non-root, PORT 8080), `.dockerignore`, `cloudbuild.yaml`; `docker build .` passes.

### Task 11: CI, docs, review

- [ ] `.github/workflows/ci.yml`, `.github/dependabot.yml`, `SECURITY.md`, `LICENSE` (MIT), README with real coverage numbers + mermaid.
- [ ] Reviews: code-reviewer, security-reviewer, a11y-architect, typescript-reviewer; fix valid findings. Final verification; SESSION.md.
