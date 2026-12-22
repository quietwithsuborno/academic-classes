import { saveMockLectureProgress } from "@/lib/mock-data/save-lecture-progress";

// D-10: দেখার অবস্থান save (mock)। Server action না, কারণ action cookie বদলালে প্রতি ১০ সেকেন্ডে পুরো page নতুন করে আসত;
// আর `keepalive` fetch page বন্ধ হওয়ার সময়ও পৌঁছায়। Backend এলে এই file বাদ, client সরাসরি API ডাকবে।
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { course?: unknown; lecture?: unknown; seconds?: unknown } | null;
  const saved =
    typeof body?.seconds === "number" && (await saveMockLectureProgress(body.course, body.lecture, body.seconds));
  return new Response(null, { status: saved ? 204 : 400 });
}
