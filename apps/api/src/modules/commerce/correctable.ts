import type { CorrectionRight } from "@academic-classes/contracts/commerce-staff";

type Receipt = {
  firstStudentId: string;
  /** Who said that the money came. */
  writtenBy: string | null;
  voided: boolean;
  neverCame: boolean;
  investigating: boolean;
  provenTaka: number | null;
};

/**
 * Why this person may not correct this payment, or null. The list and the correction itself both ask
 * here, so the page never offers what is then refused.
 */
export function whyNotCorrectable(
  actorId: string,
  receipt: Receipt,
  {
    studentIds,
    openedCourses,
  }: {
    /** Of every other order that it is about. */
    studentIds: (string | undefined)[];
    /** False: too little money, or for courses the student had. So nothing went wrong. */
    openedCourses: boolean;
  },
) {
  if ([receipt.firstStudentId, ...studentIds].includes(actorId)) return "OWN_ORDER";
  const { voided, neverCame, investigating, provenTaka } = receipt;
  if (voided || neverCame || investigating || provenTaka !== null || !openedCourses)
    return "NOT_CORRECTABLE";
  return receipt.writtenBy === actorId ? "SECOND_PERSON_NEEDED" : null;
}

/** The same for the list. Only for a Super Admin: nobody else may correct anything. */
export function correctionRight(...about: Parameters<typeof whyNotCorrectable>): CorrectionRight {
  const why = whyNotCorrectable(...about);
  if (why === null) return "yes";
  return why === "SECOND_PERSON_NEEDED" ? "secondPerson" : "no";
}
