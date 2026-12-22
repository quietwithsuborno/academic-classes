import type { Database } from "@academic-classes/db";

export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
