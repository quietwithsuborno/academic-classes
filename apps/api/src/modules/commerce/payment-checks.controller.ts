import {
  type AttemptList,
  type AttemptListQuery,
  attemptListQuerySchema,
  attemptListSchema,
  type AttemptParams,
  attemptParamsSchema,
  type ConfirmRequest,
  confirmRequestSchema,
  type PaymentList,
  type PaymentListQuery,
  paymentListQuerySchema,
  paymentListSchema,
  type RejectRequest,
  rejectRequestSchema,
  type TransactionIdQuery,
  transactionIdQuerySchema,
  type TransactionIdUse,
  transactionIdUseSchema,
} from "@academic-classes/contracts/commerce-staff";
import { Body, Controller, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { CurrentUser, RequirePermission } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { IdempotencyKey } from "../../http/idempotency-key.js";
import { RateLimitPerPerson } from "../../http/rate-limit.guard.js";
import { PaymentChecks } from "./payment-checks.js";
import { PaymentLists } from "./payment-lists.js";

const attempt = { schema: attemptParamsSchema };

@RequirePermission("commerce.verifyPayments")
@Controller("staff")
export class PaymentChecksController {
  constructor(
    private readonly lists: PaymentLists,
    private readonly checks: PaymentChecks,
  ) {}

  @Answers(attemptListSchema)
  @Get("payment-attempts")
  waiting(
    @CurrentUser() user: SignedInUser,
    @Query({ schema: attemptListQuerySchema }) { after }: AttemptListQuery,
  ): Promise<AttemptList> {
    return this.lists.waiting(user.id, after);
  }

  @RateLimitPerPerson(60)
  @Answers(transactionIdUseSchema)
  @Get("transaction-ids")
  transactionId(
    @Query({ schema: transactionIdQuerySchema }) query: TransactionIdQuery,
  ): Promise<TransactionIdUse> {
    return this.lists.transactionId(query);
  }

  @Post("payment-attempts/:id/confirm")
  @HttpCode(204)
  confirm(
    @CurrentUser() user: SignedInUser,
    @IdempotencyKey() key: string,
    @Param(attempt) { id }: AttemptParams,
    @Body({ schema: confirmRequestSchema }) request: ConfirmRequest,
  ): Promise<void> {
    return this.checks.confirm(user.id, key, id, request);
  }

  @Post("payment-attempts/:id/reject")
  @HttpCode(204)
  reject(
    @CurrentUser() user: SignedInUser,
    @IdempotencyKey() key: string,
    @Param(attempt) { id }: AttemptParams,
    @Body({ schema: rejectRequestSchema }) request: RejectRequest,
  ): Promise<void> {
    return this.checks.reject(user.id, key, id, request);
  }

  @Answers(paymentListSchema)
  @Get("payments")
  payments(
    @CurrentUser() user: SignedInUser,
    @Query({ schema: paymentListQuerySchema }) query: PaymentListQuery,
  ): Promise<PaymentList> {
    return this.lists.payments(user, query);
  }
}
