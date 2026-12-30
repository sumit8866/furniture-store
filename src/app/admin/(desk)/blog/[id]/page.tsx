import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deletePost, savePost } from "@/actions/admin/content";
import { ActionForm } from "@/components/admin/action-form";
import { Badge, Head, Panel } from "@/components/admin/parts";
import { RichArea } from "@/components/admin/rich-area";
import { PictureUpload } from "@/components/admin/uploads";
import { Check, Field, Select, TextArea } from "@/components/form";
import { ProductImage } from "@/components/product-image";
import { idOf } from "@/lib/query";
import { getPostForStaff, listCollectionChoices } from "@/server/admin/content";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Blog post" };

export default async function PostEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = await params;
  await needStaff("content", `/admin/blog/${encodeURIComponent(raw)}`);
  const id = idOf(raw);
  const post = id ? await getPostForStaff(id) : null;
  if (!post) notFound();
  const collections = await listCollectionChoices();
  return (
    <>
      <Head title={post.title} back={["/admin/blog", "Blog"]}><Badge tone={post.isActive ? "good" : "off"}>{post.isActive ? "Shown" : "Hidden"}</Badge><Link href={`/admin/preview/blog/${post.id}`} target="_blank" className="button button-line">Preview</Link></Head>
      <div className="split">
        <Panel>
          <ActionForm action={savePost} check="savePost" submit="Save changes" done="Post saved" hidden={{ id: post.id }} className="form long">
            <Field label="Title" name="title" defaultValue={post.title} maxLength={120} />
            <TextArea label="Short text (optional)" name="summary" defaultValue={post.summary} maxLength={240} rows={2} hint="Shows in lists and in search engines." />
            <RichArea label="Post" name="body" defaultValue={post.body} rows={20} />
            <div className="cols">
              <Field label="Day" name="day" type="date" defaultValue={post.day} />
              <Select label="Products under the post" name="collectionId" defaultValue={post.collectionId ?? ""}><option value="">None</option>{collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
            </div>
            <Field label="Address" name="slug" defaultValue={post.slug} maxLength={80} spellCheck={false} hint="The end of the link: /blog/... Old links stop working when you change it." />
            <Field label="What the picture shows" name="imageAlt" defaultValue={post.imageAlt} maxLength={160} />
            <Check label="Show it in the shop" name="isActive" defaultChecked={post.isActive} />
          </ActionForm>
        </Panel>
        <aside className="stack">
          <Panel title="Picture">{post.imageUrl && <ProductImage src={post.imageUrl} alt="" sizes="300px" className="group-picture" />}<PictureUpload to="post" id={post.id} label={post.imageUrl ? "Change photo" : "Add a photo"} /></Panel>
          <Panel><ActionForm action={deletePost} submit="Delete this post" tone="danger" hidden={{ id: post.id }} confirm={{ title: `Delete "${post.title}"?`, text: "The text and its picture are deleted.", yes: "Delete" }} /></Panel>
        </aside>
      </div>
    </>
  );
}
