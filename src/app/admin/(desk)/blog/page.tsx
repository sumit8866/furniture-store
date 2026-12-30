import type { Metadata } from "next";
import Link from "next/link";
import { addPost } from "@/actions/admin/content";
import { ActionForm } from "@/components/admin/action-form";
import { Badge, Empty, Head, Pager, Panel } from "@/components/admin/parts";
import { Field } from "@/components/form";
import { ProductImage } from "@/components/product-image";
import { formatPlainDay } from "@/lib/dates";
import { link, pageOf, type Params } from "@/lib/query";
import { listPostsForStaff } from "@/server/admin/content";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Blog" };

const STATE = { shown: ["Shown", "good"], planned: ["Planned", "go"], hidden: ["Hidden", "off"] } as const;

export default async function BlogAdminPage({ searchParams }: { searchParams: Params }) {
  await needStaff("content", "/admin/blog");
  const page = pageOf((await searchParams).page);
  const { rows, total, pages } = await listPostsForStaff(page);
  return (
    <>
      <Head title="Blog" note="A new post is hidden until you show it. A post with a later day comes out on that day." />
      <Panel><ActionForm action={addPost} check="addPost" submit="Start a post" busy="Starting" className="form inline"><Field label="Title of the new post" name="title" maxLength={120} /></ActionForm></Panel>
      {rows.length === 0 ? <Empty>No posts yet.</Empty> : (
        <table className="table">
          <thead><tr><th>Post</th><th>Day</th><th>Status</th></tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td className="main-cell"><div className="with-pic">{p.imageUrl ? <ProductImage src={p.imageUrl} alt="" sizes="48px" /> : <i />}<Link href={`/admin/blog/${p.id}`} className="row-link">{p.title}</Link></div></td>
                <td data-label="Day">{formatPlainDay(p.day)}</td>
                <td data-label="Status"><Badge tone={STATE[p.state][1]}>{STATE[p.state][0]}</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Pager page={page} pages={pages} total={total} href={(n) => link("/admin/blog", { page: n })} />
    </>
  );
}
