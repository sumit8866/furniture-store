/* Works out delivery dates. All dates are Indian calendar days written as YYYY-MM-DD. */

export const PINCODE = /^[1-9]\d{5}$/;

/** Orders after this hour are packed from the next working day. */
export const CUTOFF_HOUR = 14;

const DAY = 86_400_000;
const IST_OFFSET = 5.5 * 3_600_000;

const toTime = (day: string) => Date.parse(`${day}T00:00:00Z`);
const toDay = (time: number) => new Date(time).toISOString().slice(0, 10);

export function deliveryDay(input: { now: Date; packDays: number; transitDays: number; holidays: ReadonlySet<string> }) {
  const isWorking = (time: number) => new Date(time).getUTCDay() !== 0 && !input.holidays.has(toDay(time));
  const nextWorking = (time: number) => {
    while (!isWorking(time)) time += DAY;
    return time;
  };

  const local = new Date(input.now.getTime() + IST_OFFSET);
  const today = toTime(toDay(local.getTime()));
  let day = nextWorking(local.getUTCHours() >= CUTOFF_HOUR ? today + DAY : today);
  for (let i = 0; i < input.packDays; i++) day = nextWorking(day + DAY);
  return toDay(nextWorking(day + input.transitDays * DAY));
}

/** "2026-12-29" becomes "Tuesday, 29 December". */
export function formatDay(day: string) {
  return new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(toTime(day));
}
