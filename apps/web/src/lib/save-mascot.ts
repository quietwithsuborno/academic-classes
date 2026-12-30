import { api } from "./api/client";
import { mockSaveMascot } from "./mock-data/profile-actions";
import type { Mascot } from "./types";

/** বাছা চরিত্র জমা রাখা (D-304); হলো কি না। `viaApi` = API আছে, না হলে mock। */
export async function saveMascot(mascot: Mascot, viaApi: boolean): Promise<boolean> {
  try {
    if (!viaApi) return await mockSaveMascot(mascot);
    return (await api.PUT("/api/v1/me/mascot", { body: { mascot } })).response.ok;
  } catch {
    return false;
  }
}
