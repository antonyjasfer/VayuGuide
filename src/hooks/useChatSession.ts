"use client";

import { useEffect, useRef, useState } from "react";
import { requestJson } from "@/lib/client/api";
import { chatResponseClientSchema } from "@/lib/client/responseSchemas";
import { INPUT_LIMITS } from "@/lib/constants";
import type { UserProfile } from "@/lib/domain/types";
import type { AqiContextInput } from "@/lib/schemas";

/** One message in the visible conversation. */
export interface ChatTurn {
  readonly id: string;
  readonly role: "user" | "assistant";
  readonly content: string;
  readonly badge?: string;
}

/** State and actions exposed by {@link useChatSession}. */
export interface ChatSession {
  readonly turns: readonly ChatTurn[];
  readonly isSending: boolean;
  readonly error: string | null;
  /** Sends a question; ignored while a request is in flight or before live AQI exists. */
  readonly ask: (question: string) => Promise<void>;
}

/**
 * Previous turns sent back to the server, trimmed so each fits the per-message limit.
 * @param turns Visible conversation.
 */
export function historyFor(turns: readonly ChatTurn[]): Array<Pick<ChatTurn, "role" | "content">> {
  return turns.slice(-INPUT_LIMITS.HISTORY_SENT_TO_MODEL).map((turn) => ({
    role: turn.role,
    content: turn.content.slice(0, INPUT_LIMITS.HISTORY_MESSAGE_MAX_CHARS),
  }));
}

/**
 * Grounded chat conversation against `/api/chat` with a double-submit guard and abort on unmount.
 * @param aqiContext Live AQI context (null until AQI has loaded).
 * @param profile Household profile.
 */
export function useChatSession(
  aqiContext: AqiContextInput | null,
  profile: UserProfile,
): ChatSession {
  const [turns, setTurns] = useState<readonly ChatTurn[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A ref (not state) guards against double submits within the same render.
  const sendingRef = useRef(false);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const ask = async (question: string): Promise<void> => {
    const trimmed = question.trim();
    if (!trimmed || !aqiContext || sendingRef.current) return;
    sendingRef.current = true;
    const controller = new AbortController();
    controllerRef.current = controller;
    const history = historyFor(turns);
    setTurns((prev) => [...prev, { id: `u-${Date.now()}`, role: "user", content: trimmed }]);
    setError(null);
    setIsSending(true);

    const result = await requestJson("/api/chat", chatResponseClientSchema, {
      body: { question: trimmed, history, aqiContext, profile },
      fallbackError: "Network issue while contacting the advisor. Please try again.",
      signal: controller.signal,
    });
    sendingRef.current = false;
    if (controller.signal.aborted) return;
    if (result.ok) {
      const { answer, engineBadge } = result.data;
      setTurns((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: "assistant", content: answer, badge: engineBadge },
      ]);
    } else {
      setError(result.error);
    }
    setIsSending(false);
  };

  return { turns, isSending, error, ask };
}
