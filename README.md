# VayuGuide — Urban Air Quality & Winter Smog Assistant

> **Prompt Wars Virtual (Challenge 6: Urban Air Quality Assistant)**  
> **Chosen Vertical:** Multi-Persona Household & Community Urban Air Quality Advisor for Indian Cities

VayuGuide helps Indian families, commuters, senior citizens, students, and residential welfare associations (RWAs) navigate severe winter smog and urban air pollution. It combines **real-time India-wide air quality telemetry**, the **official Indian CPCB National AQI (NAQI) formula**, **deterministic health/emission impact math**, and **grounded Gemini 2.5 Flash recommendations** (with an automatic deterministic fallback engine).

---

## 1. Problem Statement Alignment

| Core Requirement                                                   | Implementation in VayuGuide                                                                                                                                                                                                                                                                  |
| :----------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Real-Time India-Wide AQI (Never Mocked / Never Invented by AI)** | `/api/geocode` & `/api/aqi` fetch live telemetry from keyless Open-Meteo APIs (`countryCode=IN` + browser GPS), compute official Indian CPCB NAQI (0–500) in `src/lib/aqi/cpcb.ts`, and display source + exact IST (`Asia/Kolkata`) timestamp.                                               |
| **Low-Emission Daily Routine (Morning / Afternoon / Evening)**     | Analyzes the live 24-hour PM2.5/AQI curve to pinpoint the **safest outdoor window** and **peak smog avoidance window**, advising commute swaps, trip-chaining, and N95/N99 mask thresholds.                                                                                                  |
| **Indoor Air Quality (IAQ) Hacks & Ventilation Advisor**           | Identifies exact **Safe Ventilation Windows** vs. **Keep-Sealed Windows**, paired with budget-tiered Indian home actions (HEPA CADR runtime, DIY Corsi-Rosenthal fan filter, wet-mopping vs. dry sweeping, kitchen chimney during tadka, door draft sealing, and zero indoor incense/coils). |
| **Sustainable Alternatives & Quantified Direct Impact**            | Deterministic math engine (`src/lib/impact/calculator.ts`) computes daily inhaled PM2.5 reduction (`µg/day` and `%`) plus weekly CO₂ (`kg/wk`) and tailpipe PM2.5 (`g/wk`) avoided, with a collapsible _"How we calculate impact"_ panel.                                                    |
| **Grounded GenAI + Resilient Fallback**                            | Server-side `@google/genai` (`gemini-2.5-flash`) with strict Zod schema validation, plus automatic deterministic fallback (`src/lib/ai/fallback.ts`) clearly badged as `Live AQI + Rule-Based Engine (Fallback)` when `GEMINI_API_KEY` is absent or rate-limited.                            |

---

## 2. System Architecture

```mermaid
flowchart TD
    UI["Next.js 15 Client Workspace (WCAG 2.1 AA)"] -->|"Debounced 300ms Search"| Geo["GET /api/geocode"]
    UI -->|"City Coordinates / GPS"| AQI["GET /api/aqi"]
    UI -->|"Live AQI + Persona Profile"| Rec["POST /api/recommendations"]
    UI -->|"Grounded Q&A + Live Context"| Chat["POST /api/chat"]

    Geo -->|"24h TTL Cache + HTTPS Allowlist"| OMGeo["Open-Meteo Geocoding API (IN)"]
    AQI -->|"10m TTL Cache + HTTPS Allowlist"| OMAqi["Open-Meteo Air Quality API"]
    AQI -->|"Pure TS Sub-Index Formula"| CPCB["CPCB NAQI & Window Analyzer"]

    Rec -->|"Rate Limit + 15m TTL Cache"| AIOrFallback{"GEMINI_API_KEY Available?"}
    Chat -->|"Rate Limit + Sanitized Input"| AIOrFallback
    AIOrFallback -->|"Yes"| Gemini["@google/genai (gemini-2.5-flash)"]
    AIOrFallback -->|"No / Timeout / Error"| Fallback["Deterministic Rule-Based Engine"]

    UI -->|"Pure TS Deterministic Math"| Impact["Direct Health & Emission Calculator"]
```

---

## 3. Live Data Sources & CPCB NAQI Formula

- **Geocoding:** `https://geocoding-api.open-meteo.com/v1/search` (`countryCode=IN`) plus browser `navigator.geolocation`.
- **Air Quality & 24h Forecast:** `https://air-quality-api.open-meteo.com/v1/air-quality` fetching `pm2_5`, `pm10`, `nitrogen_dioxide`, `sulphur_dioxide`, `carbon_monoxide`, `ozone`, `us_aqi`, and `european_aqi`.
- **Indian CPCB NAQI (`src/lib/aqi/cpcb.ts`):**
  - Converts Open-Meteo `carbon_monoxide` from `µg/m³` to `mg/m³` (`value / 1000`).
  - Computes linear sub-indices across official CPCB breakpoints for all 6 criteria pollutants (`Good`: 0–50, `Satisfactory`: 51–100, `Moderate`: 101–200, `Poor`: 201–300, `Very Poor`: 301–400, `Severe`: 401–500).
  - Selects `max(subIndices)` as the CPCB NAQI and identifies the dominant pollutant.

---

## 4. Prompt Engineering Flow: GenAI vs. Deterministic Logic

| Responsibility                                         | Handled By                                                                                 | Why                                                                                                                                                          |
| :----------------------------------------------------- | :----------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **AQI, Pollutant Sub-Indices & Time Windows**          | Deterministic TypeScript (`cpcb.ts`)                                                       | Eliminates hallucinated AQI numbers and guarantees exact CPCB breakpoints.                                                                                   |
| **Daily PM2.5 Inhalation & CO₂/Tailpipe Math**         | Deterministic TypeScript (`calculator.ts`)                                                 | Transparent, reproducible equations with auditable assumptions.                                                                                              |
| **Structured Routine, IAQ Hacks & Conversational Q&A** | Server-side `gemini-2.5-flash` (with Zod validation) + Rule-Based Fallback (`fallback.ts`) | Synthesizes nuanced Indian household/commute guidance grounded strictly in live telemetry JSON, with zero-crash fallback if API quota or key is unavailable. |

---

## 5. Sample Evaluator Inputs (1-Click Presets)

The top bar includes 4 ready-to-test evaluator presets:

1. **Delhi Winter Smog — Family with 2 Young Kids** (`New Delhi, Delhi` · `Car 14 km` · `HEPA Purifier` · `Elderly/Child sensitivity`)
2. **Mumbai — Daily Office Commuter (18 km Petrol Car)** (`Mumbai, Maharashtra` · `Car 18 km` · `No Purifier`)
3. **Kolkata — Senior Citizen with Asthma Sensitivity** (`Kolkata, West Bengal` · `WFH 2 km` · `DIY/Exhaust` · `Asthma/Allergy`)
4. **Bengaluru — College Student & Evening Runner** (`Bengaluru, Karnataka` · `Two-Wheeler 10 km` · `No Purifier`)

---

## 6. Impact Calculation Assumptions

- **Breathing Volume:** `16 m³/day` standard household (`18 m³/day` for active outdoor student/runner), weighted `1.15x` for respiratory sensitivity (`Asthma/Allergy` or `Elderly/Young Child`).
- **Indoor Infiltration Factors:** Baseline `0.68` (no purifier), `0.54` (DIY/exhaust), `0.38` (HEPA); optimized `0.44` / `0.32` / `0.20` with closed-peak sealing and wet-mopping.
- **Mask Filtration:** `90%` when CPCB AQI > 300 (N95/N99), `85%` when AQI > 150 (N95), `50%` when AQI > 100.
- **India Urban Fleet Emission Factors:** Car `170 g CO₂/km` (`0.045 g PM2.5/km`), Auto/Cab `115 g CO₂/km` (`0.030 g PM2.5/km`), Two-Wheeler `55 g CO₂/km` (`0.025 g PM2.5/km`), Metro/Bus `28 g CO₂/km` (`0.006 g PM2.5/km`).

---

## 7. Security, Efficiency & Accessibility Highlights

- **Security:** Server-only `GEMINI_API_KEY` (`src/lib/env.ts`), Zod validation on every API route, sliding-window rate limiting (`429` + `Retry-After`) on `/api/recommendations` and `/api/chat`, strict HTTPS Open-Meteo allowlist (`assertSafeUpstreamUrl`), `AbortSignal.timeout(8000)`, control-character stripping (`sanitizeUserText`), zero `dangerouslySetInnerHTML`, and strict CSP/security headers in `next.config.ts`.
- **Efficiency:** Bounded in-memory `TTLCache` (24h geocode, 10m AQI, 15m recommendations) with `X-Cache: HIT | MISS` headers, 300ms debounced city search with `AbortController`, and lightweight inline SVG charting.
- **Accessibility (WCAG 2.1 AA):** Skip-to-content link, single `<h1>`, semantic landmarks (`header`, `nav`, `main`, `section`, `footer`), explicit `<label htmlFor>`, `aria-live="polite"` regions, `role="alert"` error banners, `prefers-reduced-motion` support, color-blind safe AQI badges (color + icon + numeric AQI + category label), and `vitest-axe` zero-violation verification.

---

## 8. Local Setup & Deployment

### Local Development

```bash
cp .env.example .env.local
# Optional: set GEMINI_API_KEY in .env.local (leave blank to test fallback mode)
npm install
npm run dev
```

### Verification Suite

```bash
npm run check           # Runs typecheck, lint, test, and production build
npm run test:coverage   # Runs Vitest with V8 coverage report
```

### Deploy to Vercel or Google Cloud Run

1. **Vercel:** Import the GitHub repository (`main` branch), add `GEMINI_API_KEY` in **Project Settings → Environment Variables**, and deploy.
2. **Google Cloud Run:** Build with Next.js (`npm run build && npm run start` on `PORT=8080`) and configure `GEMINI_API_KEY` as a secret/environment variable in Cloud Run.
