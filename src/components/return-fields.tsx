"use client";

import { RETURN_REASONS } from "@/lib/order-status";
import { Field, GroupError, Select } from "./form";
import { Dropdown } from "./pickers";

/** What to return and why. Used by customers and by staff. */
export function ReturnFields({ items }: { items: { id: number; name: string; returnable: number }[] }) {
  const open = items.filter((i) => i.returnable > 0);
  return (
    <>
      <fieldset className="return-items">
        <legend>Which products?</legend>
        {open.map((i) => (
          <label key={i.id}>
            <Dropdown name={`item-${i.id}`} defaultValue={open.length === 1 ? i.returnable : 0} aria-label={`Pieces of ${i.name}`}>{Array.from({ length: i.returnable + 1 }, (_, n) => <option key={n}>{n}</option>)}</Dropdown>
            <span>{i.name}</span>
          </label>
        ))}
        <GroupError name="items" />
      </fieldset>
      <Select label="What is wrong?" name="reason" defaultValue=""><option value="" disabled>Choose what is wrong</option>{RETURN_REASONS.map((r) => <option key={r}>{r}</option>)}</Select>
      <Field label="Tell us more (optional)" name="details" maxLength={400} />
      <Select label="What should happen?" name="wants" defaultValue="replacement"><option value="replacement">Send a new piece</option><option value="refund">Give the money back</option></Select>
    </>
  );
}
