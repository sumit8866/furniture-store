import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { deleteSampleReviews, replyToReview, setReviewStatus } from "@/actions/admin/content";
import { ActionForm } from "@/components/admin/action-form";
import { Badge, Empty, Head, Pager, Panel, Tabs } from "@/components/admin/parts";
import { TextArea } from "@/components/form";
import { Stars } from "@/components/stars";
import { formatDate } from "@/lib/dates";
import { link, one, pageOf, pick, type Params } from "@/lib/query";
import { can } from "@/lib/staff";
import { findReviews, REVIEW_VIEWS } from "@/server/admin/reviews";
import { Dropdown } from "@/components/pickers";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Reviews" };

const LABEL = { pending: "To check", approved: "Shown", hidden: "Hidden" } as const;

export default async function ReviewsAdminPage({ searchParams }: { searchParams: Params }) {
  const staff = await needStaff("reviews", "/admin/reviews");
  const q = await searchParams;
  const view = pick(q.view, REVIEW_VIEWS, "pending");
  const stars = pick(q.stars, ["", "1", "2", "3", "4", "5"], "");
  const f = { status: view, rating: stars ? Number(stars) : null, search: one(q.q), page: pageOf(q.page) };
  const { rows, total, pages, counts, samples } = await findReviews(f);
  return (
    <>
      <Head title="Reviews" note="Customers can review what they bought, after the delivery. A review shows in the shop only after you approve it." />
      <Tabs label="Reviews" items={REVIEW_VIEWS.map((v) => ({ href: link("/admin/reviews", { view: v === "pending" ? null : v }), label: LABEL[v], count: counts[v], on: v === view }))} />
      <Form action="/admin/reviews" className="filters-row" key={`${view} ${f.search} ${stars}`}>
        <input type="hidden" name="view" value={view} />
        <label className="grow">Search<input name="q" type="search" defaultValue={f.search} placeholder="Product, name or words" /></label>
        <label>Stars<Dropdown name="stars" defaultValue={stars}><option value="">All</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}</option>)}</Dropdown></label>
        <button type="submit" className="button">Show</button>
        {(f.search || stars) && <Link href={link("/admin/reviews", { view })} className="text-link">Clear</Link>}
      </Form>
      {view === "pending" && total > 0 && <p className="soft">Hide only bad language, private data or advertising. Honest criticism helps other people, so please show it.</p>}
      {rows.length === 0 ? <Empty>{f.search || stars ? "No review matches this search." : view === "pending" ? "No reviews to check." : "No reviews here."}</Empty> : (
        <ul className="review-rows">
          {rows.map((r) => (
            <li key={r.id} className="panel">
              <div className="panel-head">
                <span><Stars rating={r.rating} /> <b>{r.title}</b></span>
                {r.isSample ? <Badge tone="off">Sample</Badge> : <small className="soft">{formatDate(r.createdAt)}</small>}
              </div>
              <p className="message-text">{r.body}</p>
              <p className="soft">
                {r.author}, about {r.slug ? <a href={`/product/${r.slug}#reviews`} target="_blank" rel="noopener" className="text-link">{r.product}</a> : r.model}
                {r.customerId && can(staff, "customers") && <>. <Link href={`/admin/customers/${r.customerId}`} className="text-link">See the customer</Link></>}
              </p>
              {r.reply && <p className="review-answer"><b>Answer from the store:</b> {r.reply}</p>}
              <div className="review-tools">
                {r.status !== "approved" && <ActionForm action={setReviewStatus} submit="Show it" label={`${r.author} about ${r.model}`} done="Review shown" tone="main" hidden={{ id: r.id, status: "approved" }} className="just-button" />}
                {r.status !== "hidden" && <ActionForm action={setReviewStatus} submit="Hide it" label={`${r.author} about ${r.model}`} done="Review hidden" tone="line" hidden={{ id: r.id, status: "hidden" }} className="just-button" />}
                {!r.isSample && <details className="more wide" data-close><summary>{r.reply ? "Change the answer" : "Answer"}</summary><ActionForm action={replyToReview} check="replyToReview" submit="Save answer" done="Answer saved" tone="line" hidden={{ id: r.id }}><TextArea label="Answer from the store" name="reply" defaultValue={r.reply} maxLength={600} hint="Everybody sees it under the review. Empty the field to remove it." /></ActionForm></details>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pager page={f.page} pages={pages} total={total} href={(page) => link("/admin/reviews", { view, q: f.search, stars, page })} />
      {samples > 0 && (
        <Panel title="Sample reviews" className="medium">
          <p className="soft">The store has {samples.toLocaleString("en-IN")} sample reviews that no customer wrote. Delete them before you sell for real. As soon as you show one real review of a product, its sample reviews disappear by themselves.</p>
          <ActionForm action={deleteSampleReviews} submit="Delete all sample reviews" done="Sample reviews deleted" tone="danger" confirm={{ title: "Delete all sample reviews?", text: "Products without a real review then show no stars. You cannot get the samples back.", yes: "Delete" }} />
        </Panel>
      )}
    </>
  );
}
