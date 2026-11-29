"use client";

import { SlidersHorizontal } from "lucide-react";
import { useId, useState, type JSX } from "react";
import { INPUT_LIMITS } from "@/lib/constants";
import type {
  CommuteMode,
  LanguagePreference,
  PersonaId,
  PurifierStatus,
  RespiratorySensitivity,
  UserProfile,
} from "@/lib/domain/types";

interface PersonaConfiguratorProps {
  profile: UserProfile;
  onChange: (updated: UserProfile) => void;
}

interface Option<T extends string> {
  readonly value: T;
  readonly label: string;
}

const PERSONA_OPTIONS: ReadonlyArray<Option<PersonaId>> = [
  { value: "family", label: "Family with Young Children" },
  { value: "commuter", label: "Daily Office Commuter" },
  { value: "senior", label: "Senior Citizen / Sensitive Health" },
  { value: "student", label: "Student / Outdoor Athlete" },
  { value: "community", label: "Community / RWA Coordinator" },
  { value: "outdoor_worker", label: "Outdoor Worker (Delivery / Construction / Vendor)" },
];

const COMMUTE_OPTIONS: ReadonlyArray<Option<CommuteMode>> = [
  { value: "car", label: "Petrol / Diesel Car" },
  { value: "two_wheeler", label: "Two-Wheeler" },
  { value: "transit", label: "Metro / Bus" },
  { value: "auto_cab", label: "Auto / Cab" },
  { value: "walk_cycle", label: "Walk / Cycle" },
  { value: "wfh", label: "Work From Home (WFH)" },
];

const PURIFIER_OPTIONS: ReadonlyArray<Option<PurifierStatus>> = [
  { value: "none", label: "None" },
  { value: "hepa", label: "HEPA Purifier" },
  { value: "diy", label: "DIY / Exhaust Only" },
];

const SENSITIVITY_OPTIONS: ReadonlyArray<Option<RespiratorySensitivity>> = [
  { value: "none", label: "None" },
  { value: "asthma", label: "Asthma / Allergy" },
  { value: "elderly_child", label: "Elderly / Young Child" },
];

const LANGUAGE_OPTIONS: ReadonlyArray<Option<LanguagePreference>> = [
  { value: "en", label: "English" },
  { value: "hi", label: "Hindi (Hinglish / Devanagari)" },
];

const FIELD_CLASSES =
  "mt-1.5 w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:border-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900";

interface SelectFieldProps<T extends string> {
  label: string;
  value: T;
  options: ReadonlyArray<Option<T>>;
  onSelect: (value: T) => void;
}

/** Labelled select whose callback only ever receives one of its declared option values. */
function SelectField<T extends string>({
  label,
  value,
  options,
  onSelect,
}: SelectFieldProps<T>): JSX.Element {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-slate-800">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => {
          const match = options.find((option) => option.value === event.target.value);
          if (match) onSelect(match.value);
        }}
        className={FIELD_CLASSES}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * Parses the distance field. Returns a whole number of km in range, or undefined for blank,
 * non-numeric or out-of-range input (which the field reports instead of silently clamping).
 * @param raw Raw input value.
 */
function parseDistanceKm(raw: string): number | undefined {
  if (raw.trim() === "") return undefined;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0 || value > INPUT_LIMITS.DAILY_DISTANCE_MAX_KM) {
    return undefined;
  }
  return Math.round(value);
}

const DISTANCE_ERROR = `Enter a distance from 0 to ${INPUT_LIMITS.DAILY_DISTANCE_MAX_KM} km.`;

interface DistanceFieldProps {
  valueKm: number;
  onCommit: (km: number) => void;
}

/**
 * Distance input that keeps the raw text while typing, commits only valid values, and reports
 * out-of-range input with a linked error instead of silently clamping (WCAG 3.3.1 / 3.3.3).
 */
function DistanceField({ valueKm, onCommit }: DistanceFieldProps): JSX.Element {
  const inputId = useId();
  const errorId = useId();
  const [draft, setDraft] = useState(String(valueKm));
  const [syncedKm, setSyncedKm] = useState(valueKm);
  // Adopt external changes (e.g. a preset) without clobbering what the user is typing.
  if (valueKm !== syncedKm) {
    setSyncedKm(valueKm);
    setDraft(String(valueKm));
  }
  const invalid = draft.trim() !== "" && parseDistanceKm(draft) === undefined;

  return (
    <div>
      <label htmlFor={inputId} className="block text-sm font-medium text-slate-800">
        Daily Round-Trip Distance (km)
      </label>
      <input
        id={inputId}
        type="number"
        inputMode="numeric"
        min={0}
        max={INPUT_LIMITS.DAILY_DISTANCE_MAX_KM}
        step={1}
        value={draft}
        aria-invalid={invalid}
        aria-describedby={invalid ? errorId : undefined}
        onChange={(event) => {
          setDraft(event.target.value);
          const km = parseDistanceKm(event.target.value);
          if (km !== undefined) onCommit(km);
        }}
        className={FIELD_CLASSES}
      />
      {invalid ? (
        <p id={errorId} role="alert" className="mt-1 text-xs font-medium text-red-900">
          {DISTANCE_ERROR}
        </p>
      ) : null}
    </div>
  );
}

/** Section heading and short explanation of what the profile changes. */
function ProfileIntro(): JSX.Element {
  return (
    <>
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
    </>
  );
}

/**
 * Accessible household and commute profile editor with explicit label associations.
 */
export function PersonaConfigurator({ profile, onChange }: PersonaConfiguratorProps): JSX.Element {
  const update = (patch: Partial<UserProfile>): void => onChange({ ...profile, ...patch });

  return (
    <section
      aria-labelledby="persona-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <ProfileIntro />
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <SelectField
          label="Household Persona"
          value={profile.persona}
          options={PERSONA_OPTIONS}
          onSelect={(persona) => update({ persona })}
        />
        <SelectField
          label="Primary Commute Mode"
          value={profile.commuteMode}
          options={COMMUTE_OPTIONS}
          onSelect={(commuteMode) => update({ commuteMode })}
        />
        <DistanceField
          valueKm={profile.dailyDistanceKm}
          onCommit={(dailyDistanceKm) => update({ dailyDistanceKm })}
        />
        <SelectField
          label="Home Purifier Status"
          value={profile.purifierStatus}
          options={PURIFIER_OPTIONS}
          onSelect={(purifierStatus) => update({ purifierStatus })}
        />
        <SelectField
          label="Respiratory Sensitivity"
          value={profile.sensitivity}
          options={SENSITIVITY_OPTIONS}
          onSelect={(sensitivity) => update({ sensitivity })}
        />
        <SelectField
          label="Advisory Language"
          value={profile.language}
          options={LANGUAGE_OPTIONS}
          onSelect={(language) => update({ language })}
        />
      </div>
    </section>
  );
}
