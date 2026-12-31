export type OrderStatus = "awaiting_payment" | "placed" | "confirmed" | "packed" | "dispatched" | "delivered" | "cancelled";

export const STATUS_TEXT: Record<OrderStatus, string> = {
  awaiting_payment: "Waiting for payment",
  placed: "Order placed",
  confirmed: "Confirmed",
  packed: "Packed",
  dispatched: "On the way",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

/** The normal path of an order, in order. */
export const STEPS: OrderStatus[] = ["placed", "confirmed", "packed", "dispatched", "delivered"];

/** What staff press to move an order on. */
export const NEXT_STEP: Partial<Record<OrderStatus, { to: OrderStatus; label: string }>> = {
  placed: { to: "confirmed", label: "Confirm order" },
  confirmed: { to: "packed", label: "Mark as packed" },
  packed: { to: "dispatched", label: "Send out" },
  dispatched: { to: "delivered", label: "Mark as delivered" },
};

/** Written in the history of an order that is on the way when the customer says it arrived. */
export const ARRIVED = "The customer confirmed the delivery";
type Step = { status: OrderStatus; note: string; createdAt: Date };
/** When the customer confirmed the delivery. A failed delivery written down later makes it open again. */
export function arrivedAt(events: Step[]): Date | null {
  const last = events.findLast((e) => e.status === "dispatched");
  return last?.note === ARRIVED ? last.createdAt : null;
}

export const CANCEL_REASONS = ["I changed my mind", "I found a better price", "The delivery date is too late", "I ordered the wrong product", "Another reason"] as const;

export const STAFF_CANCEL_REASONS = ["The customer asked to cancel", "The product is damaged or missing", "We cannot reach the customer", "We cannot deliver to this address", "The order looks fake"] as const;

export const RETURN_REASONS = ["It arrived damaged", "It does not work properly", "Parts are missing", "The wrong product arrived"] as const;
export type ReturnStatus = "requested" | "approved" | "refused" | "received" | "closed";
export const RETURN_TEXT: Record<ReturnStatus, string> = { requested: "Asked for", approved: "Accepted, waiting for pickup", refused: "Not accepted", received: "Received and checked", closed: "Finished" };

export const DELIVERY_PROBLEMS = ["Nobody was home", "The customer asked for another day", "The address was wrong or not found", "The product did not fit through the door or stairs", "The courier was late"] as const;
