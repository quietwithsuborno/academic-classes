import {
  courseAccessGrantedSchema,
  courseAccessRevokedSchema,
  itemAccessRevocationRequestedSchema,
  paymentConfirmedSchema,
  paymentProofRejectedSchema,
} from "@academic-classes/contracts/events";
import { consumer, type Outbox, type OutboxTable } from "../infrastructure/outbox.js";
import { commerceOutbox } from "../modules/commerce/setup.js";
import { enrollmentOutbox, grantPurchase, revokePurchase } from "../modules/enrollment/setup.js";
import { notify } from "../modules/notification/setup.js";

/** Which module listens to which event. */
export const outboxes: Outbox[] = [
  {
    module: "commerce",
    table: commerceOutbox as unknown as OutboxTable,
    consumers: {
      PaymentConfirmed: consumer(paymentConfirmedSchema, grantPurchase),
      ItemAccessRevocationRequested: consumer(itemAccessRevocationRequestedSchema, revokePurchase),
      PaymentProofRejected: consumer(
        paymentProofRejectedSchema,
        (db, { attemptId, orderId, studentId }) =>
          notify(db, studentId, "proofRejected", attemptId, { orderId }),
      ),
    },
  },
  {
    module: "enrollment",
    table: enrollmentOutbox as unknown as OutboxTable,
    consumers: {
      CourseAccessGranted: consumer(courseAccessGrantedSchema, (db, { grantId, studentId, courseId }) =>
        notify(db, studentId, "courseOpened", grantId, { courseId }),
      ),
      CourseAccessRevoked: consumer(courseAccessRevokedSchema, (db, { grantId, studentId, courseId }) =>
        notify(db, studentId, "courseClosed", grantId, { courseId }),
      ),
    },
  },
];
