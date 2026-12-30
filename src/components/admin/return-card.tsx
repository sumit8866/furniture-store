import { answerReturn, finishWithRefund, finishWithReplacement, receiveReturn } from "@/actions/admin/orders";
import { formatTime } from "@/lib/dates";
import { formatPaise, plainRupees } from "@/lib/money";
import type { StaffOrder } from "@/server/admin/orders";
import { refundFor } from "@/server/admin/returns";
import { Field, Select } from "../form";
import { ActionForm } from "./action-form";
import { Panel, ReturnBadge } from "./parts";

type Props = { order: StaffOrder; item: StaffOrder["returns"][number]; places: { id: number; name: string }[]; canWork: boolean };

/** One return with its next step. */
export function ReturnCard({ order, item: r, places, canWork }: Props) {
  const suggested = Math.min(refundFor(order, order.items, r.items), order.leftPaise);
  const hidden = { id: r.id };
  const replacement = (
    <ActionForm action={finishWithReplacement} check="finishWithReplacement" submit="Send a new piece" done="Return finished" tone={r.wants === "replacement" ? "accent" : "line"} hidden={hidden}>
      <Field label="Courier or driver" name="courier" maxLength={60} />
      <Field label="Tracking number (optional)" name="trackingNumber" maxLength={60} hint="The new piece is taken from stock." />
    </ActionForm>
  );
  const refund = order.leftPaise > 0 && (
    <ActionForm action={finishWithRefund} check="finishWithRefund" submit="Give the money back" done="Return finished. Now send the money." tone={r.wants === "refund" ? "accent" : "line"} hidden={hidden}>
      <Field label="Amount in rupees" name="amountPaise" inputMode="decimal" defaultValue={plainRupees(suggested)} hint={`The customer paid ${formatPaise(refundFor(order, order.items, r.items))} for this. Up to ${formatPaise(order.leftPaise)} is possible.`} />
    </ActionForm>
  );
  return (
    <Panel title="Return" id={`return-${r.id}`} action={<ReturnBadge status={r.status} />} className={["requested", "approved", "received"].includes(r.status) ? "now" : undefined}>
      <ul className="plain">{r.items.map((i) => <li key={i.itemId}><b>{i.quantity} × {i.name}</b></li>)}</ul>
      <p>{r.reason}.{r.details && ` “${r.details}”`} The customer wants {r.wants === "refund" ? "the money back" : "a new piece"}. <span className="soft">Asked {formatTime(r.createdAt)}.</span></p>
      {r.answer && <p>Your answer: {r.answer}</p>}
      {r.outcome === "refund" && <p>Finished with a refund. See payments and refunds below.</p>}
      {r.outcome === "replacement" && <p>A new piece was sent with {r.courier}{r.trackingNumber && `, ${r.trackingNumber}`}.</p>}
      {canWork && r.status === "requested" && (
        <div className="two">
          <ActionForm action={answerReturn} check="answerReturn" submit="Accept return" done="Return accepted" tone="accent" hidden={{ ...hidden, accept: "yes" }}><Field label="Message to the customer (optional)" name="answer" maxLength={300} placeholder="We pick it up on Tuesday" /></ActionForm>
          <ActionForm action={answerReturn} check="answerReturn" submit="Refuse return" done="Return refused" tone="line" hidden={{ ...hidden, accept: "no" }}><Field label="Reason for refusing" name="answer" maxLength={300} hint="The customer sees this." /></ActionForm>
        </div>
      )}
      {canWork && r.status === "approved" && (
        <ActionForm action={receiveReturn} check="receiveReturn" submit="The product is back" done="Return received" tone="accent" hidden={hidden}>
          <div className="cols">
            <Select label="Can it be sold again?" name="backOnSale" defaultValue=""><option value="" disabled>Check it first</option><option value="no">No, it is damaged</option><option value="yes">Yes, put it back on sale</option></Select>
            <Select label="Where does it go?" name="locationId" hint="Only for products you put back on sale.">{places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
          </div>
        </ActionForm>
      )}
      {canWork && r.status === "received" && (
        <div className="two">
          {r.wants === "refund" && refund}
          {replacement}
          {r.wants !== "refund" && refund}
        </div>
      )}
      {!canWork && ["requested", "approved", "received"].includes(r.status) && <p className="soft">The warehouse answers and checks returns.</p>}
    </Panel>
  );
}
