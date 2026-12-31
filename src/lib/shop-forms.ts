import { z } from "zod";
import { ENQUIRIES, type EnquiryField, type EnquiryKind } from "./enquiries";
import { addressForm, checkWith, codeField, emailField, line, needed, phoneField, pincodeField, profileForm, text, type FormCheck } from "./forms";
import { CANCEL_REASONS, RETURN_REASONS } from "./order-status";

/* The forms of the shop. The browser and the server use the same rules from here. */

export const orderNumber = z.string().regex(/^GG[A-Z0-9]{8}$/, "This order was not found.");
/** An order number that a person types. */
export const typedOrderNumber = z.string().trim().toUpperCase().regex(/^GG[A-Z0-9]{8}$/, "Enter the order number, such as GG7K2M9QXA.");

export const emailStep = z.object({ email: emailField });
export const codeStep = z.object({ email: emailField, code: codeField });
/** A new customer also gives a name. */
export const signUpStep = z.object({ email: emailField, name: profileForm.shape.name, code: codeField });
export const trackForm = z.object({ number: typedOrderNumber, phone: phoneField });
export const cancelReason = z.enum(CANCEL_REASONS, "Choose a reason.");
export const askReturnForm = z.object({ number: orderNumber, reason: z.enum(RETURN_REASONS, "Choose what is wrong."), details: line(400), wants: z.enum(["replacement", "refund"], "Choose what you want.") });
export const reviewForm = z.object({ rating: z.string().regex(/^[1-5]$/, "Choose 1 to 5 stars.").transform(Number), title: line(80), body: text(1500).pipe(z.string().min(10, "Write at least a few words about the product.")), author: needed(40, "Enter the name to show.") });
export const couponCode = z.string().trim().regex(/^[a-z0-9]{2,30}$/i, "Enter a coupon code, using letters and numbers only.");

/** Reads how many pieces of each order item were chosen, from fields named "item-12". */
export const readPieces = (form: FormData) =>
  [...form.entries()].flatMap(([key, value]) => {
    const id = /^item-(\d{1,9})$/.exec(key)?.[1];
    return id && typeof value === "string" && /^\d{1,3}$/.test(value) ? [{ itemId: Number(id), quantity: Number(value) }] : [];
  });

function enquiryRule(field: EnquiryField) {
  if (field.check === "pincode") return pincodeField;
  if (field.check === "order") return z.string().trim().toUpperCase().regex(/^(GG[A-Z0-9]{8})?$/, "Enter the order number, such as GG7K2M9QXA, or leave it empty.");
  if (field.options) return z.string().refine((v) => (v === "" ? !field.needed : field.options!.includes(v)), field.needed ?? "Choose one from the list.");
  return field.needed ? needed(field.max ?? 80, field.needed) : line(field.max ?? 80);
}

/** The rules of the contact, business or repair form. */
export const enquiryForm = (kind: EnquiryKind) =>
  z.object({
    name: needed(80, "Enter your name."),
    phone: phoneField,
    email: z.union([z.literal(""), z.email("Enter a full email address, such as name@example.com.").max(120)]),
    ...Object.fromEntries(ENQUIRIES[kind].fields.map((f) => [f.name, enquiryRule(f)])),
    message: text(1500).pipe(z.string().min(1, ENQUIRIES[kind].missing)),
  });

/* ---------- Checks in the browser ---------- */

export const checkAddress = checkWith(addressForm);
export const checkProfile = checkWith(profileForm);
export const checkTrack = checkWith(trackForm);
export const checkCancel = checkWith(z.object({ reason: cancelReason }));
export const checkReview = checkWith(reviewForm);
export const checkReturn = checkWith(askReturnForm, (_, form) => ({ items: readPieces(form).every((i) => i.quantity === 0) && "Choose at least one product." }));
export const checkEnquiry: Record<EnquiryKind, FormCheck> = { contact: checkWith(enquiryForm("contact")), business: checkWith(enquiryForm("business")), repair: checkWith(enquiryForm("repair")) };

const checkEmail = checkWith(emailStep);
export const checkCode = checkWith(codeStep);
export const checkSignUp = checkWith(signUpStep);
/** The login form has two steps and four buttons. Only "Log in" and "Sign up" need the code. */
export const checkLogin: FormCheck = (form) => {
  const step = form.get("step");
  if (step === "change") return {};
  return step === "code" || (step === null && form.has("code")) ? (form.has("name") ? checkSignUp : checkCode)(form) : checkEmail(form);
};
