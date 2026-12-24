import { Inject, Injectable } from "@nestjs/common";
import * as client from "openid-client";
import { z } from "zod";
import { ENV } from "../../../config/config.module.js";
import type { Env } from "../../../config/env.js";

const CALLBACK_PATH = "/api/v1/auth/google/callback";
const TIMEOUT_SECONDS = 10;

const claimsSchema = z.object({
  sub: z.string().min(1).max(255),
  email: z.email(),
  email_verified: z.boolean(),
  // Same form as the search (plainText in contracts)
  name: z.string().trim().normalize("NFC").min(1).optional().catch(undefined),
  picture: z.url({ protocol: /^https$/ }).optional().catch(undefined),
  hd: z.string().optional(),
});

/** Who Google says the person is. */
export type GoogleIdentity = {
  /** Google's permanent id. The only thing that recognises an account. */
  subject: string;
  email: string;
  emailVerified: boolean;
  name: string;
  pictureUrl: string | null;
  /** Set when a school or company manages the account. */
  hostedDomain: string | null;
};

/** Talks to Google. Everything about OpenID Connect stays in this file. */
@Injectable()
export class GoogleClient {
  private configuration: Promise<client.Configuration> | undefined;

  constructor(@Inject(ENV) private readonly env: Env) {}

  async loginUrl(): Promise<{ url: URL; state: string; nonce: string; codeVerifier: string }> {
    const state = client.randomState();
    const nonce = client.randomNonce();
    const codeVerifier = client.randomPKCECodeVerifier();
    const url = client.buildAuthorizationUrl(await this.configure(), {
      redirect_uri: new URL(CALLBACK_PATH, this.env.WEB_ORIGIN).href,
      scope: "openid email profile",
      state,
      nonce,
      code_challenge: await client.calculatePKCECodeChallenge(codeVerifier),
      code_challenge_method: "S256",
      // On a shared phone, never continue with the previous person's account without asking.
      prompt: "select_account",
    });
    return { url, state, nonce, codeVerifier };
  }

  /**
   * Turns Google's answer into a checked identity. Throws when anything is wrong with it: the
   * signature, who it is from, who it is for, its age or the nonce. Google's tokens are not kept.
   */
  async identify(
    answer: URLSearchParams,
    expected: { state: string; nonce: string; codeVerifier: string },
  ): Promise<GoogleIdentity> {
    const url = new URL(CALLBACK_PATH, this.env.WEB_ORIGIN);
    url.search = answer.toString();
    const tokens = await client.authorizationCodeGrant(await this.configure(), url, {
      expectedState: expected.state,
      expectedNonce: expected.nonce,
      pkceCodeVerifier: expected.codeVerifier,
      idTokenExpected: true,
    });
    const claims = claimsSchema.parse(tokens.claims());
    return {
      subject: claims.sub,
      email: claims.email,
      emailVerified: claims.email_verified,
      name: claims.name ?? claims.email,
      pictureUrl: claims.picture ?? null,
      hostedDomain: claims.hd ?? null,
    };
  }

  /** Reads Google's addresses at the first login. After a failure the next login tries again. */
  private configure(): Promise<client.Configuration> {
    this.configuration ??= this.discover().catch((error: unknown) => {
      this.configuration = undefined;
      throw error;
    });
    return this.configuration;
  }

  private discover() {
    const issuer = new URL(this.env.GOOGLE_ISSUER);
    return client.discovery(
      issuer,
      this.env.GOOGLE_CLIENT_ID,
      undefined,
      client.ClientSecretPost(this.env.GOOGLE_CLIENT_SECRET),
      {
        timeout: TIMEOUT_SECONDS,
        execute: [
          // Off by default: without this the library does not check the ID token's signature.
          client.enableNonRepudiationChecks,
          // Only the fake Google in tests has no HTTPS. env.ts refuses that in production.
          ...(issuer.protocol === "http:" ? [client.allowInsecureRequests] : []),
        ],
      },
    );
  }
}
