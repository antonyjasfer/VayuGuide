"use client";

import { useMemo, useState } from "react";
import { toAqiContext } from "@/lib/client/context";
import {
  buildDecisionContext,
  evaluateDecisions,
  type DecisionResult,
} from "@/lib/domain/decisions";
import { calculateDirectImpact, type ImpactBreakdownResult } from "@/lib/domain/impact";
import type {
  AqiSnapshot,
  EvaluatorPreset,
  GeocodeLocation,
  UserProfile,
} from "@/lib/domain/types";
import { DEFAULT_PRESET } from "@/lib/presets";
import type { AqiContextInput } from "@/lib/schemas";
import { useAdvisoryPlan, type AdvisoryPlanState } from "./useAdvisoryPlan";
import { useLiveAqi, type LiveAqiState } from "./useLiveAqi";

/**
 * One short screen-reader status line describing the live AQI state.
 * @param isLoading Whether a lookup is in flight.
 * @param aqi Current snapshot, if any.
 * @param locationName Name of the location being loaded.
 */
export function liveStatusMessage(
  isLoading: boolean,
  aqi: AqiSnapshot | null,
  locationName: string,
): string {
  if (isLoading) return `Loading live AQI for ${locationName}…`;
  if (!aqi) return "";
  return `Live AQI for ${aqi.location.name}: ${aqi.cpcbAqi}, ${aqi.category}.`;
}

/** Everything the workspace renders, derived from location, profile and live data. */
export interface WorkspaceState {
  readonly location: GeocodeLocation;
  readonly profile: UserProfile;
  readonly activePresetId: string | null;
  readonly live: LiveAqiState;
  readonly hasReadings: boolean;
  readonly aqiContext: AqiContextInput | null;
  readonly plan: AdvisoryPlanState;
  readonly impact: ImpactBreakdownResult | null;
  readonly decision: DecisionResult | null;
  readonly statusMessage: string;
  readonly selectLocation: (location: GeocodeLocation) => void;
  readonly selectPreset: (preset: EvaluatorPreset) => void;
  readonly updateProfile: (profile: UserProfile) => void;
}

/**
 * Workspace container state: selected location/profile, live AQI, the advisory plan and the
 * derived impact and decision results.
 */
export function useWorkspace(): WorkspaceState {
  const [activePresetId, setActivePresetId] = useState<string | null>(DEFAULT_PRESET.id);
  const [location, setLocation] = useState<GeocodeLocation>(DEFAULT_PRESET.location);
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PRESET.profile);

  const live = useLiveAqi(location);
  const hasReadings = live.aqi?.dataAvailable !== false;
  // No readings → no plan request: AQI 0 would otherwise be read as "clean air".
  const aqiContext = useMemo(
    () => (live.aqi && hasReadings ? toAqiContext(live.aqi) : null),
    [live.aqi, hasReadings],
  );
  const plan = useAdvisoryPlan(aqiContext, profile);
  const impact = useMemo(
    () => (live.aqi ? calculateDirectImpact(live.aqi, profile) : null),
    [live.aqi, profile],
  );
  const decision = useMemo(
    () => (live.aqi ? evaluateDecisions(buildDecisionContext(live.aqi, profile)) : null),
    [live.aqi, profile],
  );

  return {
    location,
    profile,
    activePresetId,
    live,
    hasReadings,
    aqiContext,
    plan,
    impact,
    decision,
    statusMessage: liveStatusMessage(live.isLoading, live.aqi, location.name),
    selectLocation: (next) => {
      setActivePresetId(null);
      setLocation(next);
    },
    selectPreset: (preset) => {
      setActivePresetId(preset.id);
      setLocation(preset.location);
      setProfile(preset.profile);
    },
    updateProfile: (next) => {
      setActivePresetId(null);
      setProfile(next);
    },
  };
}
