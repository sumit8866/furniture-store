/** True for text that slugify could have made. Check addresses with this before asking the database. */
export const isSlug = (text: string) => /^[a-z0-9-]{1,200}$/.test(text);

export function slugify(text: string) {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
