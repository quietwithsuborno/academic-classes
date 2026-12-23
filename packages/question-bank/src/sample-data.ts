import { academicClassesWorkspaceId } from "@academic-classes/contracts/question-bank";
import type { LocalizedText, Transaction } from "@academic-classes/db";
import { classes, subjects } from "./schema.ts";
import { withWorkspace } from "./workspace.ts";

export type SampleClass = {
  /** Names the class in the sample data only. It is not saved. */
  slug: string;
  name: LocalizedText;
  subjects: { key: string; name: LocalizedText }[];
};

/** Returns the new ids: of each class by its slug, and of its subjects by their keys. */
export function addSampleClasses(tx: Transaction, items: SampleClass[]) {
  return withWorkspace(tx, academicClassesWorkspaceId, async (own) => {
    const added = new Map<string, { id: string; subjects: Map<string, string> }>();
    for (const [position, item] of items.entries()) {
      const [row] = await own
        .insert(classes)
        .values({ workspaceId: academicClassesWorkspaceId, name: item.name, position })
        .returning({ id: classes.id });
      if (!row) throw new Error("The class was not saved");

      const keys = new Map<string, string>();
      for (const [order, { key, name }] of item.subjects.entries()) {
        const [subject] = await own
          .insert(subjects)
          .values({
            workspaceId: academicClassesWorkspaceId,
            classId: row.id,
            name,
            position: order,
          })
          .returning({ id: subjects.id });
        if (!subject) throw new Error("The subject was not saved");
        keys.set(key, subject.id);
      }
      added.set(item.slug, { id: row.id, subjects: keys });
    }
    return added;
  });
}
