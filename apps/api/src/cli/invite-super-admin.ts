import { invitationRequestSchema } from "@academic-classes/contracts/staff";
import { createDatabase } from "@academic-classes/db";
import { inviteSuperAdmin } from "../modules/identity/setup.js";

// Run on the server for the first Super Admin, or when every Super Admin is locked out:
//   pnpm --filter api invite-super-admin someone@gmail.com
// The person becomes Super Admin at their next Google login.

const url = process.env.DATABASE_URL;
const email = invitationRequestSchema.shape.email.safeParse(process.argv[2]);
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}
if (!email.success) {
  console.error("Give one Gmail address: pnpm --filter api invite-super-admin someone@gmail.com");
  process.exit(1);
}

const { db, close } = createDatabase({ url, onIdleError: () => {} });
try {
  await inviteSuperAdmin(db, email.data);
  console.log(`Invited ${email.data} as Super Admin. The invitation works at their next login.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await close();
}
