import type { AdvisoryPlan, AqiContextInput } from "@/lib/schemas";
import type { UserProfile } from "@/lib/domain/types";
import { sanitizeUserText } from "@/lib/security/sanitize";

function getMaskLabel(aqi: number, sensitivity: UserProfile["sensitivity"]): string {
  if (aqi > 300) {
    return "Fit-tested N95/N99 respirator mandatory for any outdoor step";
  }
  if (aqi > 200) {
    return "Certified N95 mask required outdoors (AQI > 200 threshold)";
  }
  if (aqi > 100 || sensitivity !== "none") {
    return "N95 mask recommended on busy roads and for sensitive groups";
  }
  return "No mask needed; carry a surgical/N95 mask only near heavy traffic";
}

function getPersonaMorningGuidance(
  profile: UserProfile,
  aqi: AqiContextInput,
  isHindi: boolean,
): { title: string; guidance: string; why: string } {
  const highSmog = aqi.cpcbAqi > 200;
  if (profile.persona === "family") {
    return {
      title: isHindi
        ? "बच्चों के स्कूल और सुबह की दिनचर्या (School Run & Smog Shield)"
        : "School Drop-off & Morning Lung Shield",
      guidance: highSmog
        ? `Keep kids indoors until ${aqi.safestOutdoorWindow}; skip morning park play. Serve warm water/antioxidant-rich breakfast and ensure N95 child-sized masks for school transit in ${aqi.city}.`
        : `Complete school transit smoothly; avoid idling near school gates in ${aqi.city} where tailpipe NO₂ spikes.`,
      why: "Morning winter inversion traps PM2.5 near breathing height (1–1.5 m), disproportionately affecting children's developing lungs.",
    };
  }
  if (profile.persona === "senior") {
    return {
      title: isHindi
        ? "सुबह की सैर को अंदर या दोपहर में शिफ्ट करें"
        : "Shift Morning Walk Indoors or to Midday",
      guidance: highSmog
        ? `Avoid early morning walks during peak smog (${aqi.peakSmogWindow}). Practice gentle indoor stretching/pranayama near filtered air and keep rescue inhalers accessible.`
        : `Wait until sunlight warms ground air before stepping out; keep morning errands brief in ${aqi.city}.`,
      why: "Cold morning air combined with high PM2.5 causes rapid airway constriction in seniors and asthma patients.",
    };
  }
  if (profile.persona === "student") {
    return {
      title: isHindi
        ? "सुबह की रनिंग रोकें, दोपहर में आउटडोर स्लॉट चुनें"
        : "Hold Morning Outdoor Runs; Protect Campus Commute",
      guidance: highSmog
        ? `Swap 6–9 AM outdoor cardio for indoor bodyweight/mobility training. Wear a snug N95 mask on your ${profile.dailyDistanceKm} km campus commute.`
        : `Keep morning warm-ups light and watch live PM2.5 (${aqi.pm25} µg/m³) before high-intensity sprints.`,
      why: "Heavy aerobic breathing increases minute ventilation 6–10x, pulling fine PM2.5 deep into alveoli.",
    };
  }
  if (profile.persona === "outdoor_worker") {
    return {
      title: isHindi
        ? "आउटडोर शिफ्ट: N95, हर घंटे ब्रेक और भारी काम दोपहर में"
        : "Outdoor Shift Protection Plan",
      guidance: highSmog
        ? `Wear a snug N95/N99 for the whole shift in ${aqi.city}, take a 10-minute indoor or shaded break every hour, and move the heaviest lifting or longest rides into ${aqi.safestOutdoorWindow}.`
        : `Keep an N95 handy near traffic, take short breaks every hour, and drink water regularly through your shift in ${aqi.city}.`,
      why: "Eight hours outdoors multiplies daily PM2.5 dose roughly 4× versus an office day; breaks and timing cut the dose when the work itself cannot stop.",
    };
  }
  if (profile.persona === "community") {
    return {
      title: isHindi
        ? "आरडब्ल्यूए और कॉलोनी सुबह की गश्त (Anti-Burning Check)"
        : "RWA Morning Zero-Burning & Dust Patrol",
      guidance: `Coordinate society guards to prohibit dry-leaf/waste burning and switch sweeping staff to wet-sweeping or vacuuming before ${aqi.peakSmogWindow} traffic builds.`,
      why: "Open biomass burning and dry sweeping spike hyperlocal PM2.5 and PM10 by 2–4x across residential blocks.",
    };
  }
  return {
    title: isHindi
      ? "कम-उत्सर्जन ऑफिस कम्यूट प्लान (Low-Emission Commute)"
      : "Low-Exposure Morning Commute & Trip Prep",
    guidance: highSmog
      ? `Avoid open-air two-wheeler/walk stretches during ${aqi.peakSmogWindow}. Prefer Metro/AC transit or carpool with cabin air set to Recirculate.`
      : `Batch morning errands along your ${profile.dailyDistanceKm} km route and favor Metro/Bus where feasible.`,
    why: "In-traffic commuters inhale up to 3x higher ultrafine particulate concentrations than ambient neighborhood averages.",
  };
}

/**
 * Generates a complete structured advisory plan deterministically from live AQI telemetry and user profile.
 * Used automatically when GEMINI_API_KEY is absent, expired, or rate-limited.
 */
export function generateFallbackAdvisoryPlan(
  aqi: AqiContextInput,
  profile: UserProfile,
): AdvisoryPlan {
  const isHindi = profile.language === "hi";
  const highSmog = aqi.cpcbAqi > 200;
  const maskAdvice = getMaskLabel(aqi.cpcbAqi, profile.sensitivity);
  const morning = getPersonaMorningGuidance(profile, aqi, isHindi);

  const headline = isHindi
    ? `${aqi.city}: सीपीसीबी AQI ${aqi.cpcbAqi} (${aqi.category}) — आज की सुरक्षित दिनचर्या और स्वास्थ्य सुरक्षा योजना`
    : `${aqi.city} Live CPCB AQI ${aqi.cpcbAqi} (${aqi.category}) — Tailored Low-Exposure Plan`;

  const afternoonGuidance =
    profile.persona === "student"
      ? `Schedule outdoor sports, errands, or brisk walking strictly inside ${aqi.safestOutdoorWindow} when boundary-layer mixing lowers PM2.5. Hydrate well.`
      : `Use ${aqi.safestOutdoorWindow} for essential outdoor errands, school pick-ups, or short terrace sunlight breaks. ${
          aqi.crossVentilationAdvised
            ? `Open opposite windows for 20 minutes during ${aqi.safeVentilationWindow} to flush indoor CO₂.`
            : `Keep cross-ventilation brief (10 min max) during ${aqi.safeVentilationWindow} because outdoor PM2.5 stays elevated.`
        }`;

  const eveningGuidance = highSmog
    ? `Seal exterior doors and window gaps before ${aqi.peakSmogWindow}. Run ${
        profile.purifierStatus === "hepa"
          ? "your HEPA purifier on Medium/High in bedrooms"
          : profile.purifierStatus === "diy"
            ? "your DIY box-fan filter + kitchen chimney during cooking"
            : "your kitchen exhaust fan during cooking and do wet-mopping instead of dry brooming"
      }.`
    : `Prefer indoor family time after sunset as temperatures drop and wind calms; keep kitchen exhaust active while cooking to prevent indoor PM2.5 spikes.`;

  const ventilationRule = aqi.crossVentilationAdvised
    ? `Best window: ${aqi.safeVentilationWindow}. Open cross-breeze windows for 20–30 minutes to dilute indoor CO₂ and cooking fumes.`
    : `Best purge window: ${aqi.safeVentilationWindow}. Outdoor PM2.5 remains elevated, so limit window opening to a quick 10-minute purge and run filtration right after.`;

  const keepSealedRule = `Keep doors, balconies, and window vents sealed during ${aqi.peakSmogWindow} (peak smog window) and whenever nearby road dust or waste smoke is visible.`;

  const purifierHack =
    profile.purifierStatus === "hepa"
      ? {
          title: "Optimize HEPA CADR & Bedroom Zoning",
          budgetTier: "HEPA / Appliance" as const,
          action:
            "Keep bedroom doors closed and run your HEPA purifier on High for 45 min before sleep, then switch to Sleep/Auto mode overnight.",
          whyThisMatters:
            "Concentrating clean-air delivery in a closed bedroom drops indoor PM2.5 by 60–80% during the 8 hours you sleep.",
        }
      : profile.purifierStatus === "diy"
        ? {
            title: "Run DIY Corsi-Rosenthal / MERV-13 Fan Filter",
            budgetTier: "Low Cost (< ₹1,500)" as const,
            action:
              "Seal gaps around your box fan and HEPA/MERV-13 replacement filter using masking tape; run continuously in the primary living/sleeping room.",
            whyThisMatters:
              "A sealed DIY fan-filter moves high CADR airflow at 1/5th the cost of commercial purifiers, capturing fine PM2.5 efficiently.",
          }
        : {
            title: "Build a Low-Cost Box-Fan Filter or Seal Window Drafts",
            budgetTier: "Low Cost (< ₹1,500)" as const,
            action:
              "Tape a ₹900–₹1,200 HEPA/MERV-13 replacement filter to a standard table/box fan, and install ₹250 foam weather-stripping on bedroom door bottoms.",
            whyThisMatters:
              "Draft sealing cuts outdoor smog infiltration by ~30%, while a basic fan-filter rapidly scrubs trapped indoor particulates.",
          };

  const commuteAlternative =
    profile.commuteMode === "car" || profile.commuteMode === "auto_cab"
      ? {
          title: "Shift 3 Commutes/Week to Metro or Electric Bus",
          swapAction: `Replace 3 days/week of your ${profile.dailyDistanceKm} km ${
            profile.commuteMode === "car" ? "car" : "cab/auto"
          } commute with Metro/Bus and set car AC to Recirculate on remaining days.`,
          whyThisMatters:
            "Passenger cars emit ~170 g CO₂/km plus brake/exhaust PM2.5 at street breathing level; Metro shifts cut personal emissions and traffic congestion.",
          estimatedImpactNote:
            "Cuts weekly commute CO₂ by 60–80% while lowering roadside exposure.",
        }
      : profile.commuteMode === "two_wheeler"
        ? {
            title: "Swap High-Traffic Two-Wheeler Trips to Metro/Bus",
            swapAction: `Use Metro/Bus on days when CPCB AQI exceeds 200 across your ${profile.dailyDistanceKm} km route, and wear a snug N95 beneath your helmet.`,
            whyThisMatters:
              "Two-wheeler riders sit directly in vehicle exhaust plumes, inhaling 2–3x higher PM2.5 and NO₂ than enclosed transit riders.",
            estimatedImpactNote: "Reduces direct tailpipe inhalation and cuts per-km CO₂ in half.",
          }
        : {
            title: "Trip-Chaining & Zero-Emission Local Errands",
            swapAction:
              "Consolidate groceries, pharmacy, and school runs into one planned loop during the safest afternoon window instead of multiple short auto/car trips.",
            whyThisMatters:
              "Short cold-start trips emit disproportionately high tailpipe pollutants per kilometer in dense Indian neighborhoods.",
            estimatedImpactNote: "Eliminates unnecessary cold-start exhaust and neighborhood smog.",
          };

  return {
    headline,
    routine: [
      {
        period: "Morning",
        timeWindow: "06:00 AM – 11:00 AM IST",
        actionTitle: morning.title,
        guidance: morning.guidance,
        maskAdvice,
        whyThisMatters: morning.why,
      },
      {
        period: "Afternoon",
        timeWindow: `${aqi.safestOutdoorWindow} (Safest Window)`,
        actionTitle: isHindi
          ? "दोपहर का सुरक्षित आउटडोर और वेंटिलेशन समय"
          : "Safest Outdoor & Quick-Ventilation Window",
        guidance: afternoonGuidance,
        maskAdvice:
          aqi.cpcbAqi > 200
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
        guidance: eveningGuidance,
        maskAdvice: "Avoid non-essential outdoor exposure; N95/N99 if stepping out",
        whyThisMatters:
          "Evening cooling traps vehicle rush-hour emissions and cooking/heating aerosols near ground level through the night.",
      },
    ],
    iaqStrategy: {
      ventilationRule,
      keepSealedRule,
      hacks: [
        purifierHack,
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
      ],
    },
    sustainableAlternatives: [
      commuteAlternative,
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
    ],
  };
}

/**
 * Generates a grounded, deterministic Q&A reply using live city AQI and user profile.
 */
export function generateFallbackChatAnswer(
  question: string,
  aqi: AqiContextInput,
  profile: UserProfile,
): string {
  const cleanQ = sanitizeUserText(question, 400).toLowerCase();
  const isHindi = profile.language === "hi";
  const maskAdvice = getMaskLabel(aqi.cpcbAqi, profile.sensitivity);

  if (
    cleanQ.includes("kid") ||
    cleanQ.includes("play") ||
    cleanQ.includes("outside") ||
    cleanQ.includes("run") ||
    cleanQ.includes("walk")
  ) {
    const safeToPlay = aqi.cpcbAqi <= 150;
    if (isHindi) {
      return `${aqi.city} में अभी CPCB AQI ${aqi.cpcbAqi} (${aqi.category}, PM2.5: ${aqi.pm25} µg/m³) है। ${
        safeToPlay
          ? `बाहर हल्की गतिविधि ${aqi.safestOutdoorWindow} के बीच की जा सकती है।`
          : `बच्चों या संवेदनशील लोगों के लिए शाम 5 बजे बाहर खेलना/दौड़ना सुरक्षित नहीं है; यदि जरूरी हो तो ${aqi.safestOutdoorWindow} में सीमित समय के लिए जाएं और ${maskAdvice} अपनाएं।`
      } पीक स्मॉग (${aqi.peakSmogWindow}) में घर के अंदर रहें।`;
    }
    return `In ${aqi.city}, live CPCB AQI is currently ${aqi.cpcbAqi} (${aqi.category}, PM2.5: ${aqi.pm25} µg/m³). ${
      safeToPlay
        ? `Light outdoor activity is reasonable today, ideally during ${aqi.safestOutdoorWindow}.`
        : `Vigorous outdoor play or running is NOT advised right now—especially near 5 PM or during peak smog (${aqi.peakSmogWindow}). Shift brief outdoor time to the safest window (${aqi.safestOutdoorWindow}), move play/exercise indoors, and follow this rule: ${maskAdvice}.`
    }`;
  }

  if (
    cleanQ.includes("indoor") ||
    cleanQ.includes("hack") ||
    cleanQ.includes("purifier") ||
    cleanQ.includes("1,000") ||
    cleanQ.includes("1000") ||
    cleanQ.includes("window") ||
    cleanQ.includes("ventilat")
  ) {
    return `For ${aqi.city} (live AQI ${aqi.cpcbAqi}, PM2.5 ${aqi.pm25} µg/m³): (1) Ventilate only during ${aqi.safeVentilationWindow} (${
      aqi.crossVentilationAdvised ? "20-min cross-breeze" : "brief 10-min CO₂ purge only"
    }) and keep windows sealed during ${aqi.peakSmogWindow}. (2) Under ₹1,000: seal bottom door gaps with ₹250 foam tape, wet-mop floors instead of dry sweeping, avoid agarbatti/mosquito coils, and always run your kitchen exhaust while cooking.`;
  }

  if (
    cleanQ.includes("commute") ||
    cleanQ.includes("travel") ||
    cleanQ.includes("car") ||
    cleanQ.includes("metro") ||
    cleanQ.includes("bike") ||
    cleanQ.includes("swap")
  ) {
    return `For your ${profile.dailyDistanceKm} km ${profile.commuteMode.replace("_", "/")} commute in ${aqi.city} (AQI ${aqi.cpcbAqi}): ${
      profile.commuteMode === "car" || profile.commuteMode === "auto_cab"
        ? "Shifting 3 days/week to Metro or Electric Bus cuts weekly commute CO₂ by ~60–80% and lowers tailpipe PM2.5. On driving days, keep cabin AC on Recirculate."
        : "Use Metro/Bus on AQI > 200 days to avoid direct roadside exhaust plumes, and wear a fitted N95 mask outdoors."
    }`;
  }

  return `Live ${aqi.city} telemetry (${aqi.fetchedAtIst}): CPCB AQI is ${aqi.cpcbAqi} (${aqi.category}), driven by ${aqi.dominantPollutant} (PM2.5: ${aqi.pm25} µg/m³, PM10: ${aqi.pm10} µg/m³). Safest outdoor window: ${aqi.safestOutdoorWindow}; peak smog to keep sealed: ${aqi.peakSmogWindow}. Recommended protection: ${maskAdvice}. Ask me about outdoor timing, low-cost indoor air hacks, or commute swaps for your profile!`;
}
