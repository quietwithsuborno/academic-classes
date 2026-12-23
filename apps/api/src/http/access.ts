import type { Permission } from "@academic-classes/contracts/identity";
import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Injectable,
  type OnModuleInit,
  SetMetadata,
  type Type,
} from "@nestjs/common";
import { DiscoveryService, MetadataScanner, Reflector } from "@nestjs/core";
import type { Request } from "express";
import { ApiError } from "./api-error.js";
import { Authenticator, type SignedInUser } from "./authenticator.js";

type Access =
  | { who: "public" }
  | { who: "loggedIn" }
  | { who: "permission"; anyOf: Permission[] }
  | { who: "superAdmin" };

const ACCESS = "access";
const allow = (access: Access) => SetMetadata(ACCESS, access);

// Every route needs one of these, on the method or on its controller. The method's wins.
export const Public = () => allow({ who: "public" });
export const LoggedIn = () => allow({ who: "loggedIn" });
/** With several names, one of them is enough. */
export const RequirePermission = (...anyOf: [Permission, ...Permission[]]) =>
  allow({ who: "permission", anyOf });
export const SuperAdminOnly = () => allow({ who: "superAdmin" });

type AuthenticatedRequest = Request & { user?: SignedInUser };

/** The logged in person. Works on every route except @Public() ones. */
export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
  if (!user) throw new Error("@CurrentUser() needs a route that is not @Public()");
  return user;
});

function isAllowed(access: Access, user: SignedInUser): boolean {
  switch (access.who) {
    case "public":
    case "loggedIn":
      return true;
    case "permission":
      return access.anyOf.some((permission) => user.permissions.has(permission));
    case "superAdmin":
      return user.staffRole === "superAdmin";
  }
}

@Injectable()
export class AccessGuard implements CanActivate, OnModuleInit {
  constructor(
    private readonly reflector: Reflector,
    private readonly discovery: DiscoveryService,
    private readonly scanner: MetadataScanner,
    private readonly authenticator: Authenticator,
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

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const access = this.accessOf(context.getHandler() as () => unknown, context.getClass());
    if (access?.who === "public") return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const { user, endReason } = await this.authenticator.authenticate(request);
    if (endReason) throw new ApiError("SESSION_REVOKED", { reason: endReason });
    if (!user) throw new ApiError("UNAUTHENTICATED");
    if (!access || !isAllowed(access, user)) throw new ApiError("FORBIDDEN");
    request.user = user;
    return true;
  }

  private accessOf(handler: () => unknown, controller: Type) {
    return this.reflector.getAllAndOverride<Access | undefined>(ACCESS, [handler, controller]);
  }
}
