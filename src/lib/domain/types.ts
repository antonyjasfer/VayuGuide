/** Official CPCB NAQI categories, best to worst. */
export const CPCB_CATEGORIES = [
  "Good",
  "Satisfactory",
  "Moderate",
  "Poor",
  "Very Poor",
  "Severe",
] as const;
/** Official CPCB NAQI categories, best to worst. */
export type CpcbCategory = (typeof CPCB_CATEGORIES)[number];

/** Pollutants used in the CPCB NAQI calculation (Open-Meteo field names). */
export const POLLUTANT_IDS = [
  "pm2_5",
  "pm10",
  "nitrogen_dioxide",
  "sulphur_dioxide",
  "carbon_monoxide",
  "ozone",
] as const;
/** Pollutants used in the CPCB NAQI calculation (Open-Meteo field names). */
export type PollutantId = (typeof POLLUTANT_IDS)[number];

/** One pollutant's concentration (CPCB units) and its CPCB sub-index. */
export interface PollutantSubIndex {
  readonly pollutant: PollutantId;
  readonly label: string;
  readonly concentration: number;
  readonly unit: string;
  readonly subIndex: number;
}

/** Raw Open-Meteo readings (µg/m³; CO in µg/m³ before conversion). `null` = not reported. */
export interface PollutantReadings {
  readonly pm2_5: number | null;
  readonly pm10: number | null;
  readonly nitrogen_dioxide: number | null;
  readonly sulphur_dioxide: number | null;
  readonly carbon_monoxide: number | null;
  readonly ozone: number | null;
  readonly us_aqi?: number | null | undefined;
  readonly european_aqi?: number | null | undefined;
}

/** One forecast hour converted to CPCB NAQI. */
export interface HourlyAqiPoint {
  readonly timeIso: string;
  readonly hourLabelIst: string;
  readonly hourIst: number;
  readonly pm2_5: number;
  readonly pm10: number;
  readonly cpcbAqi: number;
  readonly category: CpcbCategory;
  /** False when Open-Meteo returned no pollutant values for this hour (a data gap). */
  readonly dataAvailable?: boolean | undefined;
}

/** A forecast time window in IST: starts at `startHourIst`, ends (exclusive) at `endHourIst`. */
export interface TimeWindow {
  readonly startLabel: string;
  readonly endLabel: string;
  /** IST hour (0–23) at which the window opens. */
  readonly startHourIst: number;
  /** IST hour (0–23) at which the window closes. */
  readonly endHourIst: number;
  readonly avgAqi: number;
  readonly avgPm25: number;
  readonly reason: string;
}

/** The three windows derived from the 24-hour forecast plus the ventilation verdict. */
export interface DailyWindows {
  readonly safestOutdoorWindow: TimeWindow;
  readonly safeVentilationWindow: TimeWindow;
  readonly peakSmogWindow: TimeWindow;
  readonly crossVentilationAdvised: boolean;
}

/** An Indian city/town returned by the geocoder. */
export interface GeocodeLocation {
  readonly id: number;
  readonly name: string;
  readonly state: string;
  readonly country: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly displayName: string;
}

/** Live AQI response served by `/api/aqi`. */
export interface AqiSnapshot {
  readonly location: {
    readonly name: string;
    readonly state: string;
    readonly latitude: number;
    readonly longitude: number;
  };
  readonly cpcbAqi: number;
  readonly category: CpcbCategory;
  readonly dominantPollutant: string;
  readonly dominantPollutantId: PollutantId;
  readonly subIndices: readonly PollutantSubIndex[];
  readonly readings: PollutantReadings;
  readonly hourly: readonly HourlyAqiPoint[];
  readonly windows: DailyWindows;
  readonly source: string;
  readonly fetchedAtIso: string;
  readonly fetchedAtIst: string;
  /** False when no current pollutant values exist; AQI 0 then means "unknown", not "Good". */
  readonly dataAvailable?: boolean | undefined;
}

/** Household personas the advice is tailored to. */
export const PERSONA_IDS = [
  "family",
  "commuter",
  "senior",
  "student",
  "community",
  "outdoor_worker",
] as const;
/** Household personas the advice is tailored to. */
export type PersonaId = (typeof PERSONA_IDS)[number];

/** Primary daily commute modes. */
export const COMMUTE_MODES = [
  "car",
  "two_wheeler",
  "transit",
  "auto_cab",
  "walk_cycle",
  "wfh",
] as const;
/** Primary daily commute modes. */
export type CommuteMode = (typeof COMMUTE_MODES)[number];

/** Indoor air-cleaning equipment at home. */
export const PURIFIER_STATUSES = ["none", "hepa", "diy"] as const;
/** Indoor air-cleaning equipment at home. */
export type PurifierStatus = (typeof PURIFIER_STATUSES)[number];

/** Declared respiratory sensitivity of the household. */
export const SENSITIVITIES = ["none", "asthma", "elderly_child"] as const;
/** Declared respiratory sensitivity of the household. */
export type RespiratorySensitivity = (typeof SENSITIVITIES)[number];

/** Advice language: English or Hindi/Hinglish. */
export const LANGUAGES = ["en", "hi"] as const;
/** Advice language: English or Hindi/Hinglish. */
export type LanguagePreference = (typeof LANGUAGES)[number];

/** Household profile chosen in the UI; drives every personalised rule. */
export interface UserProfile {
  readonly persona: PersonaId;
  readonly commuteMode: CommuteMode;
  readonly dailyDistanceKm: number;
  readonly purifierStatus: PurifierStatus;
  readonly sensitivity: RespiratorySensitivity;
  readonly language: LanguagePreference;
}

/** A one-click demo scenario (city + profile). */
export interface EvaluatorPreset {
  readonly id: string;
  readonly label: string;
  readonly shortTag: string;
  readonly location: GeocodeLocation;
  readonly profile: UserProfile;
}

/** Which engine produced an answer: Gemini, decision rules (Gemini skipped), or the fallback. */
export const ENGINES = ["gemini", "rules", "fallback"] as const;
/** Which engine produced an answer. */
export type Engine = (typeof ENGINES)[number];

/** The three routine slots of an advisory plan. */
export const ROUTINE_PERIODS = ["Morning", "Afternoon", "Evening"] as const;
/** The three routine slots of an advisory plan. */
export type RoutinePeriod = (typeof ROUTINE_PERIODS)[number];

/** Cost tiers for indoor-air hacks. */
export const BUDGET_TIERS = ["Zero Cost", "Low Cost (< ₹1,500)", "HEPA / Appliance"] as const;
/** Cost tier of an indoor-air hack. */
export type BudgetTier = (typeof BUDGET_TIERS)[number];
