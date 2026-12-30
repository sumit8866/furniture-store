const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", ...options });
const day = format({ day: "numeric", month: "short", year: "numeric" });
const time = format({ day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });

/** The calendar day in India, such as "2026-12-26". */
export const indianDay = (date: Date) => new Date(date.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
/** "26 Dec 2026", always in Indian time. */
export const formatDate = (date: Date) => day.format(date);
/** "26 Dec, 3:05 pm", always in Indian time. */
export const formatTime = (date: Date) => time.format(date);
/** Writes a stored day, such as "2026-12-26", as "26 Dec 2026". */
export const formatPlainDay = (stored: string) => new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }).format(Date.parse(`${stored}T00:00:00Z`));
