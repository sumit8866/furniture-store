const whole = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const exact = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

/** 1249900 becomes "₹12,499". Paise are shown only when there are any. */
export function formatPaise(paise: number) {
  return (paise % 100 === 0 ? whole : exact).format(paise / 100);
}

/** 1249950 becomes "12499.5", for a box where staff type an amount. */
export const plainRupees = (paise: number) => String(paise / 100);

/** A short amount for charts and big numbers: "₹45,000", "₹1.5 lakh", "₹2.1 crore". */
export function shortRupees(paise: number) {
  const rupees = paise / 100;
  const [size, name] = rupees >= 1e7 ? [1e7, "crore"] : [1e5, "lakh"];
  return rupees < 1e5 ? whole.format(rupees) : `₹${(rupees / size).toLocaleString("en-IN", { maximumFractionDigits: rupees / size < 100 ? 1 : 0 })} ${name}`;
}

/** The lines of a chart: 0, a clean step, and so on, up to just above the highest value. */
export function chartTicks(highest: number): number[] {
  if (highest <= 0) return [0];
  const rough = highest / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough)!;
  return Array.from({ length: Math.ceil(highest / step - 1e-9) + 1 }, (_, i) => i * step);
}

export function discountPercent(pricePaise: number, mrpPaise: number) {
  return mrpPaise > pricePaise ? Math.floor((1 - pricePaise / mrpPaise) * 100) : 0;
}
