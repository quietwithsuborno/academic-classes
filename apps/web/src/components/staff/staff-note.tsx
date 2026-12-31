import type { ReactNode } from "react";
import { TriangleAlertIcon } from "lucide-react";

/** কিছু করার আগে যা জানা দরকার (হলুদ box) */
export function StaffNote({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 rounded-lg bg-tint-yellow px-3.5 py-3 text-[15px]">
      <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <div className="min-w-0 wrap-anywhere">{children}</div>
    </div>
  );
}
