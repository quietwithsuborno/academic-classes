import { cookies } from "next/headers";
import { getSession, usesApi } from "./session";

/** Login-এর পরে চরিত্র বাছার popup বাকি (D-304)। শুধু popup একবার দেখানোর চিহ্ন; বাছাইটা থাকে database-এ। */
export const MASCOT_PROMPT_COOKIE = "mascot_prompt";

export async function isMascotPromptPending(): Promise<boolean> {
  if (!usesApi() || !(await cookies()).has(MASCOT_PROMPT_COOKIE)) return false;
  const user = (await getSession())?.user;
  return Boolean(user && !user.mascot);
}
