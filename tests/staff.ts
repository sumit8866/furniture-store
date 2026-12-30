import type { Role, Staff } from "@/lib/staff";
import { findStaff, loginAsSample } from "@/server/admin/staff";

/** Logs in a sample staff member with this role. */
export async function newStaff(role: Role = "owner"): Promise<Staff> {
  return (await findStaff(await loginAsSample(role)))!;
}
