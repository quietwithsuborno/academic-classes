import { api } from "./api/client";

/** বাছা শ্রেণি জমা রাখা (D-321); হলো কি না */
export async function saveGrade(gradeId: string): Promise<boolean> {
  try {
    return (await api.PUT("/api/v1/me/profile", { body: { gradeId } })).response.ok;
  } catch {
    return false;
  }
}
