import Link from "next/link";
import { cn } from "@/lib/utils";
import { filledButton } from "@/components/common/buttons";
import { ClayPicture, type ClayPictureName } from "@/components/common/clay-picture";
import { SectionHeading } from "./section-heading";

/** 3D ছবি শুধু সাজ: পাশাপাশি দুটো card-এ এক ছবি না আসতে ক্রম ধরে ঘোরে */
const pictures: Record<"class" | "exam", ClayPictureName[]> = {
  class: ["atom", "magnet", "flask", "dna"],
  exam: ["calc", "practice", "marks"],
};

export type LiveSessionCard = {
  id: string;
  kind: "class" | "exam";
  tag: string;
  title: string;
  /** desktop: "কোর্স · শিক্ষক" বা "কোর্স · ২৫টি প্রশ্ন · ৩০ মিনিট"; mobile-এ শুধু কোর্স (আসন্ন) */
  meta: string;
  courseName: string;
  /** এখন চলছে: "শুরু হয়েছে ৫ মিনিট আগে" / mobile-এ ছোট রূপ; আসন্ন: "আগামীকাল · রাত ৯:০০" */
  time: string;
  timeShort: string;
  /** শুধু এখন চলছে-তে: "ক্লাসে ঢোকো" / "পরীক্ষা দাও" */
  action?: { href: string; label: string };
};

// "এখন চলছে" (D-B06): মোটা pink border, button-সহ; "আসন্ন ক্লাস ও পরীক্ষা" (D-B23): পাতলা border, button নেই,
// ডানে "পুরো রুটিন →"। দুটোতেই card পাশাপাশি (mobile-এও, D-B21); একটাই থাকলে পুরো চওড়া। ফাঁকা হলে section নেই।
// সংখ্যা বিজোড় হলে শেষ ঘরে ফাঁকা জায়গা থাকত (D-235): বড় desktop-এ ৩টা হলে এক সারিতে ৩টা; বাকি জায়গায় শেষ card পুরো
// চওড়া, button তার ডানে।
export function LiveSessions({
  id,
  title,
  sessions,
  variant,
  link,
  className,
}: {
  id: string;
  title: string;
  sessions: LiveSessionCard[];
  variant: "now" | "upcoming";
  link?: { href: string; label: string };
  className?: string;
}) {
  if (sessions.length === 0) return null;
  const isNow = variant === "now";
  const threeAcross = sessions.length === 3;
  const lastIsWide = sessions.length > 1 && sessions.length % 2 === 1;

  return (
    <section aria-labelledby={id} className={cn("flex flex-col gap-2 lg:gap-3", className)}>
      <SectionHeading id={id} title={title} link={link} />
      <ul className={cn("grid grid-cols-2 gap-3 lg:gap-4", threeAcross && "xl:grid-cols-3")}>
        {sessions.map((session, index) => {
          const wide = lastIsWide && index === sessions.length - 1;
          const picture = pictures[session.kind][index % pictures[session.kind].length];
          return (
          <li
            key={session.id}
            className={cn("min-w-0", (wide || sessions.length === 1) && "col-span-2", wide && threeAcross && "xl:col-span-1")}
          >
            <article
              className={cn(
                "relative flex h-full flex-col gap-1 clay bg-card p-2.5 md:p-4 lg:gap-1.5",
                isNow ? "border-[3px] border-primary" : "border md:flex-row md:items-center md:gap-3"
              )}
            >
              {!isNow && <ClayPicture name={picture} className="-my-1 size-[72px] md:size-24" />}
              <div className={cn(isNow ? "contents" : "flex min-w-0 flex-col gap-1 lg:gap-1.5")}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span
                  className={cn(
                    "rounded-full px-2.5 text-xs leading-5",
                    isNow ? "bg-primary font-semibold text-primary-foreground" : "bg-muted text-foreground"
                  )}
                >
                  {isNow && <span aria-hidden="true">● </span>}
                  {session.tag}
                </span>
                <span
                  className={cn(
                    "hidden md:inline",
                    isNow ? "text-[13px] text-muted-foreground" : "text-sm font-bold"
                  )}
                >
                  {session.time}
                </span>
              </div>
              {/* আসন্ন-তে mobile-এ দিন-সময় নামের আগে (wireframe 02) */}
              {!isNow && <span className="text-[13px] leading-snug font-bold md:hidden">{session.timeShort}</span>}
              <h3 className="text-sm leading-snug font-bold md:text-[17px]">{session.title}</h3>
              {isNow && <span className="text-xs leading-snug text-muted-foreground md:hidden">{session.timeShort}</span>}
              <span className="hidden text-sm text-muted-foreground md:block">{session.meta}</span>
              {!isNow && <span className="truncate text-xs text-muted-foreground md:hidden">{session.courseName}</span>}
              </div>
              {isNow && (
                <div className="mt-auto flex flex-col-reverse items-stretch gap-1 md:flex-row md:items-end md:justify-between">
                  {session.action && (
                    <Link href={session.action.href} className={cn(filledButton, "px-3 text-sm md:mb-1 md:px-6 md:text-base")}>
                      {session.action.label}
                    </Link>
                  )}
                  <ClayPicture name={picture} className={cn("-my-1 size-[76px] self-center md:size-24", wide && "max-md:absolute max-md:top-3 max-md:right-3")} />
                </div>
              )}
            </article>
          </li>
          );
        })}
      </ul>
    </section>
  );
}
