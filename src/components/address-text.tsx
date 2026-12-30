type Props = { name: string; phone: string; line1: string; line2: string; city: string; state: string; pincode: string };

export function AddressText({ address: a, kind }: { address: Props; kind?: string }) {
  return (
    <span className="address-text">
      <b>{a.name}{kind && <i>{kind}</i>}</b>
      <span>{a.line1}{a.line2 && `, ${a.line2}`}</span>
      <span>{a.city}, {a.state} {a.pincode}</span>
      <span>Phone {a.phone}</span>
    </span>
  );
}
