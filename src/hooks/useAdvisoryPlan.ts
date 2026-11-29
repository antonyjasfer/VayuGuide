"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { requestJson } from "@/lib/client/api";
import { recommendationsResponseClientSchema } from "@/lib/client/responseSchemas";
import { TIMING } from "@/lib/constants";
import type { UserProfile } from "@/lib/domain/types";
import type { AqiContextInput, RecommendationsResponsePayload } from "@/lib/schemas";

/** State exposed by {@link useAdvisoryPlan}. */
export interface AdvisoryPlanState {
  readonly advisory: RecommendationsResponsePayload | null;
  readonly isLoading: boolean;
  readonly error: string | null;
  readonly regenerate: () => void;
}

/**
 * Requests a personalised advisory plan once the live context or profile has been stable for
 * a short debounce, aborting stale requests so a fast profile edit never shows an outdated plan.
 * @param context Live AQI context (null until AQI has loaded).
 * @param profile Household profile.
 */
export function useAdvisoryPlan(
  context: AqiContextInput | null,
  profile: UserProfile,
): AdvisoryPlanState {
  const [advisory, setAdvisory] = useState<RecommendationsResponsePayload | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  const load = useCallback(async (ctx: AqiContextInput, userProfile: UserProfile) => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setIsLoading(true);
    setError(null);
    const result = await requestJson("/api/recommendations", recommendationsResponseClientSchema, {
      body: { aqiContext: ctx, profile: userProfile },
      fallbackError: "Unable to generate advisory recommendations.",
      signal: controller.signal,
    });
    if (controller.signal.aborted) return;
    if (result.ok) {
      setAdvisory(result.data);
    } else if (!result.aborted) {
      setError(result.error);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    if (!context) return undefined;
    const timer = window.setTimeout(() => void load(context, profile), TIMING.ADVISORY_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      controllerRef.current?.abort();
    };
  }, [context, profile, load]);

  const regenerate = useCallback(() => {
    if (context) void load(context, profile);
  }, [context, profile, load]);

  return { advisory, isLoading, error, regenerate };
}
