"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { MessageSquare, Send } from "lucide-react";
import type { AqiSnapshot, UserProfile } from "@/lib/domain/types";
import { requestJson } from "@/lib/client/api";
import { INPUT_LIMITS } from "@/lib/constants";
import { chatResponseClientSchema } from "@/lib/client/responseSchemas";
import type { AqiContextInput } from "@/lib/schemas";

interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  content: string;
  badge?: string;
}

interface AiChatPanelProps {
  aqi: AqiSnapshot | null;
  profile: UserProfile;
  aqiContext: AqiContextInput | null;
}

const QUICK_PROMPTS = [
  "Is it safe for my kids to play outside at 5 PM?",
  "Low-cost indoor air hacks under ₹1,000",
  "Best commute swap for my route today",
];

/**
 * Grounded conversational Q&A assistant backed by /api/chat and quick-ask prompt chips.
 */
export function AiChatPanel({ aqi, profile, aqiContext }: AiChatPanelProps) {
  const inputId = useId();
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();
  const counterId = useId();
  // A ref (not state) guards against double submits within the same render.
  const sendingRef = useRef(false);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const submitQuestion = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || !aqiContext || sendingRef.current) {
      return;
    }
    sendingRef.current = true;
    const controller = new AbortController();
    controllerRef.current = controller;

    const userTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
    };

    // Long answers are trimmed so history always fits the server's per-message limit.
    const nextHistory = turns.slice(-INPUT_LIMITS.HISTORY_SENT_TO_MODEL).map((t) => ({
      role: t.role,
      content: t.content.slice(0, INPUT_LIMITS.HISTORY_MESSAGE_MAX_CHARS),
    }));
    setTurns((prev) => [...prev, userTurn]);
    setQuestion("");
    setError(null);
    setIsSending(true);

    const result = await requestJson("/api/chat", chatResponseClientSchema, {
      body: { question: trimmed, history: nextHistory, aqiContext, profile },
      fallbackError: "Network issue while contacting the advisor. Please try again.",
      signal: controller.signal,
    });
    sendingRef.current = false;
    if (controller.signal.aborted) return;
    if (result.ok) {
      setTurns((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: result.data.answer,
          badge: result.data.engineBadge,
        },
      ]);
    } else {
      setError(result.error);
    }
    setIsSending(false);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitQuestion(question);
  };

  return (
    <section
      aria-labelledby="chat-heading"
      aria-busy={isSending}
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-slate-800" aria-hidden="true" />
          <h2 id="chat-heading" className="text-base font-semibold text-slate-900">
            Ask VayuGuide (Grounded Live Q&amp;A)
          </h2>
        </div>
        {aqi ? (
          <span className="text-xs font-medium text-slate-700">
            Grounded in {aqi.location.name} AQI {aqi.cpcbAqi} ({aqi.category})
          </span>
        ) : null}
      </div>

      <p className="mt-1 text-sm text-slate-700">
        Ask specific questions about outdoor timing, school/office commutes, or low-cost indoor air
        protection.
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={!aqiContext}
            aria-disabled={isSending}
            onClick={() => void submitQuestion(chip)}
            className="rounded-full border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:opacity-50 aria-disabled:opacity-50"
          >
            {chip}
          </button>
        ))}
      </div>

      <div
        role="log"
        aria-live="polite"
        aria-label="Conversation with VayuGuide"
        tabIndex={0}
        className="mt-4 max-h-72 space-y-3 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/70 p-4"
      >
        {turns.length === 0 ? (
          <p className="text-sm text-slate-700">
            Select a quick prompt above or type your own question below. Responses cite live{" "}
            {aqi?.location.name ?? "city"} telemetry directly.
          </p>
        ) : (
          turns.map((turn) => (
            <div
              key={turn.id}
              className={`rounded-lg p-3 text-sm ${
                turn.role === "user"
                  ? "ml-6 border border-slate-300 bg-white text-slate-900"
                  : "mr-6 border border-slate-200 bg-slate-900 text-white"
              }`}
            >
              <div className="mb-1 flex items-center justify-between gap-2 text-xs opacity-80">
                <span className="font-semibold">{turn.role === "user" ? "You" : "VayuGuide"}</span>
                {turn.badge ? <span>{turn.badge}</span> : null}
              </div>
              <p
                className="whitespace-pre-line leading-relaxed"
                lang={turn.role === "assistant" ? profile.language : undefined}
              >
                {turn.content}
              </p>
            </div>
          ))
        )}
      </div>

      {error ? (
        <div
          id={errorId}
          role="alert"
          className="mt-3 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-900"
        >
          {error}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-3 flex flex-col gap-2 sm:flex-row">
        <div className="flex-1">
          <label htmlFor={inputId} className="sr-only">
            Ask an air quality question
          </label>
          <input
            id={inputId}
            type="text"
            maxLength={INPUT_LIMITS.QUESTION_MAX_CHARS}
            aria-describedby={error ? `${errorId} ${counterId}` : counterId}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about outdoor play, mask grades, cooking fumes, or commute swaps..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 focus-visible:border-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
          />
          <p id={counterId} className="mt-1 text-xs text-slate-700">
            {question.length} of {INPUT_LIMITS.QUESTION_MAX_CHARS} characters
          </p>
        </div>
        <button
          type="submit"
          disabled={!aqiContext || question.trim().length === 0}
          aria-disabled={isSending}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:opacity-50"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          {isSending ? "Thinking..." : "Ask"}
        </button>
      </form>
    </section>
  );
}
