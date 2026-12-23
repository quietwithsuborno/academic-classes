// For the commands in src/cli. Nothing here loads NestJS, so they start fast.
export { siteContentMigrations } from "./migrations.js";
export {
  addSampleMentors,
  addSampleSite,
  type SampleMentor,
  type SampleSite,
} from "./sample-data.js";
