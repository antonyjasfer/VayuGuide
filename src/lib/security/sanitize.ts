const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const WHITESPACE_RUN = /\s+/g;
/** Characters that could forge prompt delimiters such as `</user_question>`. */
const ANGLE_BRACKETS = /[<>]/g;

/**
 * Strips ASCII control characters, collapses whitespace runs, trims and truncates.
 * @param input Untrusted text.
 * @param maxLength Maximum length kept (at least 1).
 */
export function sanitizeUserText(input: string, maxLength: number = 500): string {
  return input
    .replace(CONTROL_CHARS, "")
    .replace(WHITESPACE_RUN, " ")
    .trim()
    .slice(0, Math.max(1, maxLength));
}

/**
 * Sanitises text destined for an LLM prompt: {@link sanitizeUserText} plus removal of
 * angle brackets, so user text can never close or open the prompt's XML-style delimiters.
 * @param input Untrusted text.
 * @param maxLength Maximum length kept.
 */
export function sanitizeForPrompt(input: string, maxLength: number): string {
  return sanitizeUserText(input.replace(ANGLE_BRACKETS, " "), maxLength);
}
