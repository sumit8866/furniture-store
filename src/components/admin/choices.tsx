import type { SelectHTMLAttributes } from "react";
import { Select } from "../form";

type Rooms = { id: number; name: string; children: { id: number; name: string }[] }[];

/** Products belong to a category, never straight to a room. */
export const CategorySelect = ({ rooms, ...rest }: { rooms: Rooms; hint?: string } & SelectHTMLAttributes<HTMLSelectElement>) => (
  <Select label="Category" name="categoryId" {...rest}>
    {rest.defaultValue === "" && <option value="" disabled>Choose a category</option>}
    {rooms.map((r) => <optgroup key={r.id} label={r.name}>{r.children.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}
  </Select>
);

export const BrandSelect = ({ brands, ...rest }: { brands: { id: number; name: string }[]; hint?: string } & SelectHTMLAttributes<HTMLSelectElement>) => (
  <Select label="Brand" name="brandId" {...rest}>
    {rest.defaultValue === "" && <option value="" disabled>Choose a brand</option>}
    {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
  </Select>
);
