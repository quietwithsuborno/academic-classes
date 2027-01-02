import { Module } from "@nestjs/common";
import { Buying } from "./buying.js";
import { CartKeeper } from "./cart.js";
import { FreeCourses } from "./free-courses.js";
import { MyOrdersController } from "./my-orders.controller.js";
import { OrderReader } from "./order-reader.js";
import { PaymentCorrections } from "./payment-corrections.js";
import { PaymentCorrectionsController } from "./payment-corrections.controller.js";
import { PaymentChecks } from "./payment-checks.js";
import { PaymentChecksController } from "./payment-checks.controller.js";
import { PaymentLists } from "./payment-lists.js";
import { PaymentNumberAdmin } from "./payment-numbers.js";
import { PaymentNumbersController } from "./payment-numbers.controller.js";

@Module({
  controllers: [MyOrdersController, PaymentChecksController, PaymentCorrectionsController, PaymentNumbersController],
  providers: [Buying, CartKeeper, FreeCourses, OrderReader, PaymentChecks, PaymentCorrections, PaymentLists, PaymentNumberAdmin],
})
export class CommerceModule {}
