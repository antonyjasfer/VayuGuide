import type { AqiContextInput } from "@/lib/schemas";
import type { AqiSnapshot, HourlyAqiPoint, TimeWindow, UserProfile } from "@/lib/domain/types";

/** Representative Delhi winter AQI context as sent by the browser. */
export const sampleAqiContext: AqiContextInput = {
  city: "New Delhi",
  state: "Delhi",
  latitude: 28.6139,
  longitude: 77.209,
  cpcbAqi: 325,
  category: "Very Poor",
  dominantPollutant: "PM2.5",
  pm25: 152,
  pm10: 240,
  no2: 65,
  safestOutdoorWindow: "02 PM–04 PM",
  safeVentilationWindow: "02 PM–04 PM",
  peakSmogWindow: "08 PM–11 PM",
  crossVentilationAdvised: false,
  fetchedAtIst: "27 Nov 2026, 02:15 PM IST",
};

/** Sensitive family household profile. */
export const sampleProfile: UserProfile = {
  persona: "family",
  commuteMode: "car",
  dailyDistanceKm: 14,
  purifierStatus: "hepa",
  sensitivity: "elderly_child",
  language: "en",
};

/** Builds a time window with explicit hour bounds. */
export function makeWindow(
  startHourIst: number,
  endHourIst: number,
  avgAqi: number,
  avgPm25: number,
): TimeWindow {
  const label = (h: number) =>
    `${String(h % 12 === 0 ? 12 : h % 12).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  return {
    startLabel: label(startHourIst),
    endLabel: label(endHourIst),
    startHourIst,
    endHourIst,
    avgAqi,
    avgPm25,
    reason: "Fixture window",
  };
}

/** Builds one forecast hour. */
export function makeHour(hourIst: number, cpcbAqi: number, pm25: number): HourlyAqiPoint {
  return {
    timeIso: `2026-11-27T${String(hourIst).padStart(2, "0")}:00`,
    hourIst,
    hourLabelIst: makeWindow(hourIst, hourIst, 0, 0).startLabel,
    pm2_5: pm25,
    pm10: pm25 * 1.5,
    cpcbAqi,
    category: cpcbAqi > 300 ? "Very Poor" : "Poor",
  };
}

/** Complete Delhi snapshot used by component tests. */
export const sampleSnapshot: AqiSnapshot = {
  location: { name: "New Delhi", state: "Delhi", latitude: 28.6139, longitude: 77.209 },
  cpcbAqi: 318,
  category: "Very Poor",
  dominantPollutant: "PM2.5",
  dominantPollutantId: "pm2_5",
  subIndices: [
    { pollutant: "pm2_5", label: "PM2.5", concentration: 142, unit: "µg/m³", subIndex: 318 },
    { pollutant: "pm10", label: "PM10", concentration: 220, unit: "µg/m³", subIndex: 180 },
  ],
  readings: {
    pm2_5: 142,
    pm10: 220,
    nitrogen_dioxide: 64,
    sulphur_dioxide: 16,
    carbon_monoxide: 1600,
    ozone: 40,
  },
  hourly: [makeHour(14, 267, 110), makeHour(15, 250, 105), makeHour(20, 340, 160)],
  windows: {
    safestOutdoorWindow: makeWindow(14, 16, 258, 107),
    safeVentilationWindow: makeWindow(14, 16, 258, 107),
    peakSmogWindow: makeWindow(20, 23, 345, 162),
    crossVentilationAdvised: false,
  },
  source: "Open-Meteo Air Quality + CPCB NAQI Formula",
  fetchedAtIso: "2026-11-27T08:30:00.000Z",
  fetchedAtIst: "27 Nov 2026, 02:00 PM IST",
};

/** Open-Meteo air-quality payload starting at 14:00 with a clean 13–15 h trough. */
export function openMeteoAqiPayload(): unknown {
  const hours = Array.from({ length: 24 }, (_, i) => `2026-11-27T${String(i).padStart(2, "0")}:00`);
  return {
    current: {
      time: "2026-11-27T14:00",
      pm2_5: 155,
      pm10: 210,
      nitrogen_dioxide: 60,
      sulphur_dioxide: 15,
      carbon_monoxide: 1400,
      ozone: 42,
      us_aqi: 205,
      european_aqi: 110,
    },
    hourly: {
      time: hours,
      pm2_5: hours.map((_, i) => (i >= 13 && i <= 15 ? 45 : 155)),
      pm10: hours.map(() => 210),
    },
  };
}

/** JSON POST request helper with a unique client IP per call site. */
export function jsonPost(
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
): Request {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.10", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
