import { createHash } from "node:crypto";

/** Browser tokens are stored only like this, so a leaked database lets nobody in. */
export const hashToken = (token: string): Buffer => createHash("sha256").update(token).digest();
