"use client";

import { useId } from "react";
import { SlidersHorizontal } from "lucide-react";
import type {
  CommuteMode,
  LanguagePreference,
  PersonaId,
  PurifierStatus,
  RespiratorySensitivity,
  UserProfile,
} from "@/lib/aqi/types";

interface PersonaConfiguratorProps {
  profile: UserProfile;
  onChange: (updated: UserProfile) => void;
}

const PERSONA_OPTIONS: Array<{ value: PersonaId; label: string }> = [
  { value: "family", label: "Family with Young Children" },
  { value: "commuter", label: "Daily Office Commuter" },
  { value: "senior", label: "Senior Citizen / Sensitive Health" },
  { value: "student", label: "Student / Outdoor Athlete" },
  { value: "community", label: "Community / RWA Coordinator" },
];

const COMMUTE_OPTIONS: Array<{ value: CommuteMode; label: string }> = [
  { value: "car", label: "Petrol / Diesel Car" },
  { value: "two_wheeler", label: "Two-Wheeler" },
  { value: "transit", label: "Metro / Bus" },
  { value: "auto_cab", label: "Auto / Cab" },
  { value: "walk_cycle", label: "Walk / Cycle" },
  { value: "wfh", label: "Work From Home (WFH)" },
];

const PURIFIER_OPTIONS: Array<{ value: PurifierStatus; label: string }> = [
  { value: "none", label: "None" },
  { value: "hepa", label: "HEPA Purifier" },
  { value: "diy", label: "DIY / Exhaust Only" },
];

const SENSITIVITY_OPTIONS: Array<{ value: RespiratorySensitivity; label: string }> = [
  { value: "none", label: "None" },
  { value: "asthma", label: "Asthma / Allergy" },
  { value: "elderly_child", label: "Elderly / Young Child" },
];

const LANGUAGE_OPTIONS: Array<{ value: LanguagePreference; label: string }> = [
  { value: "en", label: "English" },
  { value: "hi", label: "Hindi (Hinglish / Devanagari)" },
];

/**
 * Accessible household and commute profile editor with explicit label associations.
 */
export function PersonaConfigurator({ profile, onChange }: PersonaConfiguratorProps) {
  const personaId = useId();
  const commuteId = useId();
  const distanceId = useId();
  const purifierId = useId();
  const sensitivityId = useId();
  const languageId = useId();

  return (
    <section
      aria-labelledby="persona-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex items-center gap-2">
        <SlidersHorizontal className="h-4 w-4 text-slate-800" aria-hidden="true" />
        <h2 id="persona-heading" className="text-base font-semibold text-slate-900">
          Household &amp; Commute Profile
        </h2>
      </div>
      <p className="mt-0.5 text-sm text-slate-700">
        Customize your routine, indoor setup, and sensitivity to recalculate health and emission
        savings in real time.
      </p>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label htmlFor={personaId} className="block text-sm font-medium text-slate-800">
            Household Persona
          </label>
          <select
            id={personaId}
            value={profile.persona}
            onChange={(e) => onChange({ ...profile, persona: e.target.value as PersonaId })}
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:border-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
          >
            {PERSONA_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor={commuteId} className="block text-sm font-medium text-slate-800">
            Primary Commute Mode
          </label>
          <select
            id={commuteId}
            value={profile.commuteMode}
            onChange={(e) => onChange({ ...profile, commuteMode: e.target.value as CommuteMode })}
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:border-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
          >
            {COMMUTE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor={distanceId} className="block text-sm font-medium text-slate-800">
            Daily Round-Trip Distance (km)
          </label>
          <input
            id={distanceId}
            type="number"
            min={0}
            max={150}
            step={1}
            value={profile.dailyDistanceKm}
            onChange={(e) => {
              const val = Number.parseFloat(e.target.value);
              const clamped = Number.isFinite(val)
                ? Math.min(150, Math.max(0, Math.round(val)))
                : 0;
              onChange({ ...profile, dailyDistanceKm: clamped });
            }}
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:border-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
          />
        </div>

        <div>
          <label htmlFor={purifierId} className="block text-sm font-medium text-slate-800">
            Home Purifier Status
          </label>
          <select
            id={purifierId}
            value={profile.purifierStatus}
            onChange={(e) =>
              onChange({ ...profile, purifierStatus: e.target.value as PurifierStatus })
            }
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:border-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
          >
            {PURIFIER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor={sensitivityId} className="block text-sm font-medium text-slate-800">
            Respiratory Sensitivity
          </label>
          <select
            id={sensitivityId}
            value={profile.sensitivity}
            onChange={(e) =>
              onChange({ ...profile, sensitivity: e.target.value as RespiratorySensitivity })
            }
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:border-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
          >
            {SENSITIVITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor={languageId} className="block text-sm font-medium text-slate-800">
            Advisory Language
          </label>
          <select
            id={languageId}
            value={profile.language}
            onChange={(e) =>
              onChange({ ...profile, language: e.target.value as LanguagePreference })
            }
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:border-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
          >
            {LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>
    </section>
  );
}
