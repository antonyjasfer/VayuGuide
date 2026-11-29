"use client";

import { useWorkspace } from "@/hooks/useWorkspace";
import { AdvisoryTabs } from "./AdvisoryTabs";
import { AiChatPanel } from "./AiChatPanel";
import { AqiOverview } from "./AqiOverview";
import { DecisionPanel } from "./DecisionPanel";
import { ErrorBoundary } from "./ErrorBoundary";
import { ImpactBreakdown } from "./ImpactBreakdown";
import { LocationSelector } from "./LocationSelector";
import { PersonaConfigurator } from "./PersonaConfigurator";
import type { JSX } from "react";

function WorkspaceContent(): JSX.Element {
  const ws = useWorkspace();
  const { live, plan, profile } = ws;

  return (
    <div className="space-y-6">
      <p role="status" className="sr-only">
        {ws.statusMessage}
      </p>
      <LocationSelector
        activeLocation={ws.location}
        activePresetId={ws.activePresetId}
        isLoadingAqi={live.isLoading}
        onSelectLocation={ws.selectLocation}
        onSelectPreset={ws.selectPreset}
      />
      <AqiOverview
        aqi={live.aqi}
        isLoading={live.isLoading}
        error={live.error}
        onRefresh={live.refresh}
      />
      <DecisionPanel decision={ws.decision} dataAvailable={ws.hasReadings} />
      <PersonaConfigurator profile={profile} onChange={ws.updateProfile} />
      <ImpactBreakdown impact={ws.impact} />
      <AdvisoryTabs
        advisory={plan.advisory}
        isLoading={plan.isLoading}
        error={plan.error}
        onRegenerate={plan.regenerate}
        language={profile.language}
      />
      <AiChatPanel aqi={live.aqi} profile={profile} aqiContext={ws.aqiContext} />
    </div>
  );
}

/**
 * Interactive VayuGuide workspace wrapped in a React error boundary.
 */
export function VayuGuideWorkspace(): JSX.Element {
  return (
    <ErrorBoundary>
      <WorkspaceContent />
    </ErrorBoundary>
  );
}
