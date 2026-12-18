"use server";

import { cookies } from "next/headers";
import { MOCK_STAFF_COOKIE } from "./staff";

// প্রশ্নব্যাংকের staff-এর logout (QB-2): শুধু staff-এর cookie মোছে, student-এর login থাকে।
// Backend এলে: staff session শেষ করার API।
export async function staffLogout(): Promise<void> {
  (await cookies()).delete(MOCK_STAFF_COOKIE);
}
