import { formatTime } from "@/lib/dates";
import { ARRIVED, STATUS_TEXT, STEPS, type OrderStatus } from "@/lib/order-status";

export function OrderSteps({ status, events, deliveryLabel }: { status: OrderStatus; events: { status: OrderStatus; note: string; createdAt: Date }[]; deliveryLabel: string }) {
  const now = STEPS.indexOf(status);
  return (
    <ol className="order-steps">
      {STEPS.map((step, i) => {
        const event = events.findLast((e) => e.status === step && e.note !== ARRIVED);
        return (
          <li key={step} data-done={i <= now} aria-current={i === now ? "step" : undefined}>
            <b>{STATUS_TEXT[step]}</b>
            <span>{i <= now && event ? formatTime(event.createdAt) : step === "delivered" ? `By ${deliveryLabel}` : ""}</span>
          </li>
        );
      })}
    </ol>
  );
}
