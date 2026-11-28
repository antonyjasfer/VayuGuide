"use client";

import { useMemo, useState } from "react";
import { useAdvisoryPlan } from "@/hooks/useAdvisoryPlan";
import { useLiveAqi } from "@/hooks/useLiveAqi";
import { toAqiContext } from "@/lib/client/context";
import { buildDecisionContext, evaluateDecisions } from "@/lib/domain/decisions";
import { calculateDirectImpact } from "@/lib/domain/impact";
import type { EvaluatorPreset, GeocodeLocation, UserProfile } from "@/lib/domain/types";
import { DEFAULT_PRESET } from "@/lib/presets";
import { AdvisoryTabs } from "./AdvisoryTabs";
import { AiChatPanel } from "./AiChatPanel";
import { AqiOverview } from "./AqiOverview";
import { DecisionPanel } from "./DecisionPanel";
import { ErrorBoundary } from "./ErrorBoundary";
import { ImpactBreakdown } from "./ImpactBreakdown";
import { LocationSelector } from "./LocationSelector";
import { PersonaConfigurator } from "./PersonaConfigurator";

function WorkspaceContent() {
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

  const statusMessage = live.isLoading
    ? `Loading live AQI for ${location.name}…`
    : live.aqi
      ? `Live AQI for ${live.aqi.location.name}: ${live.aqi.cpcbAqi}, ${live.aqi.category}.`
      : "";

  return (
    <div className="space-y-6">
      <p role="status" className="sr-only">
        {statusMessage}
      </p>

      <LocationSelector
        activeLocation={location}
        activePresetId={activePresetId}
        isLoadingAqi={live.isLoading}
        onSelectLocation={(loc) => {
          setActivePresetId(null);
          setLocation(loc);
        }}
        onSelectPreset={(preset: EvaluatorPreset) => {
          setActivePresetId(preset.id);
          setLocation(preset.location);
          setProfile(preset.profile);
        }}
      />

      <AqiOverview
        aqi={live.aqi}
        isLoading={live.isLoading}
        error={live.error}
        onRefresh={live.refresh}
      />

      <DecisionPanel decision={decision} dataAvailable={hasReadings} />

      <PersonaConfigurator
        profile={profile}
        onChange={(updated) => {
          setActivePresetId(null);
          setProfile(updated);
        }}
      />

      <ImpactBreakdown impact={impact} />

      <AdvisoryTabs
        advisory={plan.advisory}
        isLoading={plan.isLoading}
        error={plan.error}
        onRegenerate={plan.regenerate}
        language={profile.language}
      />

      <AiChatPanel aqi={live.aqi} profile={profile} aqiContext={aqiContext} />
    </div>
  );
}

/**
 * Interactive VayuGuide workspace wrapped in a React error boundary.
 */
export function VayuGuideWorkspace() {
  return (
    <ErrorBoundary>
      <WorkspaceContent />
    </ErrorBoundary>
  );
}
