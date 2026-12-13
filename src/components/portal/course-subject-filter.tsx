"use client";

import type { ReactNode } from "react";
import { ChevronDownIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type FilterCourse = { slug: string; name: string; subjects: { id: string; name: string }[] };
export type FilterLabels = { course: string; subject: string; allSubjects: string };

export function PortalSelect({
  label,
  value,
  onChange,
  className,
  hideLabel = false,
  children,
}: {
  label: string;
  /** label শুধু screen reader-এ (যেখানে আশেপাশে থেকেই বোঝা যায়) */
  hideLabel?: boolean;
  value: string;
  onChange: (value: string) => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1", className)}>
      <span className={cn("text-[13px] font-semibold", hideLabel && "sr-only")}>{label}</span>
      <span className="relative">
        <select
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-11 w-full appearance-none truncate rounded-lg border border-input bg-background pr-9 pl-3 text-[15px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary [&>option]:bg-background [&>option]:text-foreground"
        >
          {children}
        </select>
        <ChevronDownIcon
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-2.5 size-[18px] -translate-y-1/2 text-muted-foreground"
        />
      </span>
    </label>
  );
}

/** বাছাই করা কোর্সের বিষয়; `course` ফাঁকা ("সব কোর্স") হলে সব কোর্সের বিষয়, একই বিষয় একবার */
function subjectsOf(courses: FilterCourse[], course: string) {
  const subjects = courses.filter((item) => !course || item.slug === course).flatMap((item) => item.subjects);
  return subjects.filter((subject, index) => subjects.findIndex((other) => other.id === subject.id) === index);
}

// পরীক্ষা (EX-B01) আর হোমওয়ার্ক (HW-B01) page-এর filter: কোর্স আর বিষয়। `allCourses` দিলে শুরুতে "সব কোর্স" option।
// ফাঁকা মান ("") = সব। কোর্স বদলালে বিষয় আবার "সব বিষয়"।
export function CourseSubjectFilter({
  courses,
  course,
  subject,
  onChange,
  labels,
  allCourses,
}: {
  courses: FilterCourse[];
  course: string;
  subject: string;
  onChange: (course: string, subject: string) => void;
  labels: FilterLabels;
  allCourses?: string;
}) {
  return (
    <div className="grid grid-cols-2 gap-2.5 md:grid-cols-[300px_260px] md:gap-3">
      <PortalSelect label={labels.course} value={course} onChange={(value) => onChange(value, "")}>
        {allCourses && <option value="">{allCourses}</option>}
        {courses.map((item) => (
          <option key={item.slug} value={item.slug}>
            {item.name}
          </option>
        ))}
      </PortalSelect>
      <PortalSelect label={labels.subject} value={subject} onChange={(value) => onChange(course, value)}>
        <option value="">{labels.allSubjects}</option>
        {subjectsOf(courses, course).map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </PortalSelect>
    </div>
  );
}
