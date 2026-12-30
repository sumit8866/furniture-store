import { sendRefund } from "@/actions/admin/orders";
import { formatTime } from "@/lib/dates";
import { formatPaise } from "@/lib/money";
import { Field } from "../form";
import { ActionForm } from "./action-form";
import { Badge } from "./parts";

type Refund = { id: number; amountPaise: number; reason: string; status: "due" | "sent"; reference: string; createdAt: Date; sentAt: Date | null };

/** One refund, with a form to write down that the money was sent. */
export function RefundRow({ refund: r, method, canSend, isTest, children }: { refund: Refund; method: "online" | "cod"; canSend: boolean; isTest: boolean; children?: React.ReactNode }) {
  return (
    <li className="refund">
      <span>{children}{r.reason}<small>{r.status === "sent" && r.sentAt ? `Sent ${formatTime(r.sentAt)}, reference ${r.reference}` : `Added ${formatTime(r.createdAt)}`}</small></span>
      <Badge tone={r.status === "due" ? "wait" : "good"}>{r.status === "due" ? "To send" : "Sent"}</Badge>
      <b>{formatPaise(r.amountPaise)}</b>
      {r.status === "due" && canSend && (
        <ActionForm action={sendRefund} check="sendRefund" submit={`Mark ${formatPaise(r.amountPaise)} as sent`} done="Refund marked as sent" tone="line" hidden={{ id: r.id }} className="form inline" confirm={{ title: `Was ${formatPaise(r.amountPaise)} sent to the customer?`, text: "Mark it only after the money left your account. This cannot be undone.", yes: "Yes, it was sent" }}>
          <Field label="Reference number" name="reference" maxLength={60} hint={isTest ? "Test mode: leave it empty and the pretend bank makes one." : method === "cod" ? "This order was paid in cash. Send the money by UPI or bank transfer, then write its number here." : "Send the money in your payment service, then write its number here."} />
        </ActionForm>
      )}
    </li>
  );
}
