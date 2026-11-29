import { Send } from "lucide-react";
import { useId, useState, type FormEvent, type JSX } from "react";
import { INPUT_LIMITS } from "@/lib/constants";

const INPUT_CLASSES =
  "w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 focus-visible:border-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900";
const ASK_CLASSES =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:opacity-50";
const ERROR_CLASSES =
  "mt-3 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-900";

interface ChatFormProps {
  canAsk: boolean;
  isSending: boolean;
  error: string | null;
  onAsk: (question: string) => void;
}

/** Question input with a linked error, a live character counter and the Ask button. */
export function ChatForm({ canAsk, isSending, error, onAsk }: ChatFormProps): JSX.Element {
  const [question, setQuestion] = useState("");
  const inputId = useId();
  const errorId = useId();
  const counterId = useId();

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    // Typed text is kept (not sent) while an answer is still loading.
    if (!canAsk || isSending) return;
    onAsk(question);
    setQuestion("");
  };

  return (
    <>
      {error ? (
        <div id={errorId} role="alert" className={ERROR_CLASSES}>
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
            className={INPUT_CLASSES}
          />
          <p id={counterId} className="mt-1 text-xs text-slate-700">
            {question.length} of {INPUT_LIMITS.QUESTION_MAX_CHARS} characters
          </p>
        </div>
        <button
          type="submit"
          disabled={!canAsk || question.trim().length === 0}
          aria-disabled={isSending}
          className={ASK_CLASSES}
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          {isSending ? "Thinking..." : "Ask"}
        </button>
      </form>
    </>
  );
}
