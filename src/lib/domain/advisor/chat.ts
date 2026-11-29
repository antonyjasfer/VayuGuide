import { ADVICE_THRESHOLDS, INPUT_LIMITS } from "@/lib/constants";
import type { UserProfile } from "@/lib/domain/types";
import type { AqiContextInput } from "@/lib/schemas";
import { sanitizeUserText } from "@/lib/security/sanitize";
import { maskAdviceFor } from "./plan";

interface ChatInput {
  readonly aqi: AqiContextInput;
  readonly profile: UserProfile;
  readonly maskAdvice: string;
}

interface ChatIntent {
  readonly keywords: readonly string[];
  readonly answer: (input: ChatInput) => string;
}

function outdoorAnswer({ aqi, profile, maskAdvice }: ChatInput): string {
  const safeToPlay = aqi.cpcbAqi <= ADVICE_THRESHOLDS.SAFE_PLAY_MAX_AQI;
  if (profile.language === "hi") {
    const advice = safeToPlay
      ? `बाहर हल्की गतिविधि ${aqi.safestOutdoorWindow} के बीच की जा सकती है।`
      : `बच्चों या संवेदनशील लोगों के लिए शाम 5 बजे बाहर खेलना/दौड़ना सुरक्षित नहीं है; यदि जरूरी हो तो ${aqi.safestOutdoorWindow} में सीमित समय के लिए जाएं और ${maskAdvice} अपनाएं।`;
    return `${aqi.city} में अभी CPCB AQI ${aqi.cpcbAqi} (${aqi.category}, PM2.5: ${aqi.pm25} µg/m³) है। ${advice} पीक स्मॉग (${aqi.peakSmogWindow}) में घर के अंदर रहें।`;
  }
  const advice = safeToPlay
    ? `Light outdoor activity is reasonable today, ideally during ${aqi.safestOutdoorWindow}.`
    : `Vigorous outdoor play or running is NOT advised right now—especially near 5 PM or during peak smog (${aqi.peakSmogWindow}). Shift brief outdoor time to the safest window (${aqi.safestOutdoorWindow}), move play/exercise indoors, and follow this rule: ${maskAdvice}.`;
  return `In ${aqi.city}, live CPCB AQI is currently ${aqi.cpcbAqi} (${aqi.category}, PM2.5: ${aqi.pm25} µg/m³). ${advice}`;
}

function indoorAnswer({ aqi }: ChatInput): string {
  const purge = aqi.crossVentilationAdvised ? "20-min cross-breeze" : "brief 10-min CO₂ purge only";
  return `For ${aqi.city} (live AQI ${aqi.cpcbAqi}, PM2.5 ${aqi.pm25} µg/m³): (1) Ventilate only during ${aqi.safeVentilationWindow} (${purge}) and keep windows sealed during ${aqi.peakSmogWindow}. (2) Under ₹1,000: seal bottom door gaps with ₹250 foam tape, wet-mop floors instead of dry sweeping, avoid agarbatti/mosquito coils, and always run your kitchen exhaust while cooking.`;
}

function commuteAnswer({ aqi, profile }: ChatInput): string {
  const advice =
    profile.commuteMode === "car" || profile.commuteMode === "auto_cab"
      ? "Shifting 3 days/week to Metro or Electric Bus cuts weekly commute CO₂ by ~60–80% and lowers tailpipe PM2.5. On driving days, keep cabin AC on Recirculate."
      : "Use Metro/Bus on AQI > 200 days to avoid direct roadside exhaust plumes, and wear a fitted N95 mask outdoors.";
  return `For your ${profile.dailyDistanceKm} km ${profile.commuteMode.replace("_", "/")} commute in ${aqi.city} (AQI ${aqi.cpcbAqi}): ${advice}`;
}

function generalAnswer({ aqi, maskAdvice }: ChatInput): string {
  return `Live ${aqi.city} telemetry (${aqi.fetchedAtIst}): CPCB AQI is ${aqi.cpcbAqi} (${aqi.category}), driven by ${aqi.dominantPollutant} (PM2.5: ${aqi.pm25} µg/m³, PM10: ${aqi.pm10} µg/m³). Safest outdoor window: ${aqi.safestOutdoorWindow}; peak smog to keep sealed: ${aqi.peakSmogWindow}. Recommended protection: ${maskAdvice}. Ask me about outdoor timing, low-cost indoor air hacks, or commute swaps for your profile!`;
}

/** Checked in order; the first intent whose keyword appears in the question answers it. */
const CHAT_INTENTS: readonly ChatIntent[] = [
  { keywords: ["kid", "play", "outside", "run", "walk"], answer: outdoorAnswer },
  {
    keywords: ["indoor", "hack", "purifier", "1,000", "1000", "window", "ventilat"],
    answer: indoorAnswer,
  },
  { keywords: ["commute", "travel", "car", "metro", "bike", "swap"], answer: commuteAnswer },
];

/**
 * Answers a question deterministically from live AQI and the profile by keyword intent
 * (outdoor timing → indoor air → commute → general summary, in that order).
 * @param question Untrusted question text (sanitised here).
 * @param aqi Validated live AQI context.
 * @param profile Household profile.
 */
export function generateFallbackChatAnswer(
  question: string,
  aqi: AqiContextInput,
  profile: UserProfile,
): string {
  const query = sanitizeUserText(question, INPUT_LIMITS.QUESTION_MAX_CHARS).toLowerCase();
  const input: ChatInput = { aqi, profile, maskAdvice: maskAdviceFor(aqi.cpcbAqi, profile) };
  const intent = CHAT_INTENTS.find(({ keywords }) => keywords.some((k) => query.includes(k)));
  return (intent?.answer ?? generalAnswer)(input);
}
