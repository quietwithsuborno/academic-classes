import {
  type PolicyParams,
  policyParamsSchema,
  type PublicMentorDetails,
  publicMentorDetailsSchema,
  type PublicMentors,
  publicMentorsSchema,
  type PublicPolicy,
  publicPolicySchema,
  type PublicSite,
  publicSiteSchema,
  type SlugParams,
  slugParamsSchema,
} from "@academic-classes/contracts/public";
import { Controller, Get, Param } from "@nestjs/common";
import { Public } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import { PublicSiteReader } from "./public-site.js";

@Public()
@Controller()
export class PublicSiteController {
  constructor(private readonly reader: PublicSiteReader) {}

  @Answers(publicSiteSchema)
  @Get("site")
  site(): Promise<PublicSite> {
    return this.reader.site();
  }

  @Answers(publicMentorsSchema)
  @Get("mentors")
  mentors(): Promise<PublicMentors> {
    return this.reader.mentors();
  }

  @Answers(publicMentorDetailsSchema)
  @Get("mentors/:slug")
  mentor(@Param({ schema: slugParamsSchema }) { slug }: SlugParams): Promise<PublicMentorDetails> {
    return this.reader.mentor(slug);
  }

  @Answers(publicPolicySchema)
  @Get("policies/:key")
  policy(@Param({ schema: policyParamsSchema }) { key }: PolicyParams): Promise<PublicPolicy> {
    return this.reader.policy(key);
  }
}
