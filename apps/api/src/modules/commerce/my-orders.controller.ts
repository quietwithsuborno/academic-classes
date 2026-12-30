import {
  type Cart,
  type CartParams,
  cartParamsSchema,
  cartSchema,
  type NewOrder,
  newOrderSchema,
  type Order,
  type OrderList,
  type OrderListQuery,
  orderListQuerySchema,
  orderListSchema,
  type OrderParams,
  orderParamsSchema,
  orderSchema,
  type PaymentInstructions,
  paymentInstructionsSchema,
  type ProofRequest,
  proofRequestSchema,
} from "@academic-classes/contracts/commerce";
import {
  type FreeCourseRequest,
  freeCourseRequestSchema,
} from "@academic-classes/contracts/enrollment";
import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from "@nestjs/common";
import { CurrentUser, LoggedIn } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { IdempotencyKey } from "../../http/idempotency-key.js";
import { RateLimitPerPerson } from "../../http/rate-limit.guard.js";
import { Buying } from "./buying.js";
import { CartKeeper } from "./cart.js";
import { FreeCourses } from "./free-courses.js";
import { OrderReader } from "./order-reader.js";

const cartCourse = { schema: cartParamsSchema };
const ownOrder = { schema: orderParamsSchema };

/** Everyone can buy, also the staff. All of it is about the person who is logged in. */
@LoggedIn()
@Controller("me")
export class MyOrdersController {
  constructor(
    private readonly cart: CartKeeper,
    private readonly buying: Buying,
    private readonly reader: OrderReader,
    private readonly freeCourses: FreeCourses,
  ) {}

  /** Taking a course that costs nothing. */
  @RateLimitPerPerson(10)
  @Post("courses")
  @HttpCode(204)
  takeFreeCourse(
    @CurrentUser() user: SignedInUser,
    @Body({ schema: freeCourseRequestSchema }) { courseId }: FreeCourseRequest,
  ): Promise<void> {
    return this.freeCourses.take(user.id, courseId);
  }

  @Answers(cartSchema)
  @Get("cart")
  readCart(@CurrentUser() user: SignedInUser): Promise<Cart> {
    return this.cart.read(user.id);
  }

  @Answers(cartSchema)
  @Put("cart/:courseId")
  async addToCart(
    @CurrentUser() user: SignedInUser,
    @Param(cartCourse) { courseId }: CartParams,
  ): Promise<Cart> {
    await this.cart.add(user.id, courseId);
    return this.cart.read(user.id);
  }

  @Answers(cartSchema)
  @Delete("cart/:courseId")
  async removeFromCart(
    @CurrentUser() user: SignedInUser,
    @Param(cartCourse) { courseId }: CartParams,
  ): Promise<Cart> {
    await this.cart.remove(user.id, courseId);
    return this.cart.read(user.id);
  }

  @RateLimitPerPerson(10)
  @Answers(orderSchema)
  @Post("orders")
  @HttpCode(200)
  async order(
    @CurrentUser() user: SignedInUser,
    @IdempotencyKey() key: string,
    @Body({ schema: newOrderSchema }) request: NewOrder,
  ): Promise<Order> {
    return this.reader.find(user.id, await this.buying.order(user.id, key, request));
  }

  @Answers(orderListSchema)
  @Get("orders")
  list(
    @CurrentUser() user: SignedInUser,
    @Query({ schema: orderListQuerySchema }) { after }: OrderListQuery,
  ): Promise<OrderList> {
    return this.reader.list(user.id, after);
  }

  @Answers(orderSchema)
  @Get("orders/:id")
  find(@CurrentUser() user: SignedInUser, @Param(ownOrder) { id }: OrderParams): Promise<Order> {
    return this.reader.find(user.id, id);
  }

  @Answers(paymentInstructionsSchema)
  @Post("orders/:id/instructions")
  @HttpCode(200)
  instructions(
    @CurrentUser() user: SignedInUser,
    @Param(ownOrder) { id }: OrderParams,
  ): Promise<PaymentInstructions> {
    return this.buying.instructions(user.id, id);
  }

  @RateLimitPerPerson(5)
  @Answers(orderSchema)
  @Post("orders/:id/proof")
  @HttpCode(200)
  async submitProof(
    @CurrentUser() user: SignedInUser,
    @IdempotencyKey() key: string,
    @Param(ownOrder) { id }: OrderParams,
    @Body({ schema: proofRequestSchema }) proof: ProofRequest,
  ): Promise<Order> {
    await this.buying.submitProof(user.id, key, id, proof);
    return this.reader.find(user.id, id);
  }
}
