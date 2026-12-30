import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Breadcrumbs, JsonLd } from "@/components/breadcrumbs";
import { Icon } from "@/components/icons";
import { RichText } from "@/components/rich-text";
import { plainText } from "@/lib/rich";
import { one, type Params } from "@/lib/query";
import { getHelp } from "@/server/services/content";

export const metadata: Metadata = { title: "Help", description: "Answers about orders, delivery, payment, returns and care.", alternates: { canonical: "/help" } };

export default async function HelpPage({ searchParams }: { searchParams: Params }) {
  const search = one((await searchParams).q);
  const topics = await getHelp(search);
  const found = topics.reduce((n, t) => n + t.questions.length, 0);
  return (
    <div className="wrap">
      <header className="page-head"><Breadcrumbs trail={[{ name: "Help", href: "/help" }]} /><h1>How can we help?</h1></header>
      <Form action="/help" className="find" role="search" key={search}>
        <input name="q" type="search" defaultValue={search} aria-label="Search the answers" placeholder="Search, for example: refund" maxLength={80} />
        <button type="submit" className="button">Search</button>
      </Form>
      {search && <p className="find-note" role="status">{found === 0 ? `No answer has "${search}".` : `${found} ${found === 1 ? "answer" : "answers"} for "${search}".`} <Link href="/help" className="text-link">Show all questions</Link></p>}
      <div className="help">
        {!search && topics.length > 1 && <nav aria-label="Topics"><ul>{topics.map((t) => <li key={t.id}><a href={`#${t.slug}`}>{t.title}</a></li>)}</ul></nav>}
        <div>
          {topics.map((t) => (
            <section key={t.id} id={t.slug} aria-label={t.title}>
              <h2>{t.title}</h2>
              {t.questions.map((q) => <details key={q.id} className="fold" open={search !== "" && found <= 3}><summary>{q.question}</summary><RichText text={q.answer} small /></details>)}
            </section>
          ))}
          <section className="help-more"><Icon name="user" size={26} /><div><h2>Still need help?</h2><p>Write to us, and a person from our team answers.</p></div><Link href="/pages/contact" className="button">Contact us</Link></section>
        </div>
      </div>
      {!search && found > 0 && <JsonLd data={{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: topics.flatMap((t) => t.questions).map((q) => ({ "@type": "Question", name: q.question, acceptedAnswer: { "@type": "Answer", text: plainText(q.answer) } })) }} />}
    </div>
  );
}
