import { type MascotRequest, mascotRequestSchema } from "@academic-classes/contracts/identity";
import { Body, Controller, HttpCode, Put } from "@nestjs/common";
import { CurrentUser, LoggedIn } from "../../http/access.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { Accounts } from "./accounts.js";

@Controller("me/mascot")
export class MascotController {
  constructor(private readonly accounts: Accounts) {}

  @LoggedIn()
  @Put()
  @HttpCode(204)
  async choose(
    @CurrentUser() user: SignedInUser,
    @Body({ schema: mascotRequestSchema }) { mascot }: MascotRequest,
  ) {
    await this.accounts.chooseMascot(user.id, mascot);
  }
}
