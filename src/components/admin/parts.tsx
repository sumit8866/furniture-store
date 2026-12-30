import Link from "next/link";
import { RETURN_TEXT, STATUS_TEXT, type OrderStatus, type ReturnStatus } from "@/lib/order-status";

/* Small pieces that every admin page uses. */

export function Head({ title, back, note, children }: { title: string; back?: [href: string, label: string]; note?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="head">
      <div>
        {back && <Link href={back[0]} className="head-back">{back[1]}</Link>}
        <h1>{title}</h1>
        {note && <p className="soft">{note}</p>}
      </div>
      {children && <div className="head-actions">{children}</div>}
    </header>
  );
}

export function Panel({ title, id, action, className, children }: { title?: string; id?: string; action?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <section className={className ? `panel ${className}` : "panel"} id={id}>
      {title && <div className="panel-head"><h2>{title}</h2>{action}</div>}
      {children}
    </section>
  );
}

export type Tone = "wait" | "go" | "good" | "bad" | "off";
export const Badge = ({ tone, children }: { tone: Tone; children: React.ReactNode }) => <span className="state" data-tone={tone}>{children}</span>;

const ORDER_TONE: Record<OrderStatus, Tone> = { awaiting_payment: "off", placed: "wait", confirmed: "wait", packed: "wait", dispatched: "go", delivered: "good", cancelled: "off" };
export const OrderBadge = ({ status }: { status: OrderStatus }) => <Badge tone={ORDER_TONE[status]}>{STATUS_TEXT[status]}</Badge>;
const RETURN_TONE: Record<ReturnStatus, Tone> = { requested: "wait", approved: "go", received: "wait", refused: "off", closed: "good" };
export const ReturnBadge = ({ status }: { status: ReturnStatus }) => <Badge tone={RETURN_TONE[status]}>{RETURN_TEXT[status]}</Badge>;

export function Tabs({ label, items }: { label: string; items: { href: string; label: string; count?: number; on: boolean }[] }) {
  return (
    <nav className="tabs" aria-label={label}>
      {items.map((t) => <Link key={t.href} href={t.href} aria-current={t.on ? "page" : undefined}>{t.label}{t.count !== undefined && t.count > 0 && <b>{t.count.toLocaleString("en-IN")}</b>}</Link>)}
    </nav>
  );
}

export function Pager({ page, pages, total, href }: { page: number; pages: number; total: number; href: (page: number) => string }) {
  return (
    <nav className="pager-row" aria-label="Pages">
      <span className="soft">{total.toLocaleString("en-IN")} {total === 1 ? "result" : "results"}{pages > 1 && `, page ${page} of ${pages}`}</span>
      {page > 1 && <Link href={href(page - 1)} className="button button-line">Previous</Link>}
      {page < pages && <Link href={href(page + 1)} className="button button-line">Next</Link>}
    </nav>
  );
}

export const Empty = ({ children }: { children: React.ReactNode }) => <p className="empty">{children}</p>;
export const phoneText = (phone: string) => `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`;
export const Phone = ({ number }: { number: string }) => <a href={`tel:+91${number}`} className="phone">{phoneText(number)}</a>;
