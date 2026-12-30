import type { Metadata } from "next";
import { deleteHoliday, deletePrefix, deleteZone, saveHoliday, savePrefix, saveZone } from "@/actions/admin/store";
import { ActionForm } from "@/components/admin/action-form";
import { Badge, Head, Panel } from "@/components/admin/parts";
import { Check, Field, Select } from "@/components/form";
import { formatDay } from "@/lib/delivery";
import { formatPaise, plainRupees } from "@/lib/money";
import { getDelivery } from "@/server/admin/delivery";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Delivery" };

export default async function DeliveryPage() {
  await needStaff("delivery", "/admin/delivery");
  const { zones, holidays } = await getDelivery();
  return (
    <>
      <Head title="Delivery" note="Where you deliver, what it costs, and how long it takes. Changes work at once in the shop. Old orders stay the same." />
      <div className="split">
        <div className="stack">
          {zones.map((z) => (
            <Panel key={z.id} title={z.name} action={z.isServiceable ? <span className="soft">{z.chargePaise > 0 ? formatPaise(z.chargePaise) : "Free"}, {z.transitDays} {z.transitDays === 1 ? "day" : "days"} on the road</span> : <Badge tone="off">No delivery</Badge>}>
              <ul className="tags">
                {z.prefixes.map((p) => (
                  <li key={p.prefix}><b>{p.prefix.padEnd(6, "•")}</b> {p.place}
                    <ActionForm action={deletePrefix} submit="Remove" done={`${p.prefix} removed`} tone="text" hidden={{ prefix: p.prefix }} className="just-button" confirm={{ title: `Remove pincodes that start with ${p.prefix}?`, text: "They then follow the next shorter number on the list. Without one, there is no delivery there.", yes: "Remove" }} />
                  </li>
                ))}
                {z.prefixes.length === 0 && <li className="soft">No pincodes yet.</li>}
              </ul>
              <details className="more" data-close><summary>Edit price and days</summary>
                <ActionForm action={saveZone} check="saveZone" submit="Save" done="Area saved" tone="line" hidden={{ id: z.id }}><ZoneFields zone={z} /></ActionForm>
                {z.prefixes.length === 0 && <ActionForm action={deleteZone} submit="Delete this area" done="Area deleted" tone="text" hidden={{ id: z.id }} className="just-button" confirm={{ title: `Delete ${z.name}?`, yes: "Delete" }} />}
              </details>
            </Panel>
          ))}
        </div>
        <aside className="stack">
          <Panel title="Add pincodes">
            <ActionForm action={savePrefix} check="savePrefix" submit="Save pincodes" done="Pincodes saved" reset>
              <Field label="Pincode or its first numbers" name="prefix" inputMode="numeric" maxLength={6} placeholder="395" hint="395 means every pincode that starts with 395. The longest match counts, so 395007 beats 395." />
              <Field label="Place (optional)" name="place" maxLength={60} placeholder="Surat" />
              <Select label="Area" name="zoneId">{zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</Select>
            </ActionForm>
          </Panel>
          <Panel title="Holidays">
            <p className="soft">Nothing is packed or delivered on these days and on Sundays.</p>
            <ul className="rows">{holidays.map((h) => <li key={h.day}><span>{h.name}<small>{formatDay(h.day)}</small></span><ActionForm action={deleteHoliday} submit="Remove" done="Holiday removed" tone="text" hidden={{ day: h.day }} className="just-button" /></li>)}</ul>
            <ActionForm action={saveHoliday} check="saveHoliday" submit="Add holiday" done="Holiday added" tone="line" reset><div className="cols"><Field label="Day" name="day" type="date" /><Field label="Name" name="name" maxLength={60} /></div></ActionForm>
          </Panel>
          <Panel title="Add an area"><ActionForm action={saveZone} check="saveZone" submit="Add area" done="Area added" tone="line" hidden={{ id: "" }} reset><ZoneFields /></ActionForm></Panel>
        </aside>
      </div>
    </>
  );
}

function ZoneFields({ zone: z }: { zone?: { name: string; isServiceable: boolean; transitDays: number; chargePaise: number } }) {
  return (
    <>
      <Field label="Name" name="name" defaultValue={z?.name} maxLength={40} />
      <div className="cols"><Field label="Charge in rupees" name="chargePaise" inputMode="decimal" defaultValue={plainRupees(z?.chargePaise ?? 0)} /><Field label="Days on the road" name="transitDays" inputMode="numeric" defaultValue={z?.transitDays ?? 3} /></div>
      <Check label="We deliver here" name="isServiceable" defaultChecked={z?.isServiceable ?? true} />
    </>
  );
}
