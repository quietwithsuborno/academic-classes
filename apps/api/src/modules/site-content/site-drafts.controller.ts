import {
  type SiteDraft,
  type SiteDraftRequest,
  siteDraftRequestSchema,
  type SiteDrafts,
  siteDraftSchema,
  siteDraftSchemas,
  type SiteDraftVersion,
  siteDraftVersionSchema,
  type SiteTab,
  siteTabs,
} from "@academic-classes/contracts/site";
import { Body, Controller, Get, HttpCode, Post, Put, type Type } from "@nestjs/common";
import { CurrentUser, RequirePermission } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { SiteDraftAdmin } from "./site-drafts.js";

/** The same routes for every tab, each with its own shape, so the typed client knows all of them. */
function controllerOf<Key extends SiteTab>(key: Key): Type {
  type Value = SiteDrafts[Key];
  const answer = siteDraftSchema(siteDraftSchemas[key]);
  const request = siteDraftRequestSchema(siteDraftSchemas[key]);

  @RequirePermission("site.edit")
  @Controller(`staff/site-drafts/${key}`)
  class SiteDraftController {
    constructor(readonly admin: SiteDraftAdmin) {}

    @Answers(answer)
    @Get()
    read(): Promise<SiteDraft<Value>> {
      return this.admin.read(key);
    }

    @Answers(answer)
    @Put()
    async save(
      @CurrentUser() user: SignedInUser,
      @Body({ schema: request }) { version, value }: SiteDraftRequest<Value>,
    ): Promise<SiteDraft<Value>> {
      await this.admin.save(user.id, key, version, value);
      return this.admin.read(key);
    }

    @Answers(answer)
    @Post("apply")
    @HttpCode(200)
    async apply(
      @CurrentUser() user: SignedInUser,
      @Body({ schema: siteDraftVersionSchema }) { version }: SiteDraftVersion,
    ): Promise<SiteDraft<Value>> {
      await this.admin.apply(user.id, key, version);
      return this.admin.read(key);
    }

    @Answers(answer)
    @Post("reset")
    @HttpCode(200)
    async reset(
      @CurrentUser() user: SignedInUser,
      @Body({ schema: siteDraftVersionSchema }) { version }: SiteDraftVersion,
    ): Promise<SiteDraft<Value>> {
      await this.admin.reset(user.id, key, version);
      return this.admin.read(key);
    }
  }
  // The OpenAPI document and the log name a route after its class.
  Object.defineProperty(SiteDraftController, "name", { value: `SiteDraft_${key}_Controller` });
  return SiteDraftController;
}

export const siteDraftControllers = siteTabs.map((key) => controllerOf(key));
