import Link from "next/link";

export const metadata = { title: "Page not found" };

export default function AdminNotFound() {
  return <div className="desk-message"><h1>This page is not here</h1><p>It may be deleted, or the link may be wrong.</p><Link href="/admin" className="button">Go to the start page</Link></div>;
}
