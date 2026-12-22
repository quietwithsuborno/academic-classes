import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { VALKEY } from "../../infrastructure/valkey.module.js";
import { hashToken } from "./hash.js";
import { LOGIN_ATTEMPT_SECONDS } from "./login-attempts.js";

const key = (loginCookie: string) => `pending-login:${hashToken(loginCookie).toString("base64url")}`;

/**
 * People whom Google recognised, but whose device places are all taken. This is not a login: it
 * only lets this one browser see the devices and replace one of them.
 */
@Injectable()
export class PendingLogins {
  constructor(@Inject(VALKEY) private readonly valkey: Redis) {}

  async save(loginCookie: string, userId: string) {
    await this.valkey.set(key(loginCookie), userId, "EX", LOGIN_ATTEMPT_SECONDS);
  }

  async find(loginCookie: string): Promise<string | undefined> {
    return (await this.valkey.get(key(loginCookie))) ?? undefined;
  }

  async remove(loginCookie: string) {
    await this.valkey.del(key(loginCookie));
  }
}
