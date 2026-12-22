import { FaqAccordion, type FaqAccordionItem } from "@/components/faq/faq-accordion";

// P-03-এর "সাধারণ জিজ্ঞাসা" (spec 3.3: "Home-এর FAQ-এর মতোই দেখতে"; wireframe desktop 01, mobile 05; P3-6)।
// এই course-এর নিজের প্রশ্নোত্তর, প্রথমটা খোলা। Tab নয় — সব tab-এর নিচে, "আরো কোর্স"-এর পরে।
// Desktop-এ page-এর মাঝখানে প্রায় ৭৮০px চওড়া (C-B20), শিরোনাম বাঁয়ে।
// খোলা/বন্ধ home-এর একই `FaqAccordion` (D-43, D-44, D-46)। প্রশ্ন না থাকলে section-ই নেই (C-B09)।
export function CourseFaq({ title, items }: { title: string; items: FaqAccordionItem[] }) {
  if (items.length === 0) return null;

  return (
    <section aria-labelledby="course-faq-heading" className="mx-auto max-w-page px-4 pt-7 lg:px-6 lg:pt-12">
      <div className="mx-auto max-w-[780px]">
        <h2 id="course-faq-heading" className="mb-3 text-[22px] font-bold lg:mb-4 lg:text-[26px]">
          {title}
        </h2>
        <FaqAccordion items={items} />
      </div>
    </section>
  );
}
