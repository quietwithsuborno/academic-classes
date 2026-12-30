import type { Cart } from "@academic-classes/contracts/commerce";
import type { Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, eq } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { requireActiveUser } from "../identity/index.js";
import { readChoices } from "./for-sale.js";
import { activeNumbers } from "./payment-numbers.js";
import { cartItems } from "./schema.js";

/** Only a list of courses. Prices are read each time, and nothing is promised before the order. */
@Injectable()
export class CartKeeper {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async read(userId: string): Promise<Cart> {
    const rows = await this.db
      .select({ courseId: cartItems.courseId })
      .from(cartItems)
      .where(eq(cartItems.studentId, userId))
      .orderBy(cartItems.addedAt, cartItems.courseId);
    const choices = await readChoices(
      this.db,
      userId,
      rows.map(({ courseId }) => courseId),
    );
    return {
      courses: choices.flatMap(({ courseId, course, priceTaka, owned }) =>
        // Only a course that was never on the site has no address, and nobody could add that.
        owned || !course?.slug
          ? []
          : [
              {
                courseId,
                slug: course.slug,
                title: course.title,
                priceTaka,
                canBuy: priceTaka !== null,
              },
            ],
      ),
      buyingOpen: (await activeNumbers(this.db)).length > 0,
    };
  }

  async add(userId: string, courseId: string) {
    await this.db.transaction(async (tx) => {
      await requireActiveUser(tx, userId);
      const [choice] = await readChoices(tx, userId, [courseId]);
      if (!choice?.priceTaka) throw new ApiError("COURSE_NOT_FOR_SALE");
      if (choice.owned) throw new ApiError("ALREADY_HAVE_COURSE");
      await tx.insert(cartItems).values({ studentId: userId, courseId }).onConflictDoNothing();
    });
  }

  async remove(userId: string, courseId: string) {
    await this.db
      .delete(cartItems)
      .where(and(eq(cartItems.studentId, userId), eq(cartItems.courseId, courseId)));
  }
}
