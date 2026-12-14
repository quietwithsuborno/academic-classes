import { ChevronDownIcon } from "lucide-react";

/** তালিকার নিচে মাঝখানে "আরো দেখো" */
export function LoadMoreButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <div className="flex justify-center">
      <button
        type="button"
        onClick={onClick}
        className="flex h-11 items-center gap-1.5 rounded-full border-[1.5px] border-primary bg-background px-6 text-[15px] font-semibold text-primary transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        {label}
        <ChevronDownIcon aria-hidden="true" className="size-[18px]" />
      </button>
    </div>
  );
}

