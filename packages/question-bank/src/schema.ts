import { pgSchema } from "drizzle-orm/pg-core";

/**
 * Every Question Bank table lives in this schema and no other module reads it.
 * Every table needs a workspace_id column and a Row-Level Security policy on it.
 */
export const questionBank = pgSchema("question_bank");
