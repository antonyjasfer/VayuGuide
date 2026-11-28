export type CpcbCategory = "Good" | "Satisfactory" | "Moderate" | "Poor" | "Very Poor" | "Severe";

export type PollutantId =
  "pm2_5" | "pm10" | "nitrogen_dioxide" | "sulphur_dioxide" | "carbon_monoxide" | "ozone";

export interface PollutantSubIndex {
  pollutant: PollutantId;
  label: string;
  concentration: number;
  unit: string;
  subIndex: number;
}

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

export interface DailyWindows {
  safestOutdoorWindow: TimeWindow;
  safeVentilationWindow: TimeWindow;
  peakSmogWindow: TimeWindow;
  crossVentilationAdvised: boolean;
}

export interface GeocodeLocation {
  id: number;
  name: string;
  state: string;
  country: string;
  latitude: number;
  longitude: number;
  displayName: string;
}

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

export type PersonaId =
  "family" | "commuter" | "senior" | "student" | "community" | "outdoor_worker";

export type CommuteMode = "car" | "two_wheeler" | "transit" | "auto_cab" | "walk_cycle" | "wfh";

export type PurifierStatus = "none" | "hepa" | "diy";

export type RespiratorySensitivity = "none" | "asthma" | "elderly_child";

export type LanguagePreference = "en" | "hi";

export interface UserProfile {
  persona: PersonaId;
  commuteMode: CommuteMode;
  dailyDistanceKm: number;
  purifierStatus: PurifierStatus;
  sensitivity: RespiratorySensitivity;
  language: LanguagePreference;
}

export interface EvaluatorPreset {
  id: string;
  label: string;
  shortTag: string;
  location: GeocodeLocation;
  profile: UserProfile;
}
