/**
 * Rule-based advisor: the deterministic plan and chat answers VayuGuide serves when Gemini is not
 * used. Implementation lives in `./advisor/`; this module is the stable import path.
 */
export { generateFallbackAdvisoryPlan } from "./advisor/plan";
export { generateFallbackChatAnswer } from "./advisor/chat";
