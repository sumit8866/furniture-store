import type { Metadata } from "next";
import { saveSettings } from "@/actions/admin/store";
import { ActionForm } from "@/components/admin/action-form";
import { Head, Panel } from "@/components/admin/parts";
import { Check, Field, Select } from "@/components/form";
import { STATES } from "@/lib/forms";
import { plainRupees } from "@/lib/money";
import { getSettings } from "@/server/services/settings";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await needStaff("settings", "/admin/settings");
  const s = await getSettings();
  return (
    <>
      <Head title="Settings" />
      <ActionForm action={saveSettings} check="saveSettings" submit="Save settings" done="Settings saved" className="form stack medium long">
        <Panel title="Seller on invoices">
          <p className="soft">New invoices use these details. Invoices that were already made do not change.</p>
          <div className="cols"><Field label="Legal name of the business" name="sellerName" defaultValue={s.seller.name} maxLength={100} /><Field label="GST number (GSTIN)" name="gstin" defaultValue={s.seller.gstin} maxLength={15} autoCapitalize="characters" spellCheck={false} hint="While this is empty, every invoice says it is a sample." /></div>
          <Field label="Address with pincode" name="sellerAddress" defaultValue={s.seller.address} maxLength={200} />
          <div className="cols">
            <Select label="State" name="sellerState" defaultValue={s.seller.state} hint="Decides between CGST + SGST and IGST.">{STATES.map((x) => <option key={x}>{x}</option>)}</Select>
            <Field label="Phone (optional)" name="sellerPhone" type="tel" defaultValue={s.seller.phone} />
            <Field label="Email (optional)" name="sellerEmail" type="email" defaultValue={s.seller.email} />
          </div>
        </Panel>
        <Panel title="Ways to pay">
          <Check label="Pay online" name="payOnline" defaultChecked={s.payOnline} hint="A test payment for now. A real one needs an account with a payment company, such as Razorpay." />
          <Check label="Cash on delivery" name="payCash" defaultChecked={s.payCash} />
          <div className="cols"><Field label="Cash only up to, in rupees" name="cashLimitPaise" inputMode="decimal" defaultValue={plainRupees(s.cashLimitPaise)} hint="Bigger orders must be paid online." /></div>
        </Panel>
        <Panel title="Stock and returns">
          <div className="cols">
            <Field label="Low stock from" name="lowStock" inputMode="numeric" defaultValue={s.lowStock} hint="Products with this many pieces or fewer show as low." />
            <Field label="Days to ask for a return" name="returnDays" inputMode="numeric" defaultValue={s.returnDays} hint="Counted from the delivery. Use 0 to stop returns by customers." />
          </div>
        </Panel>
      </ActionForm>
    </>
  );
}
