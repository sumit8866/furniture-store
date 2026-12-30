import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SampleLogin, StaffLogin } from "@/components/admin/login";
import { Logo } from "@/components/icons";
import { brand } from "@/config/brand";
import { one, type Params } from "@/lib/query";
import { isTestMode } from "@/server/secrets";
import { getStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Staff login" };

export default async function StaffLoginPage({ searchParams }: { searchParams: Params }) {
  if (await getStaff()) redirect("/admin");
  const next = one((await searchParams).next, 500);
  return (
    <main className="door" id="main">
      <p className="desk-logo"><Logo /><span>{brand.name}</span></p>
      <h1>Staff login</h1>
      {isTestMode() && <SampleLogin next={next} />}
      <StaffLogin next={next} />
    </main>
  );
}
