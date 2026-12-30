import "./env";

/* Makes the first owner of a real store and prints a one-time link to choose a password:
   npm run staff:owner -- name@example.com "Full name" */

const [email, name] = process.argv.slice(2);
if (!email || !name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.error('Write the email and the name: npm run staff:owner -- name@example.com "Full name"');
  process.exit(1);
}
const { firstOwner } = await import("../src/server/admin/staff");
const { siteUrl } = await import("../src/config/brand");
try {
  const token = await firstOwner({ email, name });
  console.log(`Open this link within 72 hours to choose a password. It works once:\n${siteUrl}/admin/invite/${token}`);
  process.exit(0);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
