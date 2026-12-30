import type { Mascot } from "./types";

export const mascots: Mascot[] = ["boy", "girl"];

export function isMascot(value: unknown): value is Mascot {
  return value === "boy" || value === "girl";
}
