import type { Metadata } from "next";
import Link from "next/link";
import { addBlock, moveBlock, showBlock } from "@/actions/admin/content";
import { ActionForm } from "@/components/admin/action-form";
import { MoveButtons } from "@/components/admin/move-buttons";
import { Badge, Empty, Head, Panel } from "@/components/admin/parts";
import { BLOCKS, BLOCK_TYPES, blockTitle } from "@/lib/blocks";
import { listBlocks } from "@/server/admin/content";
import { needStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Home page" };

export default async function HomeListPage() {
  await needStaff("content", "/admin/home");
  const blocks = await listBlocks();
  return (
    <>
      <Head title="Home page" note="The home page is made of blocks. They show in this order."><Link href="/admin/preview/home" target="_blank" className="button button-line">Preview with hidden blocks</Link></Head>
      <div className="split">
        <Panel>
          {blocks.length === 0 ? <Empty>The home page is empty. Add a block.</Empty> : (
            <ol className="rows">
              {blocks.map(({ id, isActive, block }, i) => (
                <li key={id}>
                  <span><Link href={`/admin/home/${id}`} className="row-link">{block ? blockTitle(block) || "No title" : "Broken block"}</Link><small>{block ? BLOCKS[block.type].label : "Open it to delete it"}</small></span>
                  <Badge tone={isActive ? "good" : "off"}>{isActive ? "Shown" : "Hidden"}</Badge>
                  <ActionForm action={showBlock} submit={isActive ? "Hide" : "Show"} label={block ? blockTitle(block) : "Broken block"} busy="Saving" done={isActive ? "Block hidden" : "Block shown"} tone="text" hidden={{ id, isActive: isActive ? "" : "on" }} className="just-button" />
                  <MoveButtons action={moveBlock} id={id} name={block ? blockTitle(block) : "Broken block"} first={i === 0} last={i === blocks.length - 1} />
                </li>
              ))}
            </ol>
          )}
        </Panel>
        <Panel title="Add a block">
          <ul className="rows">
            {BLOCK_TYPES.map((type) => (
              <li key={type}>
                <span><b>{BLOCKS[type].label}</b><small>{BLOCKS[type].text}</small></span>
                <ActionForm action={addBlock} submit="Add" label={BLOCKS[type].label} busy="Adding" tone="text" hidden={{ type }} className="just-button" />
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
