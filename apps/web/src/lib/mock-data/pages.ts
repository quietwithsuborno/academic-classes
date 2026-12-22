import { cookies } from "next/headers";
import { MOCK_PAGES_COOKIE, parseMockPages, type MockPageSettings } from "./pages-state";

/** P-13–P-17-এর Mock panel অবস্থা (backend এলে এই function থাকবে না; অবস্থা আসবে আসল data থেকে) */
export async function getMockPageSettings(): Promise<MockPageSettings> {
  return parseMockPages((await cookies()).get(MOCK_PAGES_COOKIE)?.value);
}
