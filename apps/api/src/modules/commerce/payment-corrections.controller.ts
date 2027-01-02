import {
  type CorrectionPreview,
  type CorrectionPreviewRequest,
  correctionPreviewRequestSchema,
  correctionPreviewSchema,
  type CorrectionRequest,
  correctionRequestSchema,
  type ReceiptParams,
  receiptParamsSchema,
} from "@academic-classes/contracts/commerce-staff";
import { Body, Controller, HttpCode, Param, Post } from "@nestjs/common";
import { CurrentUser, SuperAdminOnly } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { IdempotencyKey } from "../../http/idempotency-key.js";
import { PaymentCorrections } from "./payment-corrections.js";

const receipt = { schema: receiptParamsSchema };

@SuperAdminOnly()
@Controller("staff/receipts/:id/corrections")
export class PaymentCorrectionsController {
  constructor(private readonly corrections: PaymentCorrections) {}

  @Answers(correctionPreviewSchema)
  @Post("preview")
  @HttpCode(200)
  preview(
    @CurrentUser() user: SignedInUser,
    @Param(receipt) { id }: ReceiptParams,
    @Body({ schema: correctionPreviewRequestSchema }) request: CorrectionPreviewRequest,
  ): Promise<CorrectionPreview> {
    return this.corrections.preview(user.id, id, request);
  }

  @Post()
  @HttpCode(204)
  correct(
    @CurrentUser() user: SignedInUser,
    @IdempotencyKey() key: string,
    @Param(receipt) { id }: ReceiptParams,
    @Body({ schema: correctionRequestSchema }) request: CorrectionRequest,
  ): Promise<void> {
    return this.corrections.correct(user.id, key, id, request);
  }
}
