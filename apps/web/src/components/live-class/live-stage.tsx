import type { ReactNode } from "react";

// ভিডিওর জায়গার বার্তা (শুরুর আগে, দেরি, পিছিয়েছে, ভিডিও আসছে না, ক্লাস শেষ): ভিডিওর মাপেই হালকা ধূসর বাক্স।
// Mobile-এ ১৬:৯ খুব নিচু হয়, তাই কম পক্ষে ২২০px।
export function LiveStage({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="flex aspect-video min-h-[220px] flex-col items-center justify-center gap-1.5 bg-muted p-6 text-center lg:rounded-[10px]">
      <span aria-hidden="true" className="mb-1 [&>svg]:size-7">
        {icon}
      </span>
      {children}
    </div>
  );
}
