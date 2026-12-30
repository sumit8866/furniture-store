import type { Metadata } from "next";
import Link from "next/link";
import { InviteForm } from "@/components/admin/login";
import { Logo } from "@/components/icons";
import { brand } from "@/config/brand";
import { findInvite } from "@/server/admin/staff";

// The address holds a secret key, so the browser must not tell it to other websites.
export const metadata: Metadata = { title: "Choose a password", referrer: "no-referrer" };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const person = token.length <= 100 ? await findInvite(token) : null;
  return (
    <main className="door" id="main">
      <p className="desk-logo"><Logo /><span>{brand.name}</span></p>
      {person ? (
        <>
          <h1>Hello {person.name}</h1>
          <p className="soft">Choose a password for {person.email}. You log in with it from now on.</p>
          <InviteForm token={token} email={person.email} />
        </>
      ) : (
        <>
          <h1>This link has ended</h1>
          <p className="soft">A login link works once, for 72 hours. Ask the owner for a new one.</p>
          <Link href="/admin/login" className="button">Go to the staff login</Link>
        </>
      )}
    </main>
  );
}
