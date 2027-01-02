import { Controller, Get, Res } from "@nestjs/common";
import { ApiExcludeController } from "@nestjs/swagger";
import type { Response } from "express";
import { Public } from "../http/access.js";
import { HealthService } from "./health.service.js";

/** For the hosting platform, not for the web app. */
@Public()
@ApiExcludeController()
@Controller("health")
export class HealthController {
  constructor(private readonly health: HealthService) {}

  /** Is the process running? A failure here means: restart it. */
  @Get("live")
  live() {
    return { status: "ok" };
  }

  /** Can it serve requests now? A failure here means: send traffic elsewhere, do not restart. */
  @Get("ready")
  async ready(@Res({ passthrough: true }) response: Response) {
    const readiness = await this.health.readiness();
    if (readiness.status !== "ok") response.status(503);
    return readiness;
  }

  /**
   * Do paid courses open? A failure here means: tell a person. Not a part of "ready", because the
   * API can serve requests while the Worker is down.
   */
  @Get("work")
  async work(@Res({ passthrough: true }) response: Response) {
    const work = await this.health.work();
    if (work.status !== "ok") response.status(503);
    return work;
  }
}
