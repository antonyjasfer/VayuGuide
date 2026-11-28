import type { EvaluatorPreset } from "@/lib/domain/types";

/** Default scenario: Delhi winter smog with a sensitive family household. */
export const DEFAULT_PRESET: EvaluatorPreset = {
  id: "delhi-family",
  label: "Delhi Winter Smog — Family with 2 Young Kids",
  shortTag: "Delhi · Family",
  location: {
    id: 1273294,
    name: "New Delhi",
    state: "Delhi",
    country: "India",
    latitude: 28.6139,
    longitude: 77.209,
    displayName: "New Delhi, Delhi",
  },
  profile: {
    persona: "family",
    commuteMode: "car",
    dailyDistanceKm: 14,
    purifierStatus: "hepa",
    sensitivity: "elderly_child",
    language: "en",
  },
};

/** One-click evaluator scenarios covering distinct personas and cities. */
export const EVALUATOR_PRESETS: readonly EvaluatorPreset[] = [
  DEFAULT_PRESET,
  {
    id: "mumbai-commuter",
    label: "Mumbai — Daily Office Commuter (18 km Petrol Car)",
    shortTag: "Mumbai · Commuter",
    location: {
      id: 1275339,
      name: "Mumbai",
      state: "Maharashtra",
      country: "India",
      latitude: 19.076,
      longitude: 72.8777,
      displayName: "Mumbai, Maharashtra",
    },
    profile: {
      persona: "commuter",
      commuteMode: "car",
      dailyDistanceKm: 18,
      purifierStatus: "none",
      sensitivity: "none",
      language: "en",
    },
  },
  {
    id: "kolkata-senior",
    label: "Kolkata — Senior Citizen with Asthma Sensitivity",
    shortTag: "Kolkata · Senior",
    location: {
      id: 1275004,
      name: "Kolkata",
      state: "West Bengal",
      country: "India",
      latitude: 22.5726,
      longitude: 88.3639,
      displayName: "Kolkata, West Bengal",
    },
    profile: {
      persona: "senior",
      commuteMode: "wfh",
      dailyDistanceKm: 2,
      purifierStatus: "diy",
      sensitivity: "asthma",
      language: "en",
    },
  },
  {
    id: "bengaluru-student",
    label: "Bengaluru — College Student & Evening Runner",
    shortTag: "Bengaluru · Student",
    location: {
      id: 1277333,
      name: "Bengaluru",
      state: "Karnataka",
      country: "India",
      latitude: 12.9716,
      longitude: 77.5946,
      displayName: "Bengaluru, Karnataka",
    },
    profile: {
      persona: "student",
      commuteMode: "two_wheeler",
      dailyDistanceKm: 10,
      purifierStatus: "none",
      sensitivity: "none",
      language: "en",
    },
  },
  {
    id: "hyderabad-delivery",
    label: "Hyderabad — Two-Wheeler Delivery Rider (Outdoor Shift)",
    shortTag: "Hyderabad · Rider",
    location: {
      id: 1269843,
      name: "Hyderabad",
      state: "Telangana",
      country: "India",
      latitude: 17.385,
      longitude: 78.4867,
      displayName: "Hyderabad, Telangana",
    },
    profile: {
      persona: "outdoor_worker",
      commuteMode: "two_wheeler",
      dailyDistanceKm: 60,
      purifierStatus: "none",
      sensitivity: "none",
      language: "en",
    },
  },
];
