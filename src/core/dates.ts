/**
 * Daily-note titles and uids. Roam's own `util.dateToPageTitle` / `dateToPageUid` are used
 * when present; the local fallback matches Roam's format ("December 1st, 2026", "12-01-2026").
 *
 * Synced from roam-plugin-lab/shared — edit there, then run `npm run sync-core`.
 */
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function ordinal(day: number): string {
  if (day % 100 >= 11 && day % 100 <= 13) return `${day}th`;
  const suffix: Record<number, string> = { 1: "st", 2: "nd", 3: "rd" };
  return `${day}${suffix[day % 10] ?? "th"}`;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function dnpTitle(date: Date): string {
  const util = typeof window !== "undefined" ? window.roamAlphaAPI?.util : undefined;
  if (util?.dateToPageTitle) return util.dateToPageTitle(date);
  return `${MONTHS[date.getMonth()]} ${ordinal(date.getDate())}, ${date.getFullYear()}`;
}

export function dnpUid(date: Date): string {
  const util = typeof window !== "undefined" ? window.roamAlphaAPI?.util : undefined;
  if (util?.dateToPageUid) return util.dateToPageUid(date);
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${date.getFullYear()}`;
}

const TITLE = /^(January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2})(?:st|nd|rd|th), (\d{4})$/;

/** The date of a daily-note title, or null for any other title. */
export function parseDnpTitle(title: string): Date | null {
  const match = TITLE.exec(title.trim());
  if (!match) return null;
  return new Date(Number(match[3]), MONTHS.indexOf(match[1]), Number(match[2]));
}

export const isDnpUid = (uid: string) => /^\d{2}-\d{2}-\d{4}$/.test(uid);

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Start of the week containing `date`; `weekStart` 1 = Monday, 0 = Sunday. */
export function startOfWeek(date: Date, weekStart: 0 | 1): Date {
  const day = startOfDay(date);
  const diff = (day.getDay() - weekStart + 7) % 7;
  return addDays(day, -diff);
}

/** ISO-8601 week-numbering year and week of a date. */
export function isoWeek(date: Date): { year: number; week: number } {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return { year: d.getUTCFullYear(), week };
}

export function isoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Formats with tokens YYYY, MM, DD, ddd (Mon), HH, mm. */
export function formatDate(date: Date, format: string): string {
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return format.replace(/YYYY|MM|DD|ddd|HH|mm/g, (token) => {
    switch (token) {
      case "YYYY":
        return String(date.getFullYear());
      case "MM":
        return pad(date.getMonth() + 1);
      case "DD":
        return pad(date.getDate());
      case "ddd":
        return days[date.getDay()];
      case "HH":
        return pad(date.getHours());
      default:
        return pad(date.getMinutes());
    }
  });
}
