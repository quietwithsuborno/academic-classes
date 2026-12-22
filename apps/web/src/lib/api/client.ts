import createClient from "openapi-fetch";
import type { paths } from "./schema";

/**
 * Calls the API from the browser. Addresses, requests and answers are typed from the API itself:
 * schema.d.ts is generated, so run `pnpm api-client` after changing the API, never edit it.
 */
export const api = createClient<paths>();
