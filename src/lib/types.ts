/* Shapes shared by the server and the browser. */

export type ProductCard = {
  id: number;
  slug: string;
  name: string;
  brand: string;
  pricePaise: number;
  mrpPaise: number;
  image: string;
  imagePlain: string;
  badge: string | null;
  inStock: boolean;
  rating: number;
  ratingCount: number;
  ratingIsSample: boolean;
  swatches: string[];
};

export type FacetValue = { value: string; label: string; count: number };
export type Facet = { key: string; label: string; values: FacetValue[] };

export type Facets = {
  groups: Facet[];
  price: { minRupees: number; maxRupees: number };
  discounts: { percent: number; count: number }[];
  soldOut: number;
};

export type Suggestions = {
  categories: { name: string; href: string; image: string | null }[];
  designs: { name: string; href: string }[];
  products: { name: string; href: string; image: string; pricePaise: number }[];
};

export type DeliveryResult =
  | { status: "ok"; pincode: string; place: string; day: string; label: string; chargePaise: number }
  | { status: "not-served"; pincode: string; place: string };
