import "server-only";
import { getDb } from "@/server/db/client";
import { newCode } from "@/server/secrets";
import type { EnquiryKind } from "@/lib/enquiries";
import { Problem } from "@/lib/problem";

const HOUR = 3_600_000;
/** Messages one phone number can send in an hour, and all people together. The second one protects the store from a flood. */
const LIMITS = { perPhone: 3, together: 200 };

type Input = { kind: EnquiryKind; name: string; phone: string; email: string; message: string; details: Record<string, string>; customerId: number | null; now?: Date };

/** Keeps a message for the staff and gives its number. The same message sent twice is kept once. */
export async function sendEnquiry({ now = new Date(), ...input }: Input): Promise<string> {
  return getDb().transaction(async (tx) => {
    await tx.hold(`enquiry ${input.phone}`);
    const recent = { createdAt: { $gt: new Date(now.getTime() - HOUR) } };
    const mine = await tx.enquiries.find({ phone: input.phone, ...recent }, { pick: ["number", "kind", "message"] });
    const same = mine.find((e) => e.kind === input.kind && e.message === input.message);
    if (same) return same.number;
    if (mine.length >= LIMITS.perPhone) throw new Problem("We already have your messages and will call you. To send another one, try again in an hour.");
    if ((await tx.enquiries.count(recent)) >= LIMITS.together) throw new Problem("We get many messages right now. Try again in an hour.");
    const details = Object.fromEntries(Object.entries(input.details).filter(([, value]) => value !== ""));
    return (await tx.enquiries.insert({ ...input, details, number: newCode("EN"), createdAt: now, updatedAt: now })).number;
  });
}
