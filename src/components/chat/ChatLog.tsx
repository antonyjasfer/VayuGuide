import type { ChatTurn } from "@/hooks/useChatSession";
import type { LanguagePreference } from "@/lib/domain/types";
import type { JSX } from "react";

interface ChatLogProps {
  turns: readonly ChatTurn[];
  cityName: string;
  language: LanguagePreference;
}

const BUBBLE: Readonly<Record<ChatTurn["role"], string>> = {
  user: "ml-6 border border-slate-300 bg-white text-slate-900",
  assistant: "mr-6 border border-slate-200 bg-slate-900 text-white",
};

/** Scrollable, keyboard-focusable conversation log announced politely to screen readers. */
export function ChatLog({ turns, cityName, language }: ChatLogProps): JSX.Element {
  return (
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
          {cityName} telemetry directly.
        </p>
      ) : (
        turns.map((turn) => (
          <div key={turn.id} className={`rounded-lg p-3 text-sm ${BUBBLE[turn.role]}`}>
            <div className="mb-1 flex items-center justify-between gap-2 text-xs opacity-80">
              <span className="font-semibold">{turn.role === "user" ? "You" : "VayuGuide"}</span>
              {turn.badge ? <span>{turn.badge}</span> : null}
            </div>
            <p
              className="whitespace-pre-line leading-relaxed"
              lang={turn.role === "assistant" ? language : undefined}
            >
              {turn.content}
            </p>
          </div>
        ))
      )}
    </div>
  );
}
