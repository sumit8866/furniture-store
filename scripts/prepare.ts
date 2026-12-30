import { prepareStore } from "../src/server/db/store";
import { fillContent } from "./content";
import { openDatabase, plainly } from "./env";
import { seedIfEmpty } from "./seed";

/* Makes the collections, rules and indexes, and adds the first menus, help and rule pages. Safe to run many times.
     npm run db:prepare                  for a new or an existing database
     npx tsx scripts/prepare.ts --samples  also adds the sample products when there are none */

const { db, close } = await openDatabase();
await plainly(prepareStore(db));
// The samples come first: some menu links and blog posts point to their collections.
if (process.argv.includes("--samples") && (await seedIfEmpty(db))) console.log("Added the sample products.");
// A store without these texts has links that lead nowhere. They are added only once.
if (await fillContent(db)) console.log("Added starting texts for menus, help and pages.");
console.log("The database is ready.");
await close();
