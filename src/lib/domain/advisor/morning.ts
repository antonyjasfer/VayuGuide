import type { PersonaId, UserProfile } from "@/lib/domain/types";
import type { AqiContextInput } from "@/lib/schemas";

/** Inputs every persona's morning guidance can draw on. */
export interface MorningInput {
  readonly aqi: AqiContextInput;
  readonly profile: UserProfile;
  readonly isHindi: boolean;
  readonly highSmog: boolean;
}

/** Morning routine slot content before mask advice is attached. */
export interface MorningGuidance {
  readonly title: string;
  readonly guidance: string;
  readonly why: string;
}

/** Persona-specific morning guidance (one entry per persona, no branching chains). */
export const MORNING_GUIDANCE: Readonly<
  Record<PersonaId, (input: MorningInput) => MorningGuidance>
> = {
  family: ({ aqi, isHindi, highSmog }) => ({
    title: isHindi
      ? "बच्चों के स्कूल और सुबह की दिनचर्या (School Run & Smog Shield)"
      : "School Drop-off & Morning Lung Shield",
    guidance: highSmog
      ? `Keep kids indoors until ${aqi.safestOutdoorWindow}; skip morning park play. Serve warm water/antioxidant-rich breakfast and ensure N95 child-sized masks for school transit in ${aqi.city}.`
      : `Complete school transit smoothly; avoid idling near school gates in ${aqi.city} where tailpipe NO₂ spikes.`,
    why: "Morning winter inversion traps PM2.5 near breathing height (1–1.5 m), disproportionately affecting children's developing lungs.",
  }),
  senior: ({ aqi, isHindi, highSmog }) => ({
    title: isHindi
      ? "सुबह की सैर को अंदर या दोपहर में शिफ्ट करें"
      : "Shift Morning Walk Indoors or to Midday",
    guidance: highSmog
      ? `Avoid early morning walks during peak smog (${aqi.peakSmogWindow}). Practice gentle indoor stretching/pranayama near filtered air and keep rescue inhalers accessible.`
      : `Wait until sunlight warms ground air before stepping out; keep morning errands brief in ${aqi.city}.`,
    why: "Cold morning air combined with high PM2.5 causes rapid airway constriction in seniors and asthma patients.",
  }),
  student: ({ aqi, profile, isHindi, highSmog }) => ({
    title: isHindi
      ? "सुबह की रनिंग रोकें, दोपहर में आउटडोर स्लॉट चुनें"
      : "Hold Morning Outdoor Runs; Protect Campus Commute",
    guidance: highSmog
      ? `Swap 6–9 AM outdoor cardio for indoor bodyweight/mobility training. Wear a snug N95 mask on your ${profile.dailyDistanceKm} km campus commute.`
      : `Keep morning warm-ups light and watch live PM2.5 (${aqi.pm25} µg/m³) before high-intensity sprints.`,
    why: "Heavy aerobic breathing increases minute ventilation 6–10x, pulling fine PM2.5 deep into alveoli.",
  }),
  outdoor_worker: ({ aqi, isHindi, highSmog }) => ({
    title: isHindi
      ? "आउटडोर शिफ्ट: N95, हर घंटे ब्रेक और भारी काम दोपहर में"
      : "Outdoor Shift Protection Plan",
    guidance: highSmog
      ? `Wear a snug N95/N99 for the whole shift in ${aqi.city}, take a 10-minute indoor or shaded break every hour, and move the heaviest lifting or longest rides into ${aqi.safestOutdoorWindow}.`
      : `Keep an N95 handy near traffic, take short breaks every hour, and drink water regularly through your shift in ${aqi.city}.`,
    why: "Eight hours outdoors multiplies daily PM2.5 dose roughly 4× versus an office day; breaks and timing cut the dose when the work itself cannot stop.",
  }),
  community: ({ aqi, isHindi }) => ({
    title: isHindi
      ? "आरडब्ल्यूए और कॉलोनी सुबह की गश्त (Anti-Burning Check)"
      : "RWA Morning Zero-Burning & Dust Patrol",
    guidance: `Coordinate society guards to prohibit dry-leaf/waste burning and switch sweeping staff to wet-sweeping or vacuuming before ${aqi.peakSmogWindow} traffic builds.`,
    why: "Open biomass burning and dry sweeping spike hyperlocal PM2.5 and PM10 by 2–4x across residential blocks.",
  }),
  commuter: ({ aqi, profile, isHindi, highSmog }) => ({
    title: isHindi
      ? "कम-उत्सर्जन ऑफिस कम्यूट प्लान (Low-Emission Commute)"
      : "Low-Exposure Morning Commute & Trip Prep",
    guidance: highSmog
      ? `Avoid open-air two-wheeler/walk stretches during ${aqi.peakSmogWindow}. Prefer Metro/AC transit or carpool with cabin air set to Recirculate.`
      : `Batch morning errands along your ${profile.dailyDistanceKm} km route and favor Metro/Bus where feasible.`,
    why: "In-traffic commuters inhale up to 3x higher ultrafine particulate concentrations than ambient neighborhood averages.",
  }),
};
