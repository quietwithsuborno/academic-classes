import Link from "next/link";

// Dashboard-এর section-এর শিরোনাম (mobile ১৭px, desktop ২১px — D-B21) আর ডানে ঐচ্ছিক link ("পুরো রুটিন →")
export function SectionHeading({ id, title, link }: { id: string; title: string; link?: { href: string; label: string } }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 id={id} className="text-[17px] font-bold lg:text-[21px]">
        {title}
      </h2>
      {link && (
        <Link
          href={link.href}
          className="-my-3 flex min-h-11 items-center text-[13px] font-semibold whitespace-nowrap text-primary hover:underline lg:text-[15px]"
        >
          {link.label}
          <span aria-hidden="true">&nbsp;→</span>
        </Link>
      )}
    </div>
  );
}
