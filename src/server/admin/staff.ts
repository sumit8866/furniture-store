import "server-only";
import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";
import { getDb, type Tx } from "@/server/db/client";
import { hash, isTestMode, newToken } from "@/server/secrets";
import { shop } from "@/config/shop";
import { Problem } from "@/lib/problem";
import { ROLES, type Role, type Staff } from "@/lib/staff";
import { diff, record } from "./activity";

const rules = shop.staffLogin;
const MINUTE = 60_000;
const later = (from: Date, minutes: number) => new Date(from.getTime() + minutes * MINUTE);
const FIELDS = ["id", "name", "email", "role"] as const;

/* ---------- Passwords ---------- */

const COST: ScryptOptions = { N: 2 ** 16, r: 8, p: 2, maxmem: 160 * 1024 * 1024 };
const stretch = (password: string, salt: Buffer) => new Promise<Buffer>((done, fail) => scrypt(password.normalize("NFKC"), salt, 32, COST, (error, key) => (error ? fail(error) : done(key))));

/** Only a slow, salted hash of a password is kept, so nobody can read it back. */
export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString("base64url")}.${(await stretch(password, salt)).toString("base64url")}`;
}

async function isPassword(password: string, saved: string) {
  const [salt, key] = saved.split(".").map((part) => Buffer.from(part, "base64url")) as [Buffer, Buffer];
  return timingSafeEqual(await stretch(password, salt), key);
}

/** Takes as long as a real check, so the answer time does not tell whether an email exists. */
const NOBODY = `${Buffer.alloc(16).toString("base64url")}.${Buffer.alloc(32).toString("base64url")}`;

/* ---------- Login ---------- */

/** True when this email belongs to an active owner. The shop then shows a button to the admin, which still asks for the password. */
export const isOwnerEmail = (email: string) => getDb().staff.has({ email: email.toLowerCase(), role: "owner", isActive: true });

async function openSession(tx: Tx, staffId: number, now: Date) {
  const token = newToken();
  await tx.staffSessions.remove({ expiresAt: { $lt: now } });
  await tx.staffSessions.insert({ tokenHash: hash(token), staffId, expiresAt: later(now, rules.sessionHours * 60) });
  await tx.staff.update({ id: staffId }, { lastLoginAt: now, wrongTries: 0, lockedUntil: null });
  return token;
}

/** Checks the email and password. Gives the key for the staff cookie. */
export async function loginStaff(input: { email: string; password: string; now?: Date }): Promise<string> {
  const now = input.now ?? new Date();
  const db = getDb();
  const person = await db.staff.one({ email: input.email.toLowerCase() });
  const locked = person?.lockedUntil && person.lockedUntil > now;
  // The password is checked in every case. A locked account gives the same answer as a wrong password.
  const right = await isPassword(input.password, person?.passwordHash ?? NOBODY);
  return db.transaction(async (tx) => {
    const fresh = person ? await tx.staff.lockOne({ id: person.id }) : null;
    if (right && fresh?.isActive && fresh.passwordHash === person!.passwordHash && !locked) return openSession(tx, fresh.id, now);
    if (fresh && !locked) {
      const tries = fresh.wrongTries + 1;
      await tx.staff.update({ id: fresh.id }, tries >= rules.triesBeforeLock ? { wrongTries: 0, lockedUntil: later(now, rules.lockMinutes) } : { wrongTries: tries });
    }
    return null;
  }).then((token) => {
    if (!token) throw new Problem(`The email or the password is not right. After ${rules.triesBeforeLock} wrong tries, login stops for ${rules.lockMinutes} minutes.`);
    return token;
  });
}

/** Test mode only: opens the admin as a sample person with this role, without a password. */
export async function loginAsSample(role: Role, now = new Date()): Promise<string> {
  if (!isTestMode()) throw new Problem("Test login is turned off.");
  return getDb().transaction(async (tx) => {
    const email = `${role}@example.com`;
    const person = (await tx.staff.updateOne({ email }, { role, isActive: true })) ?? (await tx.staff.insert({ email, name: `Sample ${ROLES[role].label}`, role }));
    return openSession(tx, person.id, now);
  });
}

/** Sample people have no password, so their logins work only in test mode. */
export async function findStaff(token: string, now = new Date()): Promise<Staff | null> {
  const db = getDb();
  const session = await db.staffSessions.one({ tokenHash: hash(token), expiresAt: { $gt: now } });
  return session && db.staff.one({ id: session.staffId, isActive: true, ...(!isTestMode() && { passwordHash: { $ne: null } }) }, { pick: FIELDS });
}

export const endStaffSession = (token: string) => getDb().staffSessions.remove({ tokenHash: hash(token) });

/* ---------- Invites ---------- */

/** Makes a one-time link key. An older link of the same person stops working. */
async function invite(tx: Tx, staffId: number, now: Date) {
  const token = newToken();
  const row = { tokenHash: hash(token), expiresAt: later(now, rules.inviteHours * 60) };
  await tx.staffInvites.put({ staffId }, row);
  return token;
}

export async function findInvite(token: string, now = new Date()) {
  const db = getDb();
  const found = await db.staffInvites.one({ tokenHash: hash(token), expiresAt: { $gt: now } });
  return found && db.staff.one({ id: found.staffId, isActive: true }, { pick: ["name", "email"] });
}

/** Uses the link once: saves the password, closes every open login of this person, and logs in here. */
export async function choosePassword(input: { token: string; password: string; now?: Date }): Promise<string> {
  const now = input.now ?? new Date();
  const passwordHash = await hashPassword(input.password);
  return getDb().transaction(async (tx) => {
    const [used] = await tx.staffInvites.remove({ tokenHash: hash(input.token), expiresAt: { $gt: now } });
    const person = used ? await tx.staff.updateOne({ id: used.staffId, isActive: true }, { passwordHash }) : null;
    if (!person) throw new Problem("This link has ended or was already used. Ask the owner for a new one.");
    await tx.staffSessions.remove({ staffId: person.id });
    return openSession(tx, person.id, now);
  });
}

/** For the command line: makes the first owner of a real store. Refuses when an owner with a password exists. */
export async function firstOwner(input: { email: string; name: string; now?: Date }): Promise<string> {
  return getDb().transaction(async (tx) => {
    await tx.hold("first owner");
    if (await tx.staff.has({ role: "owner", isActive: true, passwordHash: { $ne: null } })) throw new Problem("The store already has an owner. The owner can add staff in the admin.");
    const email = input.email.toLowerCase();
    const person = (await tx.staff.updateOne({ email }, { role: "owner", isActive: true, name: input.name })) ?? (await tx.staff.insert({ email, name: input.name, role: "owner" }));
    return invite(tx, person.id, input.now ?? new Date());
  });
}

/* ---------- Managing staff ---------- */

export async function listStaff() {
  const rows = await getDb().staff.find({}, { sort: { id: 1 }, pick: [...FIELDS, "isActive", "lastLoginAt", "passwordHash"] });
  return rows.map(({ passwordHash, ...row }) => ({ ...row, hasPassword: passwordHash !== null }));
}

export async function addStaff(by: Staff, input: { email: string; name: string; role: Role; now?: Date }): Promise<string> {
  return getDb().transaction(async (tx) => {
    const email = input.email.toLowerCase();
    if (await tx.staff.has({ email })) throw new Problem("Someone with this email is already on the list.", "email");
    const person = await tx.staff.insert({ email, name: input.name, role: input.role });
    await record(tx, by, { area: "staff", text: `added ${input.name} as ${ROLES[input.role].label}`, href: "/admin/staff" });
    return invite(tx, person.id, input.now ?? new Date());
  });
}

const lockPerson = async (tx: Tx, id: number) => {
  // All owners are locked too, so two people cannot remove the last owner at the same moment.
  await tx.staff.lock({ role: "owner" });
  const person = await tx.staff.lockOne({ id });
  if (!person) throw new Problem("This person is no longer on the list.");
  return person;
};

export async function changeStaff(by: Staff, input: { id: number; name: string; role: Role; isActive: boolean }) {
  await getDb().transaction(async (tx) => {
    const person = await lockPerson(tx, input.id);
    const after = { name: input.name, role: input.role, isActive: input.isActive };
    const losesOwner = person.role === "owner" && person.isActive && (after.role !== "owner" || !after.isActive);
    if (losesOwner && person.id === by.id) throw new Problem("You cannot remove your own owner access. Ask another owner.");
    if (losesOwner && !(await tx.staff.has({ role: "owner", isActive: true, id: { $ne: person.id } }))) throw new Problem("The store needs at least one owner.");
    const changes = diff({ name: person.name, role: person.role, isActive: person.isActive }, after);
    if (Object.keys(changes).length === 0) return;
    await tx.staff.update({ id: person.id }, after);
    if (!after.isActive) {
      await tx.staffSessions.remove({ staffId: person.id });
      await tx.staffInvites.remove({ staffId: person.id });
    }
    await record(tx, by, { area: "staff", text: `${person.isActive && !after.isActive ? "turned off the access of" : "changed"} ${after.name}`, href: "/admin/staff", changes });
  });
}

/** A new one-time link, for someone who lost the first one or forgot the password. */
export async function inviteAgain(by: Staff, id: number, now = new Date()): Promise<string> {
  return getDb().transaction(async (tx) => {
    const person = await lockPerson(tx, id);
    if (!person.isActive) throw new Problem("Turn this person's access on first.");
    await record(tx, by, { area: "staff", text: `made a new login link for ${person.name}`, href: "/admin/staff" });
    return invite(tx, person.id, now);
  });
}
