/* The three forms customers can send. The shop, the checks and the admin all use this list. */

export type EnquiryKind = "contact" | "business" | "repair";
export type EnquiryStatus = "new" | "open" | "closed";
export const ENQUIRY_KINDS = ["contact", "business", "repair"] as const;
export const ENQUIRY_STATUSES = ["new", "open", "closed"] as const;
export const ENQUIRY_STATUS_TEXT: Record<EnquiryStatus, string> = { new: "New", open: "In progress", closed: "Finished" };

export type EnquiryField = { name: string; label: string; needed?: string; max?: number; options?: readonly string[]; check?: "order" | "pincode"; hint?: string };

const order: EnquiryField = { name: "order", label: "Order number (optional)", max: 10, check: "order" };

export const ENQUIRIES: Record<EnquiryKind, { label: string; button: string; message: string; missing: string; fields: EnquiryField[] }> = {
  contact: {
    label: "Question",
    button: "Send message",
    message: "Your message",
    missing: "Write your message.",
    fields: [{ name: "about", label: "What is it about?", needed: "Choose what it is about.", options: ["A product", "An order or delivery", "A return or refund", "Payment", "A store visit", "Something else"] }, order],
  },
  business: {
    label: "Business",
    button: "Ask for a price",
    message: "What do you need?",
    missing: "Tell us what you need.",
    fields: [
      { name: "company", label: "Company", needed: "Enter the company name.", max: 80 },
      { name: "space", label: "Type of place", needed: "Choose the type of place.", options: ["Office", "Hotel or guest house", "Restaurant or cafe", "Rented homes or hostel", "School or clinic", "Builder or interior designer", "Something else"] },
      { name: "city", label: "City", needed: "Enter the city.", max: 60 },
      { name: "budget", label: "Budget (optional)", options: ["Up to ₹1 lakh", "₹1 to 5 lakh", "₹5 to 20 lakh", "More than ₹20 lakh"] },
    ],
  },
  repair: {
    label: "Repair",
    button: "Ask for a repair",
    message: "What is wrong?",
    missing: "Tell us what is wrong.",
    fields: [{ name: "product", label: "Product", needed: "Enter the product.", max: 100, hint: "Such as sofa, or the name on your invoice." }, { name: "pincode", label: "Pincode", needed: "Enter a 6-digit pincode.", max: 6, check: "pincode" }, order],
  },
};
