"use client";

import { MessageSquare } from "lucide-react";
import { useState } from "react";
import { useChatSession } from "@/hooks/useChatSession";
import type { AqiSnapshot, UserProfile } from "@/lib/domain/types";
import type { AqiContextInput } from "@/lib/schemas";
import { ChatForm } from "./chat/ChatForm";
import { ChatLog } from "./chat/ChatLog";
import type { JSX } from "react";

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

interface QuickPromptsProps {
  disabled: boolean;
  busy: boolean;
  onAsk: (question: string) => void;
}

const CHIP_CLASSES =
  "rounded-full border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:opacity-50 aria-disabled:opacity-50";

/** One-tap starter questions; `aria-disabled` while busy so focus is not lost. */
function QuickPrompts({ disabled, busy, onAsk }: QuickPromptsProps): JSX.Element {
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {QUICK_PROMPTS.map((chip) => (
        <button
          key={chip}
          type="button"
          disabled={disabled}
          aria-disabled={busy}
          onClick={() => onAsk(chip)}
          className={CHIP_CLASSES}
        >
          {chip}
        </button>
      ))}
    </div>
  );
}

/**
 * Grounded conversational Q&A assistant backed by /api/chat, with quick-ask prompt chips.
 */
export function AiChatPanel({ aqi, profile, aqiContext }: AiChatPanelProps): JSX.Element {
  const chat = useChatSession(aqiContext, profile);
  // Remounting the form clears typed text, as any accepted question did before the split.
  const [formKey, setFormKey] = useState(0);
  const ask = (question: string): void => void chat.ask(question);
  const askChip = (chip: string): void => {
    if (!aqiContext || chat.isSending) return;
    setFormKey((key) => key + 1);
    ask(chip);
  };

  return (
    <section
      aria-labelledby="chat-heading"
      aria-busy={chat.isSending}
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
      <QuickPrompts disabled={!aqiContext} busy={chat.isSending} onAsk={askChip} />
      <ChatLog
        turns={chat.turns}
        cityName={aqi?.location.name ?? "city"}
        language={profile.language}
      />
      <ChatForm
        key={formKey}
        canAsk={aqiContext !== null}
        isSending={chat.isSending}
        error={chat.error}
        onAsk={ask}
      />
    </section>
  );
}
