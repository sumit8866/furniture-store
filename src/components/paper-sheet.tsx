import "./paper-sheet.css";
import { formatDate } from "@/lib/dates";
import { STATE_CODES, type Paper } from "@/lib/tax";
import { PrintButton } from "./print-button";

const money = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rs = (paise: number) => money.format(paise / 100);
const place = (state: string) => `${state} (${STATE_CODES[state] ?? "?"})`;

/** An invoice or a credit note, ready to print on A4. Everything on it was saved when it was made. */
export function PaperSheet({ paper, back }: { paper: { kind: "invoice" | "credit_note"; number: string; issuedAt: Date; data: Paper }; back: [href: string, label: string] }) {
  const { seller, buyer, lines, totalPaise, against, reason, orderNumber, orderedAt } = paper.data;
  const real = seller.gstin !== "";
  const same = seller.state === buyer.state;
  const sum = (key: "taxablePaise" | "cgstPaise" | "sgstPaise" | "igstPaise") => lines.reduce((n, l) => n + l[key], 0);
  const title = paper.kind === "invoice" ? (real ? "Tax invoice" : "Sample invoice") : real ? "Credit note" : "Sample credit note";
  return (
    <main className="sheet-page" id="main">
      <div className="sheet-bar"><a href={back[0]} className="text-link">{back[1]}</a><PrintButton /></div>
      <article className="sheet">
        <header>
          <div><h1>{title}</h1><p>{paper.number}<br />{formatDate(paper.issuedAt)}</p></div>
          <address><b>{seller.name}</b><br />{seller.address}<br />{seller.state}{seller.gstin && <><br />GSTIN {seller.gstin}</>}{seller.phone && <><br />Phone {seller.phone}</>}{seller.email && <><br />{seller.email}</>}</address>
        </header>
        {!real && <p className="sheet-warn">Sample. The store has no GST number yet, so this is not a valid tax {paper.kind === "invoice" ? "invoice" : "document"}.</p>}
        <div className="sheet-facts">
          <address><small>{paper.kind === "invoice" ? "Bill to and ship to" : "Customer"}</small><b>{buyer.name}</b><br />{buyer.line1}{buyer.line2 && <><br />{buyer.line2}</>}<br />{buyer.city}, {buyer.state} {buyer.pincode}<br />Phone {buyer.phone}</address>
          <dl>
            <div><dt>Order</dt><dd>{orderNumber}</dd></div>
            <div><dt>Order date</dt><dd>{formatDate(new Date(orderedAt))}</dd></div>
            <div><dt>Place of supply</dt><dd>{place(buyer.state)}</dd></div>
            {against ? <><div><dt>Lowers invoice</dt><dd>{against.number}, {formatDate(new Date(against.issuedAt))}</dd></div><div><dt>Reason</dt><dd>{reason}</dd></div></> : <div><dt>Reverse charge</dt><dd>No</dd></div>}
          </dl>
        </div>
        <div className="sheet-scroll">
          <table>
            <thead>
              <tr><th>Product</th><th>HSN</th><th className="num">Qty</th><th className="num">Before tax</th><th className="num">GST</th>{same ? <><th className="num">CGST</th><th className="num">SGST</th></> : <th className="num">IGST</th>}<th className="num">Total</th></tr>
            </thead>
            <tbody>
              {lines.map((l, i) => (
                <tr key={i}>
                  <td>{l.name}{l.sku && <small>{l.sku}</small>}</td><td>{l.hsn}</td><td className="num">{l.quantity}</td><td className="num">{rs(l.taxablePaise)}</td><td className="num">{l.gstPercent}%</td>
                  {same ? <><td className="num">{rs(l.cgstPaise)}</td><td className="num">{rs(l.sgstPaise)}</td></> : <td className="num">{rs(l.igstPaise)}</td>}
                  <td className="num">{rs(l.totalPaise)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr><td colSpan={3}>Total in rupees</td><td className="num">{rs(sum("taxablePaise"))}</td><td />{same ? <><td className="num">{rs(sum("cgstPaise"))}</td><td className="num">{rs(sum("sgstPaise"))}</td></> : <td className="num">{rs(sum("igstPaise"))}</td>}<td className="num">{rs(totalPaise)}</td></tr>
            </tfoot>
          </table>
        </div>
        <footer><p>Prices include GST. Discounts are already taken off.</p><p className="sheet-sign">For {seller.name}<span>Authorised signature</span></p></footer>
      </article>
    </main>
  );
}
