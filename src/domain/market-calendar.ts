import calendar from "@/domain/market-data/nyse-calendar-2026-2027.json";
import { isSessionDate, isWeekendDate } from "@/domain/time";

/**
 * NYSE full-day closures and early closes, read from a checked-in data file.
 * Source: https://www.nyse.com/markets/hours-calendars (see the JSON for the retrieval date).
 * Years outside the file are reported as `calendarKnown: false`; the desk then falls back to
 * the plain weekday rule and says so, instead of claiming the market is open.
 */

export type SessionDayKind = "weekend" | "holiday" | "early-close" | "regular";

export type SessionDay = {
  date: string;
  kind: SessionDayKind;
  /** Holiday or early-close name from the NYSE table. */
  name: string | null;
  /** Regular-session open, ET wall clock, or null when closed all day. */
  openEt: string | null;
  /** Regular-session close, ET wall clock, or null when closed all day. */
  closeEt: string | null;
  /** False when the date's year is not in the data file. */
  calendarKnown: boolean;
};

export const CALENDAR_SOURCE = calendar.source;
export const CALENDAR_YEARS: readonly number[] = calendar.years;
export const REGULAR_OPEN_ET = "09:30";
export const REGULAR_CLOSE_ET = "16:00";
export const EARLY_CLOSE_ET = calendar.earlyCloseTimeEt;
export const EARLY_CLOSE_OPTIONS_ET = calendar.earlyCloseOptionsTimeEt;

const holidays = new Map(calendar.holidays.map((row) => [row.date, row.name]));
const earlyCloses = new Map(calendar.earlyCloses.map((row) => [row.date, row.name]));

export function isCalendarYear(date: string): boolean {
  return CALENDAR_YEARS.includes(Number(date.slice(0, 4)));
}

/** What kind of trading day an Eastern session date is. */
export function sessionDay(date: string): SessionDay {
  if (!isSessionDate(date)) throw new Error(`Not a session date: ${date}`);
  const calendarKnown = isCalendarYear(date);
  if (isWeekendDate(date)) return { date, kind: "weekend", name: null, openEt: null, closeEt: null, calendarKnown: true };
  const holiday = holidays.get(date);
  if (holiday) return { date, kind: "holiday", name: holiday, openEt: null, closeEt: null, calendarKnown };
  const early = earlyCloses.get(date);
  if (early) return { date, kind: "early-close", name: early, openEt: REGULAR_OPEN_ET, closeEt: EARLY_CLOSE_ET, calendarKnown };
  return { date, kind: "regular", name: null, openEt: REGULAR_OPEN_ET, closeEt: REGULAR_CLOSE_ET, calendarKnown };
}

/** One short line for the session strip, e.g. "NYSE closed: Thanksgiving Day". */
export function describeSessionDay(day: SessionDay): string {
  if (day.kind === "weekend") return "Weekend";
  if (day.kind === "holiday") return `NYSE closed: ${day.name}`;
  if (day.kind === "early-close") return `NYSE early close ${EARLY_CLOSE_ET} ET (options ${EARLY_CLOSE_OPTIONS_ET}): ${day.name}`;
  return day.calendarKnown ? "NYSE regular day" : "Holiday calendar not loaded for this year";
}

/** Add whole days to a YYYY-MM-DD string. */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + days, 12));
  return next.toISOString().slice(0, 10);
}

/** The next date on or after `date` with a regular or early-close session. */
export function nextTradingDay(date: string): SessionDay {
  let probe = date;
  for (let i = 0; i < 14; i += 1) {
    const day = sessionDay(probe);
    if (day.kind === "regular" || day.kind === "early-close") return day;
    probe = addDays(probe, 1);
  }
  throw new Error(`No trading day within two weeks of ${date}`);
}
