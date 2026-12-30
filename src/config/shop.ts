/** Selling rules. These are sample values: change them to suit the real store. More rules are in the admin, under Settings. */
export const shop = {
  /** The most pieces of one product in one order. */
  maxPerProduct: 10,
  /** The most different lines in one cart. */
  maxCartLines: 30,
  /** Stock is held this long while a customer pays online. */
  paymentMinutes: 15,
  login: { codeMinutes: 10, resendSeconds: 30, codesPerHour: 5, attemptsPerCode: 5, sessionDays: 30 },
  /**
   * The most tries from one internet connection. Many phones share one connection on a mobile network,
   * so these are higher than one person needs. They stop programs that guess codes or send many emails.
   */
  perVisitor: {
    loginCode: { most: 30, minutes: 60 },
    codeTry: { most: 60, minutes: 60 },
    trackOrder: { most: 30, minutes: 15 },
    message: { most: 20, minutes: 60 },
    staffLogin: { most: 30, minutes: 15 },
  },
  guestCartDays: 90,
  staffLogin: { sessionHours: 12, triesBeforeLock: 8, lockMinutes: 15, inviteHours: 72, minPassword: 10 },
  /** The start of invoice and credit note numbers. */
  papers: { invoice: "GG", creditNote: "GC" },
  /** Extra warranty is a service with its own tax code. Ask your accountant before you go live. */
  warrantyTax: { hsn: "9987", gstPercent: 18 },
  delivery: { hsn: "9965" },
} as const;
