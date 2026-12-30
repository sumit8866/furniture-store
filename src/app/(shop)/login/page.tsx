import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { safeNext } from "@/lib/forms";
import { getCustomer } from "@/server/session";

export const metadata: Metadata = { title: "Log in", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = safeNext((await searchParams).next);
  if (await getCustomer()) redirect(next);
  return (
    <div className="wrap page narrow">
      <h1>Log in or sign up</h1>
      <p className="page-lead">{next.startsWith("/checkout") ? "Log in to place your order. Your cart comes with you." : "We send a code to your email. If you are new, we make your account."}</p>
      <LoginForm next={next} />
    </div>
  );
}
