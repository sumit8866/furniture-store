import { z } from "zod";
import { PINCODE } from "./delivery";

/* Checks for everything a shopper types. The same rules run for every form. */

export const STATES = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir",
  "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya",
  "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
  "Uttar Pradesh", "Uttarakhand", "West Bengal",
] as const;

/** What a form gets back after it is sent. Values are returned so nothing has to be typed twice. */
export type FormState = { ok?: boolean; error?: string; message?: string; link?: string; fields?: Record<string, string>; values?: Record<string, string> };

/** One line of normal text. Control characters are refused because databases cannot store some of them. */
export const line = (max: number) => z.string().trim().max(max, `Use ${max} letters or fewer.`).regex(/^\P{Cc}*$/u, "Remove the special characters.");
export const needed = (max: number, message: string) => line(max).min(1, message);
/** Longer text with line breaks. */
export const text = (max: number) => z.string().transform((t) => t.replace(/\r\n?/g, "\n").trim()).pipe(z.string().max(max, `Use ${max} letters or fewer.`).regex(/^[^\p{Cc}]*(?:[\n\t][^\p{Cc}]*)*$/u, "Remove the special characters."));

/** Accepts "98765 43210", "+91 98765 43210" and "09876543210". Gives back 10 digits. */
export const phoneField = z
  .string()
  .transform((text) => text.replace(/[\s()-]/g, "").replace(/^(\+?91|0)(?=\d{10}$)/, ""))
  .pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a 10-digit Indian mobile number."));

/** The same person can type "Asha@Example.com " and "asha@example.com". Both give one account. */
export const emailField = z.string().trim().toLowerCase().pipe(z.email("Enter a full email address, such as name@example.com.").max(120, "Use 120 letters or fewer."));

export const pincodeField = z.string().trim().regex(PINCODE, "Enter a 6-digit pincode.");
export const codeField = z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code.");

export const addressForm = z.object({
  name: needed(80, "Enter the name of the person who will receive the order."),
  phone: phoneField,
  pincode: pincodeField,
  line1: needed(120, "Enter the house or flat number and the building."),
  line2: line(120),
  city: needed(60, "Enter the city."),
  state: z.enum(STATES, "Choose a state."),
  kind: z.enum(["home", "office", "other"], "Choose a type."),
});
export type AddressInput = z.infer<typeof addressForm>;

export const profileForm = z.object({
  name: needed(80, "Enter your name."),
  phone: z.union([z.string().trim().length(0), phoneField]),
});

/** Takes the fields of a schema out of a sent form. A field with many boxes gives a list. */
function takeFields(schema: z.ZodObject, form: FormData) {
  const values: Record<string, string> = {};
  const input: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(schema.shape)) {
    if (field instanceof z.ZodArray) {
      input[key] = form.getAll(key).filter((v) => typeof v === "string");
      continue;
    }
    const value = form.get(key);
    input[key] = values[key] = typeof value === "string" ? value : "";
  }
  return { values, input };
}

/** Runs a check on a sent form. Gives the clean values, or one message for each wrong field. */
export function readForm<T extends z.ZodObject>(schema: T, form: FormData): { data: z.infer<T> } | { state: FormState } {
  const { values, input } = takeFields(schema, form);
  const result = schema.safeParse(input);
  if (result.success) return { data: result.data };
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) fields[String(issue.path[0])] ??= issue.message;
  return { state: { fields, values } };
}

/** The messages for the wrong fields of a form. Empty when all is right. */
export type FormCheck = (form: FormData) => Record<string, string>;
type Clean<T extends z.ZodObject> = <K extends keyof z.infer<T> & string>(name: K) => z.infer<T>[K] | undefined;

/**
 * Makes the check that runs in the browser when a form is sent. It uses the same rules as the server, which always checks again.
 * "more" is for rules about two fields together. Its "get" gives the clean value of a field, or undefined when that field is wrong.
 */
export function checkWith<T extends z.ZodObject>(schema: T, more?: (get: Clean<T>, form: FormData) => Record<string, string | false | undefined>): FormCheck {
  return (form) => {
    const read = readForm(schema, form);
    const wrong = "state" in read ? { ...read.state.fields } : {};
    if (!more) return wrong;
    const { input } = takeFields(schema, form);
    const get: Clean<T> = (name) => {
      const one = (schema.shape[name] as z.ZodType).safeParse(input[name]);
      return one.success ? (one.data as never) : undefined;
    };
    for (const [name, message] of Object.entries(more(get, form))) if (message) wrong[name] ??= message;
    return wrong;
  };
}

/** Only allows an address inside this shop, so a link cannot send people to another website after login. */
export function safeNext(next: unknown, fallback = "/account") {
  return typeof next === "string" && next.length <= 500 && /^\/(?![/\\])[^\\\p{Cc}]*$/u.test(next) ? next : fallback;
}
