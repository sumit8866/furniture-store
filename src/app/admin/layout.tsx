import type { Metadata } from "next";
import "./admin.css";
import { brand } from "@/config/brand";

export const metadata: Metadata = { title: { default: `Admin | ${brand.name}`, template: `%s | ${brand.name} admin` }, robots: { index: false, follow: false }, referrer: "same-origin" };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
