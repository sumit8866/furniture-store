import "server-only";
import { z } from "zod";
import { getDb } from "@/server/db/client";
import { blockData, type BlockData } from "@/lib/blocks";
import { cardsById } from "./listing";

export type HomeBlock = BlockData & { id: number };

/** Blocks for one page in order. A block with wrong data is skipped so it cannot break the whole page. The admin preview also asks for hidden ones. */
export async function getBlocks(page: string, hiddenToo = false): Promise<(HomeBlock & { hidden: boolean })[]> {
  const rows = await getDb().pageBlocks.find({ page, ...(hiddenToo ? {} : { isActive: true }) }, { sort: { sort: 1, id: 1 } });
  return rows.flatMap((row) => {
    const parsed = blockData.safeParse({ ...row.data, type: row.type });
    if (!parsed.success) console.error(`Page block ${row.id} (${row.type}) was skipped:`, z.prettifyError(parsed.error));
    return parsed.success ? [{ ...parsed.data, id: row.id, hidden: !row.isActive }] : [];
  });
}

export async function getCollectionCards(slug: string, limit = 10) {
  const db = getDb();
  const collection = await db.collections.one({ slug }, { pick: ["id"] });
  const members = collection ? await db.collectionProducts.find({ collectionId: collection.id }, { sort: { sort: 1, productId: 1 } }) : [];
  return cardsById(members.map((m) => m.productId), limit, { stock: { $gt: 0 } });
}
