import { ADVICE_THRESHOLDS } from "@/lib/constants";
import { isSensitiveHousehold, MASK_COPY, maskLevelFor } from "@/lib/domain/decisions";
import type { CommuteMode, PurifierStatus, UserProfile } from "@/lib/domain/types";
import type { AdvisoryPlan, AqiContextInput } from "@/lib/schemas";
import { MORNING_GUIDANCE } from "./morning";

type IaqHack = AdvisoryPlan["iaqStrategy"]["hacks"][number];
type Alternative = AdvisoryPlan["sustainableAlternatives"][number];
type RoutineSlot = AdvisoryPlan["routine"][number];

/**
 * Mask advice from the shared decision-engine rule, so plan, chat and "Right now" panel agree.
 * @param aqi Current CPCB AQI.
 * @param profile Household profile (persona + sensitivity decide the sensitive-group rule).
 */
export function maskAdviceFor(aqi: number, profile: UserProfile): string {
  return MASK_COPY[maskLevelFor(aqi, isSensitiveHousehold(profile.persona, profile.sensitivity))];
}

const PURIFIER_HACK: Readonly<Record<PurifierStatus, IaqHack>> = {
  hepa: {
    title: "Optimize HEPA CADR & Bedroom Zoning",
    budgetTier: "HEPA / Appliance",
    action:
      "Keep bedroom doors closed and run your HEPA purifier on High for 45 min before sleep, then switch to Sleep/Auto mode overnight.",
    whyThisMatters:
      "Concentrating clean-air delivery in a closed bedroom drops indoor PM2.5 by 60–80% during the 8 hours you sleep.",
  },
  diy: {
    title: "Run DIY Corsi-Rosenthal / MERV-13 Fan Filter",
    budgetTier: "Low Cost (< ₹1,500)",
    action:
      "Seal gaps around your box fan and HEPA/MERV-13 replacement filter using masking tape; run continuously in the primary living/sleeping room.",
    whyThisMatters:
      "A sealed DIY fan-filter moves high CADR airflow at 1/5th the cost of commercial purifiers, capturing fine PM2.5 efficiently.",
  },
  none: {
    title: "Build a Low-Cost Box-Fan Filter or Seal Window Drafts",
    budgetTier: "Low Cost (< ₹1,500)",
    action:
      "Tape a ₹900–₹1,200 HEPA/MERV-13 replacement filter to a standard table/box fan, and install ₹250 foam weather-stripping on bedroom door bottoms.",
    whyThisMatters:
      "Draft sealing cuts outdoor smog infiltration by ~30%, while a basic fan-filter rapidly scrubs trapped indoor particulates.",
  },
};

/** Hacks every household gets, after the purifier-specific one. */
const COMMON_HACKS: readonly IaqHack[] = [
  {
    title: "Wet-Mop Floors Instead of Dry Brooming",
    budgetTier: "Zero Cost",
    action:
      "Replace dry jhadu sweeping with damp microfiber mopping and wipe window sills daily with a wet cloth.",
    whyThisMatters:
      "Dry sweeping resuspends settled PM10 and heavy-metal dust back into indoor air for hours.",
  },
  {
    title: "Kitchen Chimney / Exhaust During Tadka & Frying",
    budgetTier: "Zero Cost",
    action:
      "Turn on the kitchen chimney or exhaust fan 2 minutes before heating oil/tadka and keep it running 10 minutes after cooking; close the kitchen door if possible.",
    whyThisMatters:
      "Indian high-heat tempering generates indoor PM2.5 spikes exceeding 400 µg/m³—often worse than outdoor smog.",
  },
  {
    title: "Realistic Indoor Plants + Zero Indoor Combustion",
    budgetTier: "Low Cost (< ₹1,500)",
    action:
      "Stop incense (agarbatti), dhoop, mosquito coils, and candles indoors; keep Snake Plant or Areca Palm for humidity/comfort alongside mechanical filtration.",
    whyThisMatters:
      "Smoke from agarbatti/coils spikes PM2.5 drastically, whereas houseplants cannot remove PM2.5 fast enough alone—filtration + source control is essential.",
  },
];

/** Community-level swaps every household gets, after the commute-specific one. */
const COMMON_ALTERNATIVES: readonly Alternative[] = [
  {
    title: "Eliminate Open Waste Burning & Support Wet Dust Control",
    swapAction:
      "Report dry-leaf or garbage fires to your RWA or municipal helpline (e.g., Sameer / 311 app) and compost garden waste instead of burning.",
    whyThisMatters:
      "A single open pile of burning leaves releases toxic dioxins and fine soot that elevate neighborhood AQI within minutes.",
    estimatedImpactNote: "Prevents acute hyperlocal PM2.5 spikes for the entire street.",
  },
  {
    title: "Clean Cooking & Induction Shift for Heavy Smog Days",
    swapAction:
      "Use pressure cookers, electric kettles, or induction stoves when available to shorten high-flame cooking duration.",
    whyThisMatters:
      "Shorter burner runtime reduces indoor NO₂ and ultrafine particle buildup when windows must stay closed.",
    estimatedImpactNote: "Cuts indoor cooking NO₂ and PM2.5 load by 30–50%.",
  },
];

const EVENING_PURIFIER_STEP: Readonly<Record<PurifierStatus, string>> = {
  hepa: "your HEPA purifier on Medium/High in bedrooms",
  diy: "your DIY box-fan filter + kitchen chimney during cooking",
  none: "your kitchen exhaust fan during cooking and do wet-mopping instead of dry brooming",
};

function isMotorised(mode: CommuteMode): boolean {
  return mode === "car" || mode === "auto_cab";
}

function commuteAlternativeFor(profile: UserProfile): Alternative {
  if (isMotorised(profile.commuteMode)) {
    const vehicle = profile.commuteMode === "car" ? "car" : "cab/auto";
    return {
      title: "Shift 3 Commutes/Week to Metro or Electric Bus",
      swapAction: `Replace 3 days/week of your ${profile.dailyDistanceKm} km ${vehicle} commute with Metro/Bus and set car AC to Recirculate on remaining days.`,
      whyThisMatters:
        "Passenger cars emit ~170 g CO₂/km plus brake/exhaust PM2.5 at street breathing level; Metro shifts cut personal emissions and traffic congestion.",
      estimatedImpactNote: "Cuts weekly commute CO₂ by 60–80% while lowering roadside exposure.",
    };
  }
  if (profile.commuteMode === "two_wheeler") {
    return {
      title: "Swap High-Traffic Two-Wheeler Trips to Metro/Bus",
      swapAction: `Use Metro/Bus on days when CPCB AQI exceeds 200 across your ${profile.dailyDistanceKm} km route, and wear a snug N95 beneath your helmet.`,
      whyThisMatters:
        "Two-wheeler riders sit directly in vehicle exhaust plumes, inhaling 2–3x higher PM2.5 and NO₂ than enclosed transit riders.",
      estimatedImpactNote: "Reduces direct tailpipe inhalation and cuts per-km CO₂ in half.",
    };
  }
  return {
    title: "Trip-Chaining & Zero-Emission Local Errands",
    swapAction:
      "Consolidate groceries, pharmacy, and school runs into one planned loop during the safest afternoon window instead of multiple short auto/car trips.",
    whyThisMatters:
      "Short cold-start trips emit disproportionately high tailpipe pollutants per kilometer in dense Indian neighborhoods.",
    estimatedImpactNote: "Eliminates unnecessary cold-start exhaust and neighborhood smog.",
  };
}

function afternoonGuidance(aqi: AqiContextInput, profile: UserProfile): string {
  if (profile.persona === "student") {
    return `Schedule outdoor sports, errands, or brisk walking strictly inside ${aqi.safestOutdoorWindow} when boundary-layer mixing lowers PM2.5. Hydrate well.`;
  }
  const ventilation = aqi.crossVentilationAdvised
    ? `Open opposite windows for 20 minutes during ${aqi.safeVentilationWindow} to flush indoor CO₂.`
    : `Keep cross-ventilation brief (10 min max) during ${aqi.safeVentilationWindow} because outdoor PM2.5 stays elevated.`;
  return `Use ${aqi.safestOutdoorWindow} for essential outdoor errands, school pick-ups, or short terrace sunlight breaks. ${ventilation}`;
}

function eveningGuidance(aqi: AqiContextInput, profile: UserProfile, highSmog: boolean): string {
  return highSmog
    ? `Seal exterior doors and window gaps before ${aqi.peakSmogWindow}. Run ${EVENING_PURIFIER_STEP[profile.purifierStatus]}.`
    : `Prefer indoor family time after sunset as temperatures drop and wind calms; keep kitchen exhaust active while cooking to prevent indoor PM2.5 spikes.`;
}

function buildRoutine(aqi: AqiContextInput, profile: UserProfile): RoutineSlot[] {
  const isHindi = profile.language === "hi";
  const highSmog = aqi.cpcbAqi > ADVICE_THRESHOLDS.HIGH_SMOG_AQI;
  const morning = MORNING_GUIDANCE[profile.persona]({ aqi, profile, isHindi, highSmog });
  return [
    {
      period: "Morning",
      timeWindow: "06:00 AM – 11:00 AM IST",
      actionTitle: morning.title,
      guidance: morning.guidance,
      maskAdvice: maskAdviceFor(aqi.cpcbAqi, profile),
      whyThisMatters: morning.why,
    },
    {
      period: "Afternoon",
      timeWindow: `${aqi.safestOutdoorWindow} (Safest Window)`,
      actionTitle: isHindi
        ? "दोपहर का सुरक्षित आउटडोर और वेंटिलेशन समय"
        : "Safest Outdoor & Quick-Ventilation Window",
      guidance: afternoonGuidance(aqi, profile),
      maskAdvice: highSmog
        ? "Keep N95 handy outdoors even during afternoon dip"
        : "Light mask optional away from main arterial roads",
      whyThisMatters:
        "Daytime solar heating lifts the atmospheric inversion layer, temporarily dispersing ground-level PM2.5.",
    },
    {
      period: "Evening",
      timeWindow: `${aqi.peakSmogWindow} (Peak Smog)`,
      actionTitle: isHindi
        ? "शाम को घर सील करें और इनडोर एयर बचाएं"
        : "Evening Seal-Up & Indoor Air Protection",
      guidance: eveningGuidance(aqi, profile, highSmog),
      maskAdvice: "Avoid non-essential outdoor exposure; N95/N99 if stepping out",
      whyThisMatters:
        "Evening cooling traps vehicle rush-hour emissions and cooking/heating aerosols near ground level through the night.",
    },
  ];
}

function buildIaqStrategy(aqi: AqiContextInput, profile: UserProfile): AdvisoryPlan["iaqStrategy"] {
  return {
    ventilationRule: aqi.crossVentilationAdvised
      ? `Best window: ${aqi.safeVentilationWindow}. Open cross-breeze windows for 20–30 minutes to dilute indoor CO₂ and cooking fumes.`
      : `Best purge window: ${aqi.safeVentilationWindow}. Outdoor PM2.5 remains elevated, so limit window opening to a quick 10-minute purge and run filtration right after.`,
    keepSealedRule: `Keep doors, balconies, and window vents sealed during ${aqi.peakSmogWindow} (peak smog window) and whenever nearby road dust or waste smoke is visible.`,
    hacks: [PURIFIER_HACK[profile.purifierStatus], ...COMMON_HACKS],
  };
}

/**
 * Builds a complete advisory plan deterministically from live AQI telemetry and the profile.
 * Served when no Gemini key is set, on clean-air days (AQI ≤ 50, engine "rules"), and whenever
 * Gemini fails, times out or returns invalid output.
 * @param aqi Validated live AQI context.
 * @param profile Household profile.
 */
export function generateFallbackAdvisoryPlan(
  aqi: AqiContextInput,
  profile: UserProfile,
): AdvisoryPlan {
  const headline =
    profile.language === "hi"
      ? `${aqi.city}: सीपीसीबी AQI ${aqi.cpcbAqi} (${aqi.category}) — आज की सुरक्षित दिनचर्या और स्वास्थ्य सुरक्षा योजना`
      : `${aqi.city} Live CPCB AQI ${aqi.cpcbAqi} (${aqi.category}) — Tailored Low-Exposure Plan`;
  return {
    headline,
    routine: buildRoutine(aqi, profile),
    iaqStrategy: buildIaqStrategy(aqi, profile),
    sustainableAlternatives: [commuteAlternativeFor(profile), ...COMMON_ALTERNATIVES],
  };
}
