# VayuGuide — Urban Air Quality & Winter Smog Assistant for Indian Cities

[![CI](https://github.com/antonyjasfer/VayuGuide/actions/workflows/ci.yml/badge.svg)](https://github.com/antonyjasfer/VayuGuide/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Live demo:** [vagu-rosy.vercel.app](https://vagu-rosy.vercel.app/) · Prompt Wars Virtual Challenge 6 entry

VayuGuide turns live air-quality data into a decision for one specific household: _should
**this** family, commuter, senior, student or outdoor worker go out **right now**, what mask do
they need, when should they open the windows, and what can they change this week?_ Every
answer shows the rule and the live number behind it.

---

## 1. Chosen vertical & problem

**Vertical:** urban health / environment for Indian cities in winter-smog season.

Indian AQI apps show a number and a colour. People still have to work out what it means for
a child with asthma at 5 PM or a delivery rider on a 60 km shift. VayuGuide:

- converts Open-Meteo pollutant readings into the official **Indian CPCB NAQI** (not US AQI);
- runs an explicit **decision engine** over persona × sensitivity × live AQI × current IST
  hour × the 6-hour forecast trend;
- produces a Morning/Afternoon/Evening routine, budget-tiered indoor-air hacks and commute
  swaps (Gemini, grounded in the decision engine, or the deterministic rule engine);
- quantifies the daily inhaled-PM2.5 reduction and weekly CO₂ savings with visible maths;
- answers follow-up questions in a grounded chat (English or Hindi/Hinglish).

## 2. Approach & decision logic

```mermaid
flowchart LR
  U[Persona, sensitivity,<br/>commute, purifier, language] --> D
  OM[Open-Meteo hourly pollutants] --> N[CPCB NAQI + 24 h windows]
  N --> D{Decision engine<br/>8 explicit rules}
  T[Current IST hour] --> D
  D -->|verdict + fired rules| UI[Right-now panel:<br/>why this recommendation]
  D -->|binding grounding| G{AQI ≤ 50 or simple question?}
  G -->|yes| R[Rule answer, Gemini skipped]
  G -->|no| GM[Gemini 2.5 Flash<br/>schema-constrained JSON]
  GM -->|invalid / timeout / leak| FB[Deterministic fallback]
  GM --> P[Plan + chat]
  R --> P
  FB --> P
```

| Rule id           | Fires when                                                        | Effect                                                                                      |
| ----------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `base-aqi`        | always                                                            | Verdict from CPCB band: ≤100 go, ≤200 caution, ≤300 limit, >300 avoid                       |
| `sensitive-group` | senior/family persona or asthma/elderly-child sensitivity         | Thresholds shift one band stricter (≤50/≤100/≤200)                                          |
| `exertion`        | student/athlete and AQI > 100                                     | One level stricter (6–10× breathing volume)                                                 |
| `time-of-day`     | current IST hour is inside today's peak-smog / safest window      | One level stricter / one level lighter (never “go” above AQI 100)                           |
| `outdoor-worker`  | outdoor-worker persona and AQI > 100                              | “Avoid” becomes “limit” plus hourly breaks and N95/N99, because the shift cannot be skipped |
| `forecast-trend`  | next-6 h AQI rises / falls by ≥ 20                                | “Finish outdoor tasks now” / “postpone to the safest window”                                |
| `mask-level`      | always                                                            | none → surgical → N95 → N99 by AQI and sensitivity                                          |
| `ventilation-now` | current hour inside the cleanest 2-hour slot and PM2.5 < 90 µg/m³ | “Open windows now”, otherwise when to purge                                                 |

The browser evaluates these rules for the panel. The server **re-derives** them from the
validated request before prompting Gemini, so a client can never inject its own conclusions.

### Who decides what

| Responsibility                               | Handled by                                                    | Why                                                                   |
| -------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------- |
| NAQI sub-indices, category, forecast windows | `src/lib/domain/naqi.ts`, `windows.ts`                        | Exact CPCB breakpoints; no model can alter the numbers                |
| Verdict, mask, ventilation, trend            | `src/lib/domain/decisions.ts`                                 | Deterministic, testable, explained rule by rule                       |
| Inhaled-PM2.5 & CO₂ impact                   | `src/lib/domain/impact.ts`                                    | Reproducible equations; assumptions shown in the UI                   |
| Routine, hacks, swaps, free-form Q&A         | `src/lib/services/gemini.ts` (+ `domain/advisor.ts` fallback) | Natural, culturally specific guidance, constrained by the rules above |

## 3. How it works

```
src/
  app/                   Thin route handlers (validate → rate-limit → call service → respond)
    api/aqi | geocode | recommendations | chat | health
  proxy.ts               Per-request nonce CSP (Next 16 proxy)
  components/            Containers (DecisionPanel, AqiOverview, AdvisoryTabs, AiChatPanel, …)
    advisory/ chart/ chat/ location/ overview/ layout/   Focused presentational parts
  hooks/                 useWorkspace, useLiveAqi, useAdvisoryPlan, useChatSession,
                         useCitySearch, useGeolocation (abortable, response-validated)
  lib/
    constants.ts         Every threshold, TTL, limit and timeout in one place
    log.ts               Structured JSON logger (whitelisted fields; no keys, prompts, user text or IPs)
    domain/              Pure logic: naqi, windows, time, decisions (ordered rule table), impact,
      advisor/           plan, morning, chat (rule-based fallback engine)
    services/            http (allowlist/timeout/dedupe), openMeteo, gemini, prompts, grounding, advisory
    http/                Body-size-limited JSON; 4xx / 500 (own bug) / 502·504 (upstream) mapping
    client/              Typed fetch wrapper, zod/mini response schemas, chart geometry
tests/                   Mirrors src/: lib/, app/api/, components/ (+ golden-output digests)
```

**Presets (1 click):** Delhi family with young kids · Mumbai car commuter · Kolkata senior
with asthma · Bengaluru student runner · Hyderabad two-wheeler delivery rider (outdoor worker).

## 4. Assumptions

- Open-Meteo modelled concentrations stand in for station readings; CO is converted µg/m³ → mg/m³ for CPCB.
- Breathing volume 16 m³/day (18 for students and outdoor workers); 2 h outdoors (1 h WFH, 2.5 h students, 8 h outdoor workers); ×1.15 weighting for sensitive groups.
- Indoor/outdoor infiltration: 0.68 / 0.54 / 0.38 baseline (none / DIY / HEPA) → 0.44 / 0.32 / 0.20 after sealing, wet-mopping and filtration.
- Mask filtration: 90 % above AQI 300, 85 % above 150, 50 % above 100.
- Fleet emission factors (g CO₂/km): car 170, auto/cab 115, two-wheeler 55, Metro/bus 28.
- Service area is India (requests outside lat 6–38 °N, lon 68–98 °E are rejected).
- Guidance supports healthy routines and does not replace medical care.

## 5. Quality summary (measured, not claimed)

| Area              | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Testing**       | 333 Vitest tests in 42 files (unit, golden-output digests pinning every advisor/decision combination, route integration with mocked network, component + vitest-axe). Coverage over all of `src`: **98.72 % statements, 95.12 % branches, 97.29 % functions, 98.72 % lines**; the run fails below 90 % on any metric.                                                                                                                                                                                                                                                                                                                                                                                           |
| **Security**      | Nonce CSP with `strict-dynamic` (no `unsafe-eval` in production), HSTS, COOP/CORP, `frame-ancestors 'none'`; Zod on every input and every API response; 16 KB body cap; same-origin POSTs; per-IP rate limits on every data route keyed on unspoofable headers; SSRF allowlist with timeouts and no redirects; prompt-injection delimiters, canary and schema validation; generic 500 bodies for internal errors (502/504 only for upstream failures) with structured logs that never record keys, prompts, user text or IPs; a test fails the build if any client module imports server code; RFC 9116 `/.well-known/security.txt`; `npm audit --omit=dev`: 0 vulnerabilities. See [SECURITY.md](SECURITY.md). |
| **Accessibility** | WCAG 2.2 AA: axe clean in jsdom for loading, error, results and chat states, **and** in real Chromium in light and dark colour schemes (including contrast); no horizontal scroll at 320 px or at 200 % zoom; visible focus ring on every tab stop; form-field borders ≥ 3:1; errors announced and linked with `aria-invalid`/`aria-describedby`; keyboard-scrollable data table; skip link, landmarks, ARIA tabs pattern, `role="log"` chat, status announcements, chart data-table alternative; AQI status always icon + text + number; `prefers-reduced-motion` and `prefers-color-scheme` honoured.                                                                                                         |
| **Efficiency**    | 10-min AQI / 24-h geocode / 15-min plan caches, in-flight request dedupe, CDN `Cache-Control` on GETs; Gemini skipped when rules suffice; `thinkingBudget: 0`, bounded `maxOutputTokens`, structured output; 130 kB first-load JS; plan requests debounced (400 ms); standalone server output.                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Code quality**  | TypeScript `strict` + `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes`; no `any`, non-null `!` or ts-ignore (lint-enforced); `readonly` domain models and single-source enum tuples shared by both Zod builds; TSDoc on every export; ESLint `--max-warnings 0` with complexity ≤ 10, cognitive complexity ≤ 15, depth ≤ 3, ≤ 50 lines per function and explicit return types enforced as errors on `src` (0 disables); Prettier check in CI.                                                                                                                                                                                                                                                          |

## 6. Setup

```bash
npm ci
cp .env.example .env.local   # optional: add GEMINI_API_KEY; without it the rule engine answers
npm run dev                  # http://localhost:3000
npm run check                # typecheck → lint → format → tests + coverage gate → build
```

| Variable             | Required | Purpose                                                                                           |
| -------------------- | -------- | ------------------------------------------------------------------------------------------------- |
| `GEMINI_API_KEY`     | no       | Enables Gemini 2.5 Flash (server-side only)                                                       |
| `GEMINI_MODEL`       | no       | Model override (default `gemini-2.5-flash`)                                                       |
| `AI_BASE_URL`        | no       | HTTPS OpenAI-compatible gateway instead of the Google SDK (JSON mode; output still Zod-validated) |
| `TRUSTED_PROXY_HOPS` | no       | Proxies appending to X-Forwarded-For (default 1; Vercel auto-detected)                            |

### AI provider

By default the server calls Gemini through Google's official `@google/genai` SDK with a
Google AI Studio key (`GEMINI_API_KEY`): schema-constrained JSON, `thinkingBudget: 0`, bounded
tokens and an abort timeout. Setting `AI_BASE_URL` (+ `GEMINI_MODEL`) routes the same prompts to
any HTTPS OpenAI-compatible gateway instead; the engine badge and `/api/health` always report the
model actually in use, and every reply is Zod-validated with the rule engine as fallback.

## 7. Deploy

**Vercel:** import the repository, add `GEMINI_API_KEY` as an environment variable, deploy.

**Google Cloud Run:** the multi-stage [`Dockerfile`](Dockerfile) builds the standalone server and
runs it as a non-root user on port 8080.

```bash
gcloud builds submit --config cloudbuild.yaml
```

[`cloudbuild.yaml`](cloudbuild.yaml) builds, pushes to Artifact Registry and deploys to Cloud Run
with `GEMINI_API_KEY` taken from Secret Manager.

## License

[MIT](LICENSE)
