"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AqiSnapshot, EvaluatorPreset, GeocodeLocation, UserProfile } from "@/lib/aqi/types";
import type { AqiContextInput, RecommendationsResponsePayload } from "@/lib/ai/schemas";
import { calculateDirectImpact } from "@/lib/impact/calculator";
import { DEFAULT_PRESET } from "@/lib/presets";
import { ErrorBoundary } from "./ErrorBoundary";
import { LocationSelector } from "./LocationSelector";
import { AqiOverview } from "./AqiOverview";
import { PersonaConfigurator } from "./PersonaConfigurator";
import { ImpactBreakdown } from "./ImpactBreakdown";
import { AdvisoryTabs } from "./AdvisoryTabs";
import { AiChatPanel } from "./AiChatPanel";

interface VayuGuideWorkspaceProps {
  initialAqi?: AqiSnapshot | null;
  initialAdvisory?: RecommendationsResponsePayload | null;
}

function toAqiContext(aqi: AqiSnapshot): AqiContextInput {
  return {
    city: aqi.location.name,
    state: aqi.location.state,
    latitude: aqi.location.latitude,
    longitude: aqi.location.longitude,
    cpcbAqi: aqi.cpcbAqi,
    category: aqi.category,
    dominantPollutant: aqi.dominantPollutant,
    pm25: Number((aqi.readings.pm2_5 ?? 0).toFixed(1)),
    pm10: Number((aqi.readings.pm10 ?? 0).toFixed(1)),
    no2:
      aqi.readings.nitrogen_dioxide !== null && aqi.readings.nitrogen_dioxide !== undefined
        ? Number(aqi.readings.nitrogen_dioxide.toFixed(1))
        : undefined,
    safestOutdoorWindow: `${aqi.windows.safestOutdoorWindow.startLabel}–${aqi.windows.safestOutdoorWindow.endLabel}`,
    safeVentilationWindow: `${aqi.windows.safeVentilationWindow.startLabel}–${aqi.windows.safeVentilationWindow.endLabel}`,
    peakSmogWindow: `${aqi.windows.peakSmogWindow.startLabel}–${aqi.windows.peakSmogWindow.endLabel}`,
    crossVentilationAdvised: aqi.windows.crossVentilationAdvised,
    fetchedAtIst: aqi.fetchedAtIst,
  };
}

function WorkspaceContent({ initialAqi = null, initialAdvisory = null }: VayuGuideWorkspaceProps) {
  const [activePresetId, setActivePresetId] = useState<string | null>(DEFAULT_PRESET.id);
  const [location, setLocation] = useState<GeocodeLocation>(DEFAULT_PRESET.location);
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PRESET.profile);

  const [aqi, setAqi] = useState<AqiSnapshot | null>(initialAqi);
  const [isLoadingAqi, setIsLoadingAqi] = useState<boolean>(!initialAqi);
  const [aqiError, setAqiError] = useState<string | null>(null);

  const [advisory, setAdvisory] = useState<RecommendationsResponsePayload | null>(initialAdvisory);
  const [isLoadingAdvisory, setIsLoadingAdvisory] = useState<boolean>(false);
  const [advisoryError, setAdvisoryError] = useState<string | null>(null);

  const aqiAbortRef = useRef<AbortController | null>(null);
  const advisoryAbortRef = useRef<AbortController | null>(null);
  const skipFirstFetchRef = useRef<boolean>(Boolean(initialAqi));
  const skipFirstAdvisoryRef = useRef<boolean>(Boolean(initialAdvisory));

  const fetchLiveAqi = useCallback(async (loc: GeocodeLocation) => {
    aqiAbortRef.current?.abort();
    const controller = new AbortController();
    aqiAbortRef.current = controller;

    setIsLoadingAqi(true);
    setAqiError(null);

    try {
      const params = new URLSearchParams({
        lat: String(loc.latitude),
        lon: String(loc.longitude),
        city: loc.name,
        state: loc.state,
      });
      const response = await fetch(`/api/aqi?${params.toString()}`, {
        signal: controller.signal,
      });
      if (!response.ok) {
        const errData = (await response.json().catch(() => ({}))) as { error?: string };
        setAqiError(errData.error ?? "Failed to fetch live AQI data.");
        return;
      }
      const snapshot = (await response.json()) as AqiSnapshot;
      setAqi(snapshot);
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setAqiError("Unable to reach the live AQI service. Please retry.");
      }
    } finally {
      setIsLoadingAqi(false);
    }
  }, []);

  const aqiContext = useMemo(() => (aqi ? toAqiContext(aqi) : null), [aqi]);

  const fetchAdvisoryPlan = useCallback(
    async (ctx: AqiContextInput, userProfile: UserProfile) => {
      advisoryAbortRef.current?.abort();
      const controller = new AbortController();
      advisoryAbortRef.current = controller;

      setIsLoadingAdvisory(true);
      setAdvisoryError(null);

      try {
        const response = await fetch("/api/recommendations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            aqiContext: ctx,
            profile: userProfile,
          }),
        });
        if (!response.ok) {
          const errData = (await response.json().catch(() => ({}))) as { error?: string };
          setAdvisoryError(errData.error ?? "Unable to generate advisory recommendations.");
          return;
        }
        const payload = (await response.json()) as RecommendationsResponsePayload;
        setAdvisory(payload);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setAdvisoryError("Network error while updating your advisory plan.");
        }
      } finally {
        setIsLoadingAdvisory(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (skipFirstFetchRef.current) {
      skipFirstFetchRef.current = false;
      return;
    }
    void fetchLiveAqi(location);
    return () => {
      aqiAbortRef.current?.abort();
    };
  }, [location, fetchLiveAqi]);

  useEffect(() => {
    if (!aqiContext) {
      return;
    }
    if (skipFirstAdvisoryRef.current) {
      skipFirstAdvisoryRef.current = false;
      return;
    }
    void fetchAdvisoryPlan(aqiContext, profile);
    return () => {
      advisoryAbortRef.current?.abort();
    };
  }, [aqiContext, profile, fetchAdvisoryPlan]);

  const impact = useMemo(() => (aqi ? calculateDirectImpact(aqi, profile) : null), [aqi, profile]);

  const handleSelectLocation = (loc: GeocodeLocation) => {
    setActivePresetId(null);
    setLocation(loc);
  };

  const handleSelectPreset = (preset: EvaluatorPreset) => {
    setActivePresetId(preset.id);
    setLocation(preset.location);
    setProfile(preset.profile);
  };

  return (
    <div className="space-y-6">
      <LocationSelector
        activeLocation={location}
        activePresetId={activePresetId}
        isLoadingAqi={isLoadingAqi}
        onSelectLocation={handleSelectLocation}
        onSelectPreset={handleSelectPreset}
      />

      <AqiOverview
        aqi={aqi}
        isLoading={isLoadingAqi}
        error={aqiError}
        onRefresh={() => void fetchLiveAqi(location)}
      />

      <PersonaConfigurator
        profile={profile}
        onChange={(updated) => {
          setActivePresetId(null);
          setProfile(updated);
        }}
      />

      <ImpactBreakdown impact={impact} />

      <AdvisoryTabs
        advisory={advisory}
        isLoading={isLoadingAdvisory}
        error={advisoryError}
        onRegenerate={() => {
          if (aqiContext) {
            void fetchAdvisoryPlan(aqiContext, profile);
          }
        }}
      />

      <AiChatPanel aqi={aqi} profile={profile} aqiContext={aqiContext} />
    </div>
  );
}

/**
 * Interactive VayuGuide workspace wrapped in a React Error Boundary.
 */
export function VayuGuideWorkspace(props: VayuGuideWorkspaceProps) {
  return (
    <ErrorBoundary>
      <WorkspaceContent {...props} />
    </ErrorBoundary>
  );
}
