import type { Metadata } from "next";
import Link from "next/link";
import { ROLES } from "@/lib/staff";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "No access" };

export default async function NoAccess() {
  const staff = await needStaff(null, "/admin");
  return (
    <div className="desk-message">
      <h1>Your role cannot open this page</h1>
      <p>You are logged in as {ROLES[staff.role].label}: {ROLES[staff.role].text.toLowerCase()}. Ask the owner if you need more.</p>
      <Link href="/admin" className="button">Go to the start page</Link>
    </div>
  );
}
