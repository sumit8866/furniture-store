/** Something the shopper can fix, such as a wrong code. The message is safe to show on the page. */
export class Problem extends Error {
  override name = "Problem";
  /** With a field name, the message shows at that field of the form, and the page scrolls there. */
  constructor(message: string, readonly field?: string) {
    super(message);
  }
}
