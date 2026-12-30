import "server-only";
import { createTransport, type Transporter } from "nodemailer";
import { brand } from "@/config/brand";

/*
 * Sends email through any normal mail service (SMTP). The settings are in .env.local or, on the server, in store.env.
 * This is the only file that knows how email is sent.
 */

const settings = () => {
  const { SMTP_HOST: host, SMTP_USER: user, SMTP_PASSWORD: pass, MAIL_FROM: from } = process.env;
  const port = Number(process.env.SMTP_PORT || 587);
  return host && from ? { host, port, user, pass, from } : null;
};
export const mailIsReady = () => settings() !== null;

const cache = globalThis as unknown as { storeMail?: Transporter };

async function send(to: string, subject: string, text: string) {
  const s = settings();
  if (!s) throw new Error("Email is not set up: SMTP_HOST and MAIL_FROM are missing.");
  // Port 465 is locked from the start. Other ports must switch to a locked connection before the password is sent.
  const local = s.host === "127.0.0.1";
  cache.storeMail ??= createTransport({
    host: s.host, port: s.port, secure: s.port === 465, requireTLS: !local, ignoreTLS: local,
    auth: s.user ? { user: s.user, pass: s.pass ?? "" } : undefined,
    pool: true, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000,
  });
  await cache.storeMail.sendMail({ from: { name: brand.name, address: s.from }, to: { name: "", address: to }, subject, text, headers: { "Auto-Submitted": "auto-generated" } });
}

export const sendLoginCode = (to: string, code: string, minutes: number) =>
  send(to, `${code} is your login code`, `Your login code for ${brand.name} is ${code}\n\nIt works for ${minutes} minutes, one time. Do not give it to anyone. We never ask for it.\n\nIf you did not ask for this code, you can ignore this email.\n`);
