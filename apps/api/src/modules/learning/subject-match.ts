import type { LocalizedText } from "@academic-classes/db";

type Subject = { id: string; name: LocalizedText };

/** Without "1st paper" and what is in brackets: "পদার্থবিজ্ঞান ১ম পত্র" becomes "পদার্থবিজ্ঞান". */
const baseName = ({ name }: Subject) =>
  name.bn
    .normalize("NFC")
    .replace(/\(.*?\)/g, " ")
    .replace(/(১ম|২য়|প্রথম|দ্বিতীয়)\s+পত্র/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const fullName = ({ name }: Subject) => name.bn.normalize("NFC").trim();

/**
 * For each subject the one of another class with the same name, or nothing. Two subjects never get
 * the same one. This is only a suggestion: a person confirms it.
 */
export function matchSubjects(subjects: Subject[], choices: Subject[]): Map<string, string> {
  const matches = new Map<string, string>();
  const taken = new Set<string>();
  for (const nameOf of [fullName, baseName]) {
    for (const subject of subjects) {
      if (matches.has(subject.id)) continue;
      const match = choices.find(
        (choice) => !taken.has(choice.id) && nameOf(choice) === nameOf(subject),
      );
      if (!match) continue;
      matches.set(subject.id, match.id);
      taken.add(match.id);
    }
  }
  return matches;
}
