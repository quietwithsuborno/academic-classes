import { z } from "zod";
import { fileSchema } from "./files.ts";
import { localizedTextSchema } from "./text.ts";

// What the admin panel needs to manage the site's own text and the mentors.

/** Answer of GET /staff/mentors, in the Admin's order. */
export const staffMentorsSchema = z.object({
  mentors: z.array(
    z.object({
      id: z.uuid(),
      name: localizedTextSchema,
      subject: localizedTextSchema,
      photo: fileSchema.nullable(),
      /** Not on the site, also not on the page of a course. */
      isHidden: z.boolean(),
      /** The account of this mentor, if there is one. */
      teacherUserId: z.uuid().nullable(),
    }),
  ),
});
export type StaffMentors = z.infer<typeof staffMentorsSchema>;
