/* Days are written as "2026-12-26". All sums run in UTC, so the clock of the computer never moves a day. */

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const DAY = 86_400_000;
const time = (day: string) => Date.parse(`${day}T00:00:00Z`);
const write = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const isDay = (text: string) => /^\d{4}-\d\d-\d\d$/.test(text) && !Number.isNaN(time(text)) && write(time(text)) === text;
export const addDays = (day: string, count: number) => write(time(day) + count * DAY);
export const weekday = (day: string) => new Date(time(day)).getUTCDay();

/** The same day in another month, or its last day when that month is shorter. */
export function addMonths(day: string, count: number) {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  const last = new Date(Date.UTC(year, month + count, 0));
  return write(Date.UTC(last.getUTCFullYear(), last.getUTCMonth(), Math.min(date, last.getUTCDate())));
}

/** The weeks that a month touches, from Sunday to Saturday. */
export function weeksOf(day: string) {
  const first = `${day.slice(0, 8)}01`;
  const start = addDays(first, -weekday(first));
  const weeks: string[][] = [];
  for (let at = start; at < addMonths(first, 1); at = addDays(at, 7)) weeks.push(Array.from({ length: 7 }, (_, i) => addDays(at, i)));
  return weeks;
}

/** "26 Dec 2026" */
export const shortDay = (day: string) => `${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]!.slice(0, 3)} ${day.slice(0, 4)}`;
/** "Saturday, 26 December 2026" */
export const longDay = (day: string) => `${WEEKDAYS[weekday(day)]}, ${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;
export const monthTitle = (day: string) => `${MONTHS[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;
