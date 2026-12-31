import type { Answered } from "./api/staff-call";

/** একটার পর একটা দেওয়া। একটা না হলে সেখানেই থামে, যাতে কোনটা হয়েছে আর কোনটা হয়নি তা বলা যায়। */
export async function giveCourses(ids: string[], give: (id: string) => Promise<Answered<unknown>>) {
  const done: string[] = [];
  for (const id of ids) {
    const answer = await give(id);
    if (!answer.ok) return { done, failed: { id, answer } };
    done.push(id);
  }
  return { done, failed: null };
}
