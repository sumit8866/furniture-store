import type { Metadata } from "next";
import Link from "next/link";
import { deleteBankOffer, saveBankOffer } from "@/actions/admin/store";
import { ActionForm } from "@/components/admin/action-form";
import { Badge, Empty, Head, Panel, type Tone } from "@/components/admin/parts";
import { Check, Field } from "@/components/form";
import { formatDate } from "@/lib/dates";
import { formatPaise, plainRupees } from "@/lib/money";
import { listBankOffers, listCoupons } from "@/server/admin/offers";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Coupons" };

const STATE: Record<string, [string, Tone]> = { running: ["On", "good"], planned: ["Starts later", "go"], paused: ["Off", "off"], ended: ["Ended", "off"], "used up": ["Used up", "off"] };

export default async function CouponsPage() {
  await needStaff("offers", "/admin/coupons");
  const [coupons, offers] = await Promise.all([listCoupons(), listBankOffers()]);
  return (
    <>
      <Head title="Coupons"><Link href="/admin/coupons/new" className="button button-accent">Add a coupon</Link></Head>
      {coupons.length === 0 ? <Empty>No coupons yet.</Empty> : (
        <table className="table">
          <thead><tr><th>Code</th><th>Text for shoppers</th><th>Days</th><th className="num">Used</th><th className="num">Discount given</th><th>Status</th></tr></thead>
          <tbody>
            {coupons.map((c) => (
              <tr key={c.id}>
                <td className="main-cell"><Link href={`/admin/coupons/${c.id}`} className="row-link">{c.code}</Link></td>
                <td data-label="Text">{c.title}</td>
                <td data-label="Days">{c.startsAt || c.endsAt ? `${c.startsAt ? formatDate(c.startsAt) : "Now"} to ${c.endsAt ? formatDate(new Date(c.endsAt.getTime() - 1)) : "no end"}` : "Always"}</td>
                <td data-label="Used" className="num">{c.uses}{c.totalLimit !== null && ` of ${c.totalLimit}`}</td>
                <td data-label="Discount given" className="num">{formatPaise(c.savedPaise)}</td>
                <td data-label="Status"><Badge tone={STATE[c.state]![1]}>{STATE[c.state]![0]}</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="split-even">
        <Panel title="Bank offers">
          <p className="soft">Offers that a bank runs, such as EMI or money back on a card. The store only shows them. The bank gives the discount.</p>
          <ul className="rows">
            {offers.map((o) => (
              <li key={o.id}>
                <span>{o.title}<small>{o.minOrderPaise > 0 ? `From ${formatPaise(o.minOrderPaise)}` : "Any order"}</small></span><Badge tone={o.isActive ? "good" : "off"}>{o.isActive ? "On" : "Off"}</Badge>
                <details className="more wide" data-close><summary>Edit</summary>
                  <ActionForm action={saveBankOffer} check="saveBankOffer" submit="Save" done="Offer saved" tone="line" hidden={{ id: o.id }}><OfferFields title={o.title} min={plainRupees(o.minOrderPaise)} on={o.isActive} sort={o.sort} /></ActionForm>
                  <ActionForm action={deleteBankOffer} submit="Delete" done="Offer deleted" tone="text" hidden={{ id: o.id }} className="just-button" confirm={{ title: "Delete this offer?", yes: "Delete" }} />
                </details>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Add a bank offer"><ActionForm action={saveBankOffer} check="saveBankOffer" submit="Add offer" done="Offer added" hidden={{ id: "" }} reset><OfferFields title="" min="0" on sort={offers.length} /></ActionForm></Panel>
      </div>
    </>
  );
}

function OfferFields({ title, min, on, sort }: { title: string; min: string; on: boolean; sort: number }) {
  return (
    <>
      <Field label="Offer" name="title" defaultValue={title} maxLength={100} />
      <div className="cols"><Field label="Lowest order in rupees" name="minOrderPaise" inputMode="decimal" defaultValue={min} /><Field label="Place in the list" name="sort" inputMode="numeric" defaultValue={sort} /></div>
      <Check label="Show it in the shop" name="isActive" defaultChecked={on} />
    </>
  );
}
