import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteBlock, saveBlock, showBlock } from "@/actions/admin/content";
import { ActionForm } from "@/components/admin/action-form";
import { LinkChoices, LinkField } from "@/components/admin/link-field";
import { Badge, Head, Panel } from "@/components/admin/parts";
import { PickList } from "@/components/admin/pick-list";
import { PictureUpload } from "@/components/admin/uploads";
import { Field, Select, TextArea } from "@/components/form";
import { ProductImage } from "@/components/product-image";
import { BLOCKS, MAX_PROMISES, MAX_ROOMS, type BlockData } from "@/lib/blocks";
import { idOf } from "@/lib/query";
import { getBlock, listCategoryChoices, listCollectionChoices } from "@/server/admin/content";
import { listLinkChoices } from "@/server/admin/links";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Home page block" };

export default async function BlockPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = await params;
  await needStaff("content", `/admin/home/${encodeURIComponent(raw)}`);
  const id = idOf(raw);
  const found = id ? await getBlock(id) : null;
  if (!found) notFound();
  const { block, isActive } = found;
  const about = block && BLOCKS[block.type];
  const pictures = !block ? [] : "image" in block ? [{ image: block.image, title: "" }] : block.type === "rooms" ? block.items : [];
  // A saved list closes its gaps, so the form is drawn again to show each item in its new place.
  const drawAgain = block && "items" in block ? JSON.stringify(block.items.map((i) => i.title)) : "form";
  return (
    <>
      <Head title={about?.label ?? "Broken block"} back={["/admin/home", "Home page"]} note={about?.text}><Badge tone={isActive ? "good" : "off"}>{isActive ? "Shown" : "Hidden"}</Badge><Link href="/admin/preview/home" target="_blank" className="button button-line">Preview</Link></Head>
      <div className="split">
        <Panel>
          {block ? <ActionForm key={drawAgain} action={saveBlock} check={`saveBlock-${block.type}`} submit="Save changes" done="Block saved" hidden={{ id: found.id }}><Fields block={block} /></ActionForm> : <p>The data of this block cannot be read. Delete it and add a new one.</p>}
        </Panel>
        <aside className="stack">
          {pictures.map((p, i) => (
            <Panel key={i} title={p.title ? `Picture: ${p.title}` : "Picture"}>
              <ProductImage src={p.image} alt="" sizes="300px" className="group-picture" />
              <PictureUpload to="block" id={found.id} item={i} label="Change photo" />
              {block!.type === "hero" && <p className="soft">Best size: 2240 by 700 pixels. The text covers the left side, so keep that part calm.</p>}
            </Panel>
          ))}
          <Panel>
            {block && <ActionForm action={showBlock} submit={isActive ? "Hide in the shop" : "Show in the shop"} done={isActive ? "Block hidden" : "Block shown"} tone={isActive ? "line" : "accent"} hidden={{ id: found.id, isActive: isActive ? "" : "on" }} />}
            <ActionForm action={deleteBlock} submit="Delete this block" tone="danger" hidden={{ id: found.id }} confirm={{ title: "Delete this block?", text: "Its texts and uploaded pictures are deleted too.", yes: "Delete" }} />
          </Panel>
        </aside>
      </div>
    </>
  );
}

async function Fields({ block: b }: { block: BlockData }) {
  const title = <Field label="Title" name="title" defaultValue={b.type === "promises" ? "" : b.title} maxLength={80} />;
  switch (b.type) {
    case "hero":
    case "story":
      return (
        <>
          <LinkChoices choices={await listLinkChoices()} />
          {title}
          <TextArea label="Text (optional)" name="text" defaultValue={b.text} maxLength={240} />
          <div className="cols"><Field label="Text of the button" name="linkText" defaultValue={b.linkText} maxLength={30} /><LinkField label="The button opens" defaultValue={b.href} /></div>
          <Field label="What the picture shows" name="imageAlt" defaultValue={b.imageAlt} maxLength={160} hint="Screen readers say this to people who cannot see the picture." />
        </>
      );
    case "promises":
      return Array.from({ length: MAX_PROMISES }, (_, i) => <div key={i} className="cols"><Field label={`Promise ${i + 1}`} name={`title-${i}`} defaultValue={b.items[i]?.title} maxLength={60} /><Field label="Short text (optional)" name={`text-${i}`} defaultValue={b.items[i]?.text} maxLength={90} /></div>);
    case "rooms":
      return (
        <>
          <LinkChoices choices={await listLinkChoices()} />
          {title}
          <p className="soft">Empty items are left out. Save a new item first, then add its picture.</p>
          {Array.from({ length: MAX_ROOMS }, (_, i) => (
            <fieldset key={i} className="gap-top">
              <legend>Item {i + 1}</legend>
              <div className="cols"><Field label="Title" name={`title-${i}`} defaultValue={b.items[i]?.title} maxLength={60} /><LinkField name={`href-${i}`} defaultValue={b.items[i]?.href} hint={undefined} /></div>
              <Field label="Short text (optional)" name={`text-${i}`} defaultValue={b.items[i]?.text} maxLength={120} />
            </fieldset>
          ))}
        </>
      );
    case "categories": {
      const all = await listCategoryChoices();
      const parents = all.filter((c) => c.parentId === null);
      const choices = parents.flatMap((p) => [{ value: p.slug, label: p.name, group: p.name }, ...all.filter((c) => c.parentId === p.id).map((c) => ({ value: c.slug, label: c.name, group: p.name }))]);
      return <>{title}<PickList label="Categories" name="slugs" choices={choices} start={b.slugs} max={28} /></>;
    }
    case "products":
      return (
        <>
          {title}
          <Select label="Collection" name="collection" defaultValue={b.collection} hint="Its first ten products show, with a link to the rest.">
            <option value="" disabled>Choose</option>
            {(await listCollectionChoices()).map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </Select>
        </>
      );
    case "stores":
      return <>{title}<TextArea label="Text (optional)" name="text" defaultValue={b.text} maxLength={240} /></>;
    default:
      return title;
  }
}
