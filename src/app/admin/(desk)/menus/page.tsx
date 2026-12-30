import type { Metadata } from "next";
import { deleteMenuLink, moveMenuLink, saveMenuLink, saveSiteTexts } from "@/actions/admin/content";
import { ActionForm } from "@/components/admin/action-form";
import { LinkChoices, LinkField } from "@/components/admin/link-field";
import { MoveButtons } from "@/components/admin/move-buttons";
import { Badge, Head, Panel, Tabs } from "@/components/admin/parts";
import { Check, Field } from "@/components/form";
import { PLACE_KEYS, PLACES, SOCIAL, type Social } from "@/lib/content";
import { pick, type Params } from "@/lib/query";
import { listMenuLinks } from "@/server/admin/content";
import { listLinkChoices } from "@/server/admin/links";
import { readSiteTexts } from "@/server/services/site";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Menus" };

export default async function MenusPage({ searchParams }: { searchParams: Params }) {
  await needStaff("content", "/admin/menus");
  const tab = pick((await searchParams).tab, ["links", "texts"], "links");
  return (
    <>
      <Head title="Menus" />
      <Tabs label="Menus" items={[{ href: "/admin/menus", label: "Links", on: tab === "links" }, { href: "/admin/menus?tab=texts", label: "Top and bottom texts", on: tab === "texts" }]} />
      <LinkChoices choices={await listLinkChoices()} />
      {tab === "links" ? <Links /> : <Texts />}
    </>
  );
}

async function Links() {
  const all = await listMenuLinks();
  return (
    <div className="split-even">
      {PLACE_KEYS.map((place) => {
        const links = all.filter((l) => l.place === place);
        return (
          <Panel key={place} title={PLACES[place].label}>
            <p className="soft">{PLACES[place].text} Up to {PLACES[place].max} links.</p>
            <ul className="rows">
              {links.map((l, i) => (
                <li key={l.id}>
                  <span>{l.label}<small>{l.href}</small></span>
                  {!l.isActive && <Badge tone="off">Hidden</Badge>}
                  <MoveButtons action={moveMenuLink} id={l.id} name={l.label} first={i === 0} last={i === links.length - 1} />
                  <details className="more wide" data-close><summary>Edit</summary>
                    <ActionForm action={saveMenuLink} check="saveMenuLink" submit="Save" done="Link saved" tone="line" hidden={{ id: l.id, place }}><LinkFields label={l.label} href={l.href} on={l.isActive} /></ActionForm>
                    <ActionForm action={deleteMenuLink} submit="Delete" done="Link deleted" tone="text" hidden={{ id: l.id }} className="just-button" confirm={{ title: `Delete the link "${l.label}"?`, yes: "Delete" }} />
                  </details>
                </li>
              ))}
            </ul>
            <details className="more wide" data-close><summary>Add a link</summary><ActionForm action={saveMenuLink} check="saveMenuLink" submit="Add link" done="Link added" hidden={{ id: "", place }} reset><LinkFields label="" href="" on /></ActionForm></details>
          </Panel>
        );
      })}
    </div>
  );
}

const LinkFields = ({ label, href, on }: { label: string; href: string; on: boolean }) => (
  <>
    <div className="cols"><Field label="Text" name="label" defaultValue={label} maxLength={40} /><LinkField label="Opens" defaultValue={href} /></div>
    <Check label="Show it in the shop" name="isActive" defaultChecked={on} />
  </>
);

async function Texts() {
  const t = await readSiteTexts();
  return (
    <Panel className="medium">
      <ActionForm action={saveSiteTexts} check="saveSiteTexts" submit="Save changes" done="Texts saved" className="form long">
        <h2>Top of every page</h2>
        <Field label="Message line (optional)" name="announcement" defaultValue={t.announcement} maxLength={140} hint="Leave it empty to hide the line." />
        <LinkField label="The message opens (optional)" name="announcementHref" defaultValue={t.announcementHref} />
        <h2 className="gap-top">Contact</h2>
        <p className="soft">These show in the footer and on the contact page. Leave a field empty to hide it.</p>
        <div className="cols"><Field label="Phone number" name="helpPhone" type="tel" defaultValue={t.helpPhone} /><Field label="Email" name="helpEmail" type="email" defaultValue={t.helpEmail} maxLength={120} /></div>
        <Field label="When help is open" name="helpHours" defaultValue={t.helpHours} maxLength={80} />
        <h2 className="gap-top">Footer</h2>
        <Field label="Short text about the store" name="footerText" defaultValue={t.footerText} maxLength={200} />
        <Field label="Last line" name="footerNote" defaultValue={t.footerNote} maxLength={200} />
        <div className="cols">{(Object.keys(SOCIAL) as Social[]).map((key) => <Field key={key} label={`${SOCIAL[key]} link (optional)`} name={key} type="url" defaultValue={t[key]} placeholder="https://" maxLength={300} />)}</div>
      </ActionForm>
    </Panel>
  );
}
