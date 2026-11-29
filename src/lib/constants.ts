/**
 * Shared tunable numbers used across VayuGuide (module-specific model coefficients live next to
 * the model that uses them, e.g. emission factors in `domain/impact.ts`).
 * Grouped by concern so every threshold has a name and a reason.
 */

/** Indian CPCB NAQI category upper bounds (inclusive). */
export const AQI_BAND = {
  GOOD_MAX: 50,
  SATISFACTORY_MAX: 100,
  MODERATE_MAX: 200,
  POOR_MAX: 300,
  VERY_POOR_MAX: 400,
  SCALE_MAX: 500,
} as const;

/** Thresholds used by the rule-based advice copy and the decision engine. */
export const ADVICE_THRESHOLDS = {
  /** Above this AQI the advice switches to "high smog" wording (CPCB Poor and worse). */
  HIGH_SMOG_AQI: AQI_BAND.MODERATE_MAX,
  /** Above this AQI an N95 is advised for everyone (above SATISFACTORY_MAX for sensitive groups). */
  N95_GENERAL_AQI: 150,
  /** Highest AQI at which light outdoor play is still suggested by the rule-based chat. */
  SAFE_PLAY_MAX_AQI: 150,
} as const;

/** Outbound network limits. */
export const NETWORK = {
  UPSTREAM_TIMEOUT_MS: 8_000,
  GEMINI_TIMEOUT_MS: 20_000,
  GATEWAY_TIMEOUT_MS: 25_000,
  MAX_JSON_BODY_BYTES: 16_384,
} as const;

/** Upstream hosts the server is allowed to call (SSRF allowlist). */
export const ALLOWED_UPSTREAM_HOSTS: ReadonlySet<string> = new Set([
  "geocoding-api.open-meteo.com",
  "air-quality-api.open-meteo.com",
]);

/** Service area: India's bounding box (incl. Andaman & Nicobar and Lakshadweep). */
export const INDIA_BOUNDS = { LAT_MIN: 6, LAT_MAX: 38, LON_MIN: 68, LON_MAX: 98 } as const;

/** In-memory cache sizing. */
export const CACHE = {
  AQI_TTL_MS: 10 * 60 * 1000,
  AQI_MAX_ENTRIES: 250,
  GEOCODE_TTL_MS: 24 * 60 * 60 * 1000,
  GEOCODE_MAX_ENTRIES: 250,
  ADVISORY_TTL_MS: 15 * 60 * 1000,
  ADVISORY_MAX_ENTRIES: 200,
  /** Coordinates are rounded to this many decimals for AQI cache keys (~1.1 km). */
  COORD_KEY_DECIMALS: 2,
} as const;

/** Client-side debounce delays. */
export const TIMING = {
  /** Wait for a pause in profile edits before requesting a new plan (one Gemini call, not one per keystroke). */
  ADVISORY_DEBOUNCE_MS: 400,
  SEARCH_DEBOUNCE_MS: 300,
  /** Browser geolocation: give up after this long, accept a cached fix up to this old. */
  GPS_TIMEOUT_MS: 8_000,
  GPS_MAX_AGE_MS: 300_000,
} as const;

/** Per-IP sliding-window rate limits (requests per window). */
export const RATE_LIMIT = {
  WINDOW_MS: 60_000,
  MAX_CLIENTS: 1_000,
  RECOMMENDATIONS: 20,
  CHAT: 30,
  AQI: 60,
  GEOCODE: 60,
} as const;

/** Input bounds shared by schemas, sanitizers and UI controls. */
export const INPUT_LIMITS = {
  QUESTION_MAX_CHARS: 500,
  HISTORY_MESSAGE_MAX_CHARS: 1_000,
  HISTORY_MAX_TURNS: 8,
  HISTORY_SENT_TO_MODEL: 6,
  CITY_QUERY_MIN_CHARS: 2,
  CITY_QUERY_MAX_CHARS: 80,
  PLACE_NAME_MAX_CHARS: 100,
  DAILY_DISTANCE_MAX_KM: 150,
  ANSWER_MAX_CHARS: 2_200,
} as const;

/** Gemini generation budget. */
export const GEMINI = {
  DEFAULT_MODEL: "gemini-2.5-flash",
  ADVISORY_TEMPERATURE: 0.25,
  CHAT_TEMPERATURE: 0.3,
  ADVISORY_MAX_OUTPUT_TOKENS: 2_048,
  CHAT_MAX_OUTPUT_TOKENS: 400,
} as const;

/** Forecast window analysis. */
export const FORECAST = {
  HOURS: 24,
  MIN_POINTS_FOR_ANALYSIS: 3,
  VENTILATION_SPAN_HOURS: 2,
  PEAK_SPAN_HOURS: 3,
  DAYLIGHT_START_HOUR: 6,
  DAYLIGHT_END_HOUR: 20,
  /** Outdoor PM2.5 (µg/m³) below which a 20–30 min cross-ventilation is advised. */
  CROSS_VENTILATION_MAX_PM25: 90,
  /** Look-ahead used for the rising/falling trend rule. */
  TREND_LOOKAHEAD_HOURS: 6,
  /** AQI change over the look-ahead that counts as a real trend. */
  TREND_THRESHOLD_AQI: 20,
} as const;

/** Hard-coded IST offset: Open-Meteo returns local times when `timezone=Asia/Kolkata`. */
export const IST_OFFSET_SUFFIX = ":00+05:30";
export const IST_TIME_ZONE = "Asia/Kolkata";
