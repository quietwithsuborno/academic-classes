import { Module } from "@nestjs/common";
import { FilesModule } from "../files/index.js";
import { PublicSiteController } from "./public-site.controller.js";
import { PublicSiteReader } from "./public-site.js";

@Module({
  imports: [FilesModule],
  controllers: [PublicSiteController],
  providers: [PublicSiteReader],
})
export class SiteContentModule {}
