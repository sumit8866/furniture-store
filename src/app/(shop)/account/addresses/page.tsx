import type { Metadata } from "next";
import Link from "next/link";
import { removeAddress } from "@/actions/account";
import { AddressForm } from "@/components/address-form";
import { AddressText } from "@/components/address-text";
import { listAddresses } from "@/server/services/customers";
import { needCustomer } from "@/server/session";

export const metadata: Metadata = { title: "Addresses", robots: { index: false } };

export default async function AddressesPage({ searchParams }: { searchParams: Promise<{ edit?: string | string[] }> }) {
  const customer = await needCustomer("/account/addresses");
  const { edit } = await searchParams;
  const addresses = await listAddresses(customer.id);
  const editing = addresses.find((a) => String(a.id) === edit);
  if (editing || edit === "new")
    return (
      <>
        <h1>{editing ? "Change address" : "New address"}</h1>
        <AddressForm key={editing?.id ?? "new"} address={editing} start={{ name: customer.name, phone: customer.phone, pincode: "" }} from="account" back="/account/addresses" />
      </>
    );
  return (
    <>
      <div className="side-head"><h1>Addresses</h1><Link href="/account/addresses?edit=new" className="button button-line">Add an address</Link></div>
      {addresses.length === 0 && <p className="soft">You have no saved addresses. Add one now, or during checkout.</p>}
      <ul className="choices">
        {addresses.map((a) => (
          <li key={a.id}>
            <div><AddressText address={a} kind={a.kind} /></div>
            <form action={removeAddress} className="choice-edit">
              <input type="hidden" name="id" value={a.id} />
              <Link href={`/account/addresses?edit=${a.id}`} className="text-link">Edit<span className="sr-only"> address of {a.name}, {a.city}</span></Link>
              <button type="submit" className="text-link">Remove<span className="sr-only"> address of {a.name}, {a.city}</span></button>
            </form>
          </li>
        ))}
      </ul>
    </>
  );
}
