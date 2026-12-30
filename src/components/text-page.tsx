import Link from "next/link";
import type { EnquiryKind } from "@/lib/enquiries";
import { getStores } from "@/server/services/product";
import { getSiteTexts } from "@/server/services/site";
import { getCustomer } from "@/server/session";
import { EnquiryForm } from "./enquiry-form";
import { RichText } from "./rich-text";

/** A page with text and, for some pages, a form next to the ways to reach the store. */
export async function TextPage({ page, children }: { page: { title: string; summary: string; body: string; form: EnquiryKind | null }; /** The path above the title. */ children?: React.ReactNode }) {
  const customer = page.form ? await getCustomer() : null;
  return (
    <>
      <header className="page-head">{children}<h1>{page.title}</h1>{page.summary && <p>{page.summary}</p>}</header>
      <div className={page.form ? "text-page with-form" : "text-page"}>
        <div>
          <RichText text={page.body} />
          {page.form && <EnquiryForm kind={page.form} person={{ name: customer?.name ?? "", phone: customer?.phone ?? "", email: customer?.email ?? "" }} />}
        </div>
        {page.form && <Reach />}
      </div>
    </>
  );
}

async function Reach() {
  const [texts, stores] = await Promise.all([getSiteTexts(), getStores()]);
  return (
    <aside className="reach">
      {(texts.helpPhone || texts.helpEmail || texts.helpHours) && (
        <section>
          <h2>{texts.helpPhone || texts.helpEmail ? "Call or write" : "When we are open"}</h2>
          {texts.helpPhone && <p><a href={`tel:+91${texts.helpPhone}`} className="text-link">+91 {texts.helpPhone.slice(0, 5)} {texts.helpPhone.slice(5)}</a></p>}
          {texts.helpEmail && <p><a href={`mailto:${texts.helpEmail}`} className="text-link">{texts.helpEmail}</a></p>}
          {texts.helpHours && <p>{texts.helpHours}</p>}
        </section>
      )}
      {stores.length > 0 && <section><h2>Visit a store</h2><p>{stores.slice(0, 6).map((s) => s.city).join(", ")}</p><p><Link href="/stores" className="text-link">Find a store</Link></p></section>}
      <section><h2>Quick answers</h2><p><Link href="/help" className="text-link">Help page</Link></p><p><Link href="/track" className="text-link">Track an order</Link></p></section>
    </aside>
  );
}
