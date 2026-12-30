import type { Metadata } from "next";
import { ProfileForm } from "@/components/profile-form";
import { needCustomer } from "@/server/session";

export const metadata: Metadata = { title: "Your details", robots: { index: false } };

export default async function AccountPage() {
  const { name, email, phone } = await needCustomer("/account");
  return (
    <>
      <h1>Your details</h1>
      <ProfileForm name={name} email={email} phone={phone} />
    </>
  );
}
