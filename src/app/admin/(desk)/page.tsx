import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Head, Panel, Tabs } from "@/components/admin/parts";
import { SalesChart } from "@/components/admin/sales-chart";
import { indianDay } from "@/lib/dates";
import { formatDay } from "@/lib/delivery";
import { chartTicks, formatPaise, shortRupees } from "@/lib/money";
import { dayOf, link, type Params } from "@/lib/query";
import { can, type Staff } from "@/lib/staff";
import { listCoupons } from "@/server/admin/offers";
import { countOrders, dayStart, findArrived } from "@/server/admin/orders";
import { countWork, getSales } from "@/server/admin/reports";
import { countStock } from "@/server/admin/stock";
import { getSettings } from "@/server/services/settings";
import { DateInput } from "@/components/pickers";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Today" };

const DAY = 86_400_000;
const RANGES = [[1, "Today"], [7, "7 days"], [30, "30 days"], [90, "90 days"]] as const;
const back = (day: string, days: number) => indianDay(new Date(dayStart(day).getTime() - days * DAY));

export default async function TodayPage({ searchParams }: { searchParams: Params }) {
  const staff = await needStaff(null, "/admin");
  const q = await searchParams;
  return (
    <>
      <Head title={`Hello, ${staff.name}`} note={formatDay(indianDay(new Date()))} />
      <Work staff={staff} />
      {can(staff, "reports") && <Sales from={dayOf(q.from)} to={dayOf(q.to)} />}
    </>
  );
}

/** What waits for someone. Each person sees only the work of their role. */
async function Work({ staff }: { staff: Staff }) {
  const { lowStock } = await getSettings();
  const [orders, arrived, work, stock, coupons] = await Promise.all([countOrders(), can(staff, "orders") ? findArrived() : new Set(), countWork(), can(staff, "stock") ? countStock(lowStock) : null, can(staff, "offers") ? listCoupons() : null]);
  const tiles: { href: string; label: string; value: string | number; note?: string; urgent?: boolean }[] = [
    ...(can(staff, "orders") ? [
      { href: "/admin/orders?view=placed", label: "Orders to confirm", value: orders.placed },
      { href: "/admin/orders?view=confirmed", label: "Orders to pack", value: orders.confirmed },
      { href: "/admin/orders?view=packed", label: "Orders to send", value: orders.packed },
      { href: "/admin/orders?view=dispatched", label: "Arrived, to finish", value: arrived.size },
      { href: "/admin/orders?view=problem", label: "Late or failed", value: orders.problem, urgent: true },
    ] : []),
    ...(can(staff, "returns") ? [{ href: "/admin/returns", label: "Open returns", value: work.returnsNew + work.returnsOpen, note: work.returnsNew ? `${work.returnsNew} to answer` : undefined }] : []),
    ...(can(staff, "refunds") ? [{ href: "/admin/refunds", label: "Refunds to send", value: work.refunds, note: work.refunds ? shortRupees(work.refundPaise) : undefined, urgent: true }] : []),
    ...(can(staff, "enquiries") ? [{ href: "/admin/enquiries", label: "New enquiries", value: work.enquiriesNew, note: work.enquiriesOpen ? `${work.enquiriesOpen} in progress` : undefined }] : []),
    ...(can(staff, "reviews") ? [{ href: "/admin/reviews", label: "Reviews to check", value: work.reviews }] : []),
    ...(stock ? [{ href: "/admin/stock?view=low", label: "Low stock", value: stock.low }, { href: "/admin/stock?view=out", label: "Sold out", value: stock.out }] : []),
    ...(coupons ? [{ href: "/admin/coupons", label: "Coupons that are on", value: coupons.filter((c) => c.state === "running").length }] : []),
  ];
  return <ul className="work" aria-label="Work that waits">{tiles.map((t) => <li key={t.href}><Link href={t.href} data-zero={t.value === 0} data-urgent={t.urgent && t.value !== 0}><b>{t.value}</b><span>{t.label}{t.note && <small>{t.note}</small>}</span></Link></li>)}</ul>;
}

async function Sales({ from, to }: { from: string | null; to: string | null }) {
  const today = indianDay(new Date());
  const last = to && to <= today ? to : today;
  // At most two years, so one page never asks for too much.
  const first = from && from <= last && from >= back(last, 730) ? from : back(last, 29);
  const s = await getSales(first, last);
  const count = s.days.length;
  const highest = Math.max(...s.days.map((d) => d.sales));
  const ticks = chartTicks(highest);
  const max = ticks.at(-1)! || 1;
  const names = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
  const long = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const preset = last === today ? count : 0;
  const compare = (now: number, before: number) => {
    const period = count === 1 ? "the day before" : `the ${count} days before`;
    if (before === 0) return now === 0 ? `Same as ${period}` : `None in ${period}`;
    const change = Math.round((now / before - 1) * 100);
    return change === 0 ? `Same as ${period}` : `${change > 0 ? "+" : "−"}${Math.abs(change).toLocaleString("en-IN")}% against ${period}`;
  };
  const average = (x: { sales: number; orders: number }) => (x.orders ? Math.round(x.sales / x.orders / 100) * 100 : 0);
  return (
    <>
      <div className="range">
        <h2>Sales</h2>
        <Tabs label="Days" items={RANGES.map(([days, label]) => ({ href: link("/admin", days === 30 ? {} : { from: back(today, days - 1), to: today }), label, on: preset === days }))} />
        <Form action="/admin" className="filters-row" scroll={false} key={`${first}-${last}`}>
          <label>From<DateInput label="From" name="from" period={["from", "to"]} defaultValue={first} max={today} /></label>
          <label>To<DateInput label="To" name="to" period={["from", "to"]} defaultValue={last} max={today} /></label>
          <button type="submit" className="button button-line">Show</button>
        </Form>
      </div>
      <dl className="figures">
        <div><dt>Sales</dt><dd>{formatPaise(s.now.sales)}</dd><p>{compare(s.now.sales, s.last.sales)}</p></div>
        <div><dt>Orders</dt><dd>{s.now.orders.toLocaleString("en-IN")}</dd><p>{compare(s.now.orders, s.last.orders)}</p></div>
        <div><dt>Average order</dt><dd>{formatPaise(average(s.now))}</dd><p>{compare(average(s.now), average(s.last))}</p></div>
        <div><dt>Given back</dt><dd>{formatPaise(s.refundedPaise)}</dd><p>Refunds added in these days</p></div>
      </dl>
      {count > 1 && (
        <Panel title="Sales for each day">
          {highest === 0 ? <p className="soft">No sales in these days.</p> : (
            <SalesChart max={max} ticks={ticks.map((t) => ({ label: shortRupees(t), at: t / max }))} days={s.days.map((d) => ({ label: long.format(new Date(`${d.day}T00:00:00Z`)), short: names.format(new Date(`${d.day}T00:00:00Z`)), paise: d.sales, sales: formatPaise(d.sales), orders: d.orders }))} />
          )}
        </Panel>
      )}
      <div className="three">
        {([["Top products", s.byProduct], ["Top categories", s.byCategory], ["Top brands", s.byBrand]] as const).map(([title, rows]) => (
          <Panel key={title} title={title}>
            {rows.length === 0 ? <p className="soft">No sales in these days.</p> : (
              <table className="mini-table"><thead><tr><th>Name</th><th className="num">Pieces</th><th className="num">Sales</th></tr></thead><tbody>{rows.map((r) => <tr key={r.name}><td>{r.name}</td><td className="num">{r.pieces}</td><td className="num">{formatPaise(r.sales)}</td></tr>)}</tbody></table>
            )}
          </Panel>
        ))}
      </div>
      <p className="soft">Sales are orders that were paid, or will be paid in cash, with GST and delivery. Cancelled orders do not count. The three lists leave out delivery.</p>
    </>
  );
}
