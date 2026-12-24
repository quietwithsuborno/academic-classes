import type { StaffMentors } from "@academic-classes/contracts/site";
import type { Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { eq } from "drizzle-orm";
import { DATABASE } from "../../infrastructure/database.module.js";
import { FileStore } from "../files/index.js";
import { mentors, mentorSubjects } from "./schema.js";

/** What staff can look up about mentors, hidden ones too. */
@Injectable()
export class MentorDirectory {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly fileStore: FileStore,
  ) {}

  async list(): Promise<StaffMentors> {
    const rows = await this.db
      .select({
        id: mentors.id,
        name: mentors.name,
        subject: mentorSubjects.name,
        photoFileId: mentors.photoFileId,
        isHidden: mentors.isHidden,
        teacherUserId: mentors.teacherUserId,
      })
      .from(mentors)
      .innerJoin(mentorSubjects, eq(mentorSubjects.id, mentors.mentorSubjectId))
      .orderBy(mentors.position, mentors.id);
    const photos = await this.fileStore.views(
      this.db,
      rows.map(({ photoFileId }) => photoFileId),
    );
    return {
      mentors: rows.map(({ photoFileId, ...mentor }) => ({
        ...mentor,
        photo: (photoFileId && photos.get(photoFileId)) || null,
      })),
    };
  }
}
