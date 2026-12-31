import Link from "next/link";

// Dashboard-এর section-এর শিরোনাম (mobile ২২px, desktop ২৪px) আর ডানে ঐচ্ছিক link ("পুরো রুটিন")
export function SectionHeading({ id, title, link }: { id: string; title: string; link?: { href: string; label: string } }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 id={id} className="text-[22px] font-bold lg:text-[24px]">
        {title}
      </h2>
      {link && (
        <Link
          href={link.href}
          className="-my-3 flex min-h-11 items-center text-[15px] font-semibold whitespace-nowrap text-secondary-foreground hover:underline lg:text-base"
        >
          {link.label}
        </Link>
      )}
    </div>
  );
}
