import {
  type PaymentNumberParams,
  paymentNumberParamsSchema,
  type PaymentNumberRequest,
  paymentNumberRequestSchema,
  type PaymentNumbers,
  paymentNumbersSchema,
} from "@academic-classes/contracts/commerce";
import { Body, Controller, Get, Param, Put } from "@nestjs/common";
import { CurrentUser, SuperAdminOnly } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { IdempotencyKey } from "../../http/idempotency-key.js";
import { PaymentNumberAdmin } from "./payment-numbers.js";

/** Whoever changes a number decides where the money goes, so nobody else can be given this. */
@SuperAdminOnly()
@Controller("staff/payment-numbers")
export class PaymentNumbersController {
  constructor(private readonly admin: PaymentNumberAdmin) {}

  @Answers(paymentNumbersSchema)
  @Get()
  list(): Promise<PaymentNumbers> {
    return this.admin.list();
  }

  @Answers(paymentNumbersSchema)
  @Put(":provider")
  async change(
    @CurrentUser() user: SignedInUser,
    @IdempotencyKey() key: string,
    @Param({ schema: paymentNumberParamsSchema }) { provider }: PaymentNumberParams,
    @Body({ schema: paymentNumberRequestSchema }) request: PaymentNumberRequest,
  ): Promise<PaymentNumbers> {
    await this.admin.change(user.id, key, provider, request);
    return this.admin.list();
  }
}
