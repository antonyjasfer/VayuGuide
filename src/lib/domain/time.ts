import { IST_TIME_ZONE } from "@/lib/constants";

const DEFAULT_HOUR = 12;
const HOURS_PER_DAY = 24;

const timestampFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: IST_TIME_ZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});
const hour24Formatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: IST_TIME_ZONE,
  hour: "2-digit",
  hour12: false,
});
const hour12Formatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: IST_TIME_ZONE,
  hour: "2-digit",
  hour12: true,
});

/**
 * Formats a date in Indian Standard Time, e.g. "27 Nov 2026, 02:15 pm IST".
 * @param date Moment to format (defaults to now).
 */
export function formatIstTimestamp(date: Date = new Date()): string {
  return `${timestampFormatter.format(date)} IST`;
}

/**
 * Returns the IST hour of a moment (0–23).
 * @param date Moment to inspect.
 */
export function getIstHour(date: Date): number {
  return Number.parseInt(hour24Formatter.format(date), 10) % HOURS_PER_DAY;
}

/**
 * Extracts the IST hour (0–23) and a readable label ("02 PM") from an ISO timestamp.
 * Invalid input yields noon so downstream window maths stays well defined.
 * @param isoString ISO-8601 timestamp, ideally with an offset.
 */
export function getIstHourInfo(isoString: string): { hourIst: number; hourLabelIst: string } {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return { hourIst: DEFAULT_HOUR, hourLabelIst: "12 PM" };
  }
  return {
    hourIst: getIstHour(parsed),
    hourLabelIst: hour12Formatter.format(parsed).toUpperCase(),
  };
}

/**
 * Formats a 24-hour IST hour as a two-digit 12-hour label, e.g. 14 → "02 PM", 0 → "12 AM".
 * @param hour Hour 0–23.
 */
export function formatHourLabel(hour: number): string {
  const normalized = ((hour % HOURS_PER_DAY) + HOURS_PER_DAY) % HOURS_PER_DAY;
  const twelve = normalized % 12 === 0 ? 12 : normalized % 12;
  return `${String(twelve).padStart(2, "0")} ${normalized < 12 ? "AM" : "PM"}`;
}
