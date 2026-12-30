/* GST sums for invoices and credit notes. Prices in the store already include GST. No database here, so every rule is easy to test. */

/** GST state codes, printed next to the place of supply. */
export const STATE_CODES: Record<string, string> = {
  "Jammu and Kashmir": "01", "Himachal Pradesh": "02", Punjab: "03", Chandigarh: "04", Uttarakhand: "05", Haryana: "06", Delhi: "07", Rajasthan: "08",
  "Uttar Pradesh": "09", Bihar: "10", Sikkim: "11", "Arunachal Pradesh": "12", Nagaland: "13", Manipur: "14", Mizoram: "15", Tripura: "16", Meghalaya: "17",
  Assam: "18", "West Bengal": "19", Jharkhand: "20", Odisha: "21", Chhattisgarh: "22", "Madhya Pradesh": "23", Gujarat: "24",
  "Dadra and Nagar Haveli and Daman and Diu": "26", Maharashtra: "27", Karnataka: "29", Goa: "30", Lakshadweep: "31", Kerala: "32", "Tamil Nadu": "33",
  Puducherry: "34", "Andaman and Nicobar Islands": "35", Telangana: "36", "Andhra Pradesh": "37", Ladakh: "38",
};

export type Seller = { name: string; address: string; state: string; gstin: string; phone: string; email: string };

export type PaperLine = {
  /** The order item this line is about. Null for delivery. */
  itemId: number | null;
  name: string;
  sku: string;
  hsn: string;
  quantity: number;
  gstPercent: number;
  /** What the customer pays for this line, with GST and after discounts. */
  totalPaise: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
};

/** Everything printed on an invoice or a credit note. */
export type Paper = {
  seller: Seller;
  buyer: { name: string; phone: string; line1: string; line2: string; city: string; state: string; pincode: string };
  orderNumber: string;
  orderedAt: string;
  lines: PaperLine[];
  totalPaise: number;
  /** Credit notes only: which invoice it lowers, and why. */
  against?: { number: string; issuedAt: string };
  reason?: string;
};

/** Splits an amount by weight. The parts are whole paise and always add up to the amount. */
export function split(amount: number, weights: number[]): number[] {
  const all = weights.reduce((a, b) => a + b, 0);
  if (all <= 0) return weights.map((_, i) => (i === 0 ? amount : 0));
  const exact = weights.map((w) => (amount * w) / all);
  const parts = exact.map(Math.floor);
  const byRest = exact.map((e, i) => ({ i, rest: e - Math.floor(e) })).sort((a, b) => b.rest - a.rest || a.i - b.i);
  for (let left = amount - parts.reduce((a, b) => a + b, 0), k = 0; left > 0; left--, k++) parts[byRest[k % byRest.length]!.i]!++;
  return parts;
}

type Untaxed = Pick<PaperLine, "itemId" | "name" | "sku" | "hsn" | "quantity" | "gstPercent" | "totalPaise">;

/** Takes the GST out of a price. In the seller's own state it is half CGST and half SGST, anywhere else it is IGST. */
export function taxLine(line: Untaxed, sameState: boolean): PaperLine {
  const { totalPaise, gstPercent } = line;
  const half = sameState ? Math.round((totalPaise * gstPercent) / (2 * (100 + gstPercent))) : 0;
  const igst = sameState ? 0 : Math.round((totalPaise * gstPercent) / (100 + gstPercent));
  return { ...line, cgstPaise: half, sgstPaise: half, igstPaise: igst, taxablePaise: totalPaise - 2 * half - igst };
}

/** The Indian tax year of a day: 2026-12-28 is in "2627", and so is 2027-03-31. */
export function taxYear(now: Date) {
  const local = new Date(now.getTime() + 5.5 * 3_600_000);
  const start = local.getUTCMonth() >= 3 ? local.getUTCFullYear() : local.getUTCFullYear() - 1;
  return `${String(start % 100).padStart(2, "0")}${String((start + 1) % 100).padStart(2, "0")}`;
}

const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
/** Checks the shape of a GST number and its last letter, which catches most typing mistakes. */
export function isGstin(text: string) {
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(text)) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = DIGITS.indexOf(text[i]!) * (i % 2 ? 2 : 1);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return DIGITS[(36 - (sum % 36)) % 36] === text[14];
}
