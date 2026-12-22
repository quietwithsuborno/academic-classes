import type { Permission, SessionEndReason, StaffRole } from "@academic-classes/contracts/identity";
import type { Request } from "express";

export type SignedInUser = {
  id: string;
  /** The registered browser this request came from. */
  deviceId: string;
  staffRole: StaffRole | null;
  /** Everything this person may do. For a Super Admin that is the whole list. */
  permissions: ReadonlySet<Permission>;
};

export type Authentication = {
  user?: SignedInUser;
  /** Set when a login was ended on purpose, so the web app can say why. */
  endReason?: SessionEndReason;
};

/** Finds out who sent a request. The identity module does this; here is only what the guard needs. */
export abstract class Authenticator {
  abstract authenticate(request: Request): Promise<Authentication>;
}
