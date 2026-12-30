import { notFound } from "next/navigation";
import { needStaff } from "@/server/staff";

/** Any other address under /admin. */
export default async function Lost() {
  await needStaff(null, "/admin");
  notFound();
}
