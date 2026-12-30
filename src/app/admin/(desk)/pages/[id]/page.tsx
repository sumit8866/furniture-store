import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deletePage, savePage } from "@/actions/admin/content";
import { ActionForm } from "@/components/admin/action-form";
import { Badge, Head, Panel } from "@/components/admin/parts";
import { RichArea } from "@/components/admin/rich-area";
import { Check, Field, Select, TextArea } from "@/components/form";
import { KEPT_PAGES } from "@/lib/content";
import { ENQUIRIES, ENQUIRY_KINDS } from "@/lib/enquiries";
import { idOf } from "@/lib/query";
import { getPageForStaff } from "@/server/admin/content";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Page" };

export default async function PageEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = await params;
  await needStaff("content", `/admin/pages/${encodeURIComponent(raw)}`);
  const id = idOf(raw);
  const page = id ? await getPageForStaff(id) : null;
  if (!page) notFound();
  const kept = KEPT_PAGES.includes(page.slug);
  return (
    <>
      <Head title={page.title} back={["/admin/pages", "Pages"]}><Badge tone={page.isActive ? "good" : "off"}>{page.isActive ? "Shown" : "Hidden"}</Badge><Link href={`/admin/preview/pages/${page.id}`} target="_blank" className="button button-line">Preview</Link></Head>
      <div className="split">
        <Panel>
          <ActionForm action={savePage} check="savePage" submit="Save changes" done="Page saved" hidden={{ id: page.id, ...(kept && { isActive: "on" }) }} className="form long">
            <Field label="Title" name="title" defaultValue={page.title} maxLength={120} />
            <TextArea label="Short text (optional)" name="summary" defaultValue={page.summary} maxLength={240} rows={2} hint="Shows under the title and in search engines." />
            <RichArea label="Text" name="body" defaultValue={page.body} rows={20} />
            <Select label="Form under the text" name="form" defaultValue={page.form ?? ""} hint="Messages arrive under Enquiries.">
              <option value="">None</option>
              {ENQUIRY_KINDS.map((k) => <option key={k} value={k}>{ENQUIRIES[k].label}</option>)}
            </Select>
            <Field label="Address" name="slug" defaultValue={page.slug} maxLength={80} readOnly={kept} spellCheck={false} hint={kept ? "The shop itself links to this page, so its address stays." : "The end of the link: /pages/... Old links stop working when you change it."} />
            {!kept && <Check label="Show it in the shop" name="isActive" defaultChecked={page.isActive} />}
          </ActionForm>
        </Panel>
        <aside className="stack">
          {kept ? <Panel title="A fixed page"><p className="soft">The shop itself links to this page. You can change its text, but you cannot hide or delete it.</p></Panel> : (
            <Panel><ActionForm action={deletePage} submit="Delete this page" tone="danger" hidden={{ id: page.id }} confirm={{ title: `Delete "${page.title}"?`, text: "The text is deleted.", yes: "Delete" }} /></Panel>
          )}
        </aside>
      </div>
    </>
  );
}
