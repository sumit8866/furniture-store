/* Moves the page to the place where something is wrong. */

const isCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Scrolls smoothly, and only when the element is not already easy to see. The space keeps it clear of the fixed bars. */
export function scrollTo(element: Element | null) {
  if (!element) return;
  const box = element.getBoundingClientRect();
  if (box.top >= 130 && box.bottom <= window.innerHeight - 90) return;
  element.scrollIntoView({ behavior: isCalm() ? "auto" : "smooth", block: box.height > window.innerHeight * 0.6 ? "start" : "center" });
}

/** Goes to the first wrong field of a form: opens what hides it, puts the cursor in it and scrolls to it. False when there is none. */
export function goToProblem(form: HTMLElement): boolean {
  const wrong = form.querySelector<HTMLElement>('[aria-invalid="true"], .field-error:not(:empty)');
  if (!wrong) return false;
  for (let fold = wrong.closest("details"); fold; fold = fold.parentElement?.closest("details") ?? null) fold.open = true;
  const box = wrong.closest<HTMLElement>(".field, .check, fieldset") ?? wrong;
  const field = wrong.matches("input, select, textarea, [contenteditable]") ? wrong : box.querySelector<HTMLElement>('input:not([type="hidden"]), select, textarea, button');
  // A day is chosen with the button that lies on its field.
  const target = field?.closest(".date")?.querySelector("button") ?? field;
  // The cursor would make the page jump, so the scroll comes after it.
  target?.focus({ preventScroll: true });
  scrollTo(box);
  return true;
}
