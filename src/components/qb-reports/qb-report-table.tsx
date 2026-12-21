"use client";

import { useState } from "react";
import { outlineButton } from "@/components/common/buttons";

export type QbReportTableRow = { id: string; studentId: string; kind: string; note: string; when: string };

// Q-05 খোলা সারির "শিক্ষার্থীরা যা জানিয়েছে" (wireframe Q05-Reports): প্রথমে কয়েকজন, বাকি "বাকি …টি দেখুন" চাপলে।
// লেখা সব server-এ বানানো; এখানে শুধু কয়টা দেখাবে। ছোট screen-এ table পাশে সরে (overflow-x), কলাম ভাঙে না।
// Student ID আর "যা লিখেছে" admin বন্ধ করতে পারেন (`qbReportSettings.showReporterDetails`), তখন কলাম দুটো নেই।
export function QbReportTable({
  label,
  rows,
  first,
  details,
  labels: l,
}: {
  label: string;
  rows: QbReportTableRow[];
  first: number;
  details: boolean;
  labels: { studentId: string; kind: string; note: string; at: string; more: string; less: string };
}) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, first);
  const rest = rows.length - first;
  const th = "px-3 py-2.5 text-left text-sm font-semibold";
  const td = "px-3 py-3 align-middle";
  return (
    <>
      <div className="overflow-x-auto rounded-[10px] border">
        <table aria-label={label} className={details ? "w-full min-w-[560px] table-fixed text-[15px]" : "w-full text-[15px]"}>
          <thead className="bg-muted/70">
            <tr>
              {details && (
                <th scope="col" className={`${th} w-[22%]`}>
                  {l.studentId}
                </th>
              )}
              <th scope="col" className={`${th} ${details ? "w-[24%]" : ""}`}>
                {l.kind}
              </th>
              {details && (
                <th scope="col" className={`${th} w-[36%]`}>
                  {l.note}
                </th>
              )}
              <th scope="col" className={`${th} ${details ? "w-[18%]" : ""}`}>
                {l.at}
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={row.id} className="border-t">
                {details && <td className={`${td} font-mono text-sm`}>{row.studentId}</td>}
                <td className={td}>{row.kind}</td>
                {details && <td className={`${td} break-words`}>{row.note}</td>}
                <td className={`${td} text-muted-foreground`}>{row.when}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rest > 0 && (
        <div>
          <button type="button" className={outlineButton} aria-expanded={all} onClick={() => setAll((value) => !value)}>
            {all ? l.less : l.more}
          </button>
        </div>
      )}
    </>
  );
}
