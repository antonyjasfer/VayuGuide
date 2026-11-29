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
  pollutant: PollutantId;
  label: string;
  concentration: number;
  unit: string;
  subIndex: number;
}

/** Raw Open-Meteo readings (µg/m³; CO in µg/m³ before conversion). `null` = not reported. */
export interface PollutantReadings {
  pm2_5: number | null;
  pm10: number | null;
  nitrogen_dioxide: number | null;
  sulphur_dioxide: number | null;
  carbon_monoxide: number | null;
  ozone: number | null;
  us_aqi?: number | null | undefined;
  european_aqi?: number | null | undefined;
}

/** One forecast hour converted to CPCB NAQI. */
export interface HourlyAqiPoint {
  timeIso: string;
  hourLabelIst: string;
  hourIst: number;
  pm2_5: number;
  pm10: number;
  cpcbAqi: number;
  category: CpcbCategory;
  /** False when Open-Meteo returned no pollutant values for this hour (a data gap). */
  dataAvailable?: boolean | undefined;
}

/** A forecast time window in IST: starts at `startHourIst`, ends (exclusive) at `endHourIst`. */
export interface TimeWindow {
  startLabel: string;
  endLabel: string;
  /** IST hour (0–23) at which the window opens. */
  startHourIst: number;
  /** IST hour (0–23) at which the window closes. */
  endHourIst: number;
  avgAqi: number;
  avgPm25: number;
  reason: string;
}

/** The three windows derived from the 24-hour forecast plus the ventilation verdict. */
export interface DailyWindows {
  safestOutdoorWindow: TimeWindow;
  safeVentilationWindow: TimeWindow;
  peakSmogWindow: TimeWindow;
  crossVentilationAdvised: boolean;
}

/** An Indian city/town returned by the geocoder. */
export interface GeocodeLocation {
  id: number;
  name: string;
  state: string;
  country: string;
  latitude: number;
  longitude: number;
  displayName: string;
}

/** Live AQI response served by `/api/aqi`. */
export interface AqiSnapshot {
  location: {
    name: string;
    state: string;
    latitude: number;
    longitude: number;
  };
  cpcbAqi: number;
  category: CpcbCategory;
  dominantPollutant: string;
  dominantPollutantId: PollutantId;
  subIndices: PollutantSubIndex[];
  readings: PollutantReadings;
  hourly: HourlyAqiPoint[];
  windows: DailyWindows;
  source: string;
  fetchedAtIso: string;
  fetchedAtIst: string;
  /** False when no current pollutant values exist; AQI 0 then means "unknown", not "Good". */
  dataAvailable?: boolean | undefined;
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
  persona: PersonaId;
  commuteMode: CommuteMode;
  dailyDistanceKm: number;
  purifierStatus: PurifierStatus;
  sensitivity: RespiratorySensitivity;
  language: LanguagePreference;
}

/** A one-click demo scenario (city + profile). */
export interface EvaluatorPreset {
  id: string;
  label: string;
  shortTag: string;
  location: GeocodeLocation;
  profile: UserProfile;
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
