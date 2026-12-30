/* Fixed facts about menus and pages. Everything else about them is in the database, and staff change it. */

export const PLACES = {
  top: { label: "Top menu", text: "Next to the rooms at the top. On a phone they show inside the menu.", max: 4 },
  phone: { label: "Phone menu", text: "More links at the end of the menu on a phone.", max: 10 },
  shop: { label: "Footer: Shop", text: "Under the rooms, which come from your categories.", max: 10 },
  help: { label: "Footer: Help", text: "Help and rules.", max: 10 },
  company: { label: "Footer: About us", text: "Your company, blog and services.", max: 10 },
} as const;
export type Place = keyof typeof PLACES;
export const PLACE_KEYS = Object.keys(PLACES) as [Place, ...Place[]];

/** The shop itself links to these pages, so they cannot be deleted, hidden or moved to another address. */
export const KEPT_PAGES = ["contact", "returns", "warranty", "privacy", "terms"];

export const SOCIAL = { instagram: "Instagram", facebook: "Facebook", youtube: "YouTube", pinterest: "Pinterest" } as const;
export type Social = keyof typeof SOCIAL;
