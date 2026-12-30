/** Who brings the order, with a link when there is one. */
export function Courier({ order: o }: { order: { courier: string; trackingNumber: string; trackingUrl: string } }) {
  if (!o.courier) return null;
  return <>Your order comes with {o.courier}.{o.trackingNumber && ` Tracking number ${o.trackingNumber}.`}{o.trackingUrl && <> <a href={o.trackingUrl} target="_blank" rel="noopener noreferrer" className="text-link">Follow it on the courier&apos;s website</a></>}</>;
}
