import { Controller, Get, Header, ServiceUnavailableException } from "@nestjs/common";
import { HealthService } from "./health.service.js";

@Controller("health")
export class HealthController {
  constructor(private readonly health: HealthService) {}

  /** Is the process running? A failure here means: restart it. */
  @Get("live")
  @Header("Cache-Control", "no-store")
  live() {
    return { status: "ok" };
  }

  /** Can it serve requests now? A failure here means: send traffic elsewhere, do not restart. */
  @Get("ready")
  @Header("Cache-Control", "no-store")
  async ready() {
    const readiness = await this.health.readiness();
    if (readiness.status !== "ok") throw new ServiceUnavailableException(readiness);
    return readiness;
  }
}
