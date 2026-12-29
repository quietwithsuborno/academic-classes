ALTER TABLE "catalog"."courses" ADD COLUMN "ends_on" date;--> statement-breakpoint
ALTER TABLE "catalog"."courses" ADD COLUMN "after_end" text;--> statement-breakpoint
ALTER TABLE "catalog"."courses" ADD COLUMN "visible_until" date;--> statement-breakpoint
ALTER TABLE "catalog"."courses" ADD CONSTRAINT "courses_terms_check" CHECK (("catalog"."courses"."ends_on" is null) = ("catalog"."courses"."after_end" is null)
        and ("catalog"."courses"."after_end" is null or "catalog"."courses"."after_end" in ('always', 'untilDate', 'none'))
        and ("catalog"."courses"."after_end" is not distinct from 'untilDate') = ("catalog"."courses"."visible_until" is not null)
        and ("catalog"."courses"."visible_until" is null or "catalog"."courses"."visible_until" >= "catalog"."courses"."ends_on"));