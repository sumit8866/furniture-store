"use client";

import { useState } from "react";

type Day = { label: string; short: string; paise: number; sales: string; orders: number };

/** Sales for each day. One colour, so no legend: the title says what it shows. The table has the same numbers. */
export function SalesChart({ days, ticks, max }: { days: Day[]; ticks: { label: string; at: number }[]; max: number }) {
  const [active, setActive] = useState<number | null>(null);
  const shown = active === null ? null : days[active]!;
  const move = (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (e.key === "Escape") setActive(null);
    if (!step) return;
    e.preventDefault();
    setActive((now) => Math.min(days.length - 1, Math.max(0, (now ?? (step > 0 ? -1 : days.length)) + step)));
  };
  // About seven dates fit under the chart. The first one is always there.
  const every = Math.ceil(days.length / 7);
  return (
    <figure className="chart">
      <div className="chart-plot" tabIndex={0} role="group" aria-label="Sales for each day. Use the left and right arrow keys to read them." onKeyDown={move} onBlur={() => setActive(null)} onPointerLeave={() => setActive(null)}>
        {ticks.map((t) => <i key={t.at} className="chart-line" style={{ bottom: `${t.at * 100}%` }}><span>{t.label}</span></i>)}
        <ol>
          {days.map((d, i) => (
            <li key={d.label} data-on={i === active} onPointerEnter={() => setActive(i)} onPointerDown={() => setActive(i)}>
              {d.paise > 0 && <b style={{ height: `${(d.paise / max) * 100}%` }} />}
            </li>
          ))}
        </ol>
        {shown && active !== null && <p className="chart-tip" role="status" style={{ left: `${((active + 0.5) / days.length) * 100}%` }} data-side={active > days.length * 0.72 ? "left" : active < days.length * 0.28 ? "right" : "middle"}><b>{shown.sales}</b>{shown.orders} {shown.orders === 1 ? "order" : "orders"}<br />{shown.label}</p>}
      </div>
      <ol className="chart-days" aria-hidden="true">{days.map((d, i) => <li key={d.label}>{i % every === 0 && <span>{d.short}</span>}</li>)}</ol>
      <details className="more">
        <summary>Show as a table</summary>
        <div className="chart-table"><table className="mini-table"><thead><tr><th>Day</th><th className="num">Orders</th><th className="num">Sales</th></tr></thead><tbody>{days.toReversed().map((d) => <tr key={d.label}><td>{d.label}</td><td className="num">{d.orders}</td><td className="num">{d.sales}</td></tr>)}</tbody></table></div>
      </details>
    </figure>
  );
}
