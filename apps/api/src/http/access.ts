import type { Permission } from "@academic-classes/contracts/identity";
import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  type OnModuleInit,
  SetMetadata,
  type Type,
} from "@nestjs/common";
import { DiscoveryService, MetadataScanner, Reflector } from "@nestjs/core";
import { ApiError } from "./api-error.js";

type Access =
  | { who: "public" }
  | { who: "loggedIn" }
  | { who: "permission"; permission: Permission }
  | { who: "superAdmin" };

const ACCESS = "access";
const allow = (access: Access) => SetMetadata(ACCESS, access);

// Every route needs one of these, on the method or on its controller. The method's wins.
export const Public = () => allow({ who: "public" });
export const LoggedIn = () => allow({ who: "loggedIn" });
export const RequirePermission = (permission: Permission) =>
  allow({ who: "permission", permission });
export const SuperAdminOnly = () => allow({ who: "superAdmin" });

@Injectable()
export class AccessGuard implements CanActivate, OnModuleInit {
  constructor(
    private readonly reflector: Reflector,
    private readonly discovery: DiscoveryService,
    private readonly scanner: MetadataScanner,
  ) {}

  /** Stops the API from starting when someone forgot to say who may use a route. */
  onModuleInit() {
    const forgotten = this.discovery.getControllers().flatMap(({ metatype }) => {
      if (!metatype) return [];
      const prototype = metatype.prototype as Record<string, object>;
      return this.scanner
        .getAllMethodNames(prototype)
        .map((name) => ({ name, handler: prototype[name] as () => unknown }))
        .filter(({ handler }) => Reflect.hasMetadata("path", handler))
        .filter(({ handler }) => !this.accessOf(handler, metatype as Type))
        .map(({ name }) => `${metatype.name}.${name}`);
    });
    if (forgotten.length > 0) {
      throw new Error(
        `No access rule on: ${forgotten.join(", ")}. Add @Public(), @LoggedIn(), @RequirePermission() or @SuperAdminOnly().`,
      );
    }
  }

  canActivate(context: ExecutionContext): boolean {
    const access = this.accessOf(context.getHandler() as () => unknown, context.getClass());
    if (access?.who === "public") return true;
    // Nobody can log in yet, so every other route is closed.
    throw new ApiError("UNAUTHENTICATED");
  }

  private accessOf(handler: () => unknown, controller: Type) {
    return this.reflector.getAllAndOverride<Access | undefined>(ACCESS, [handler, controller]);
  }
}
