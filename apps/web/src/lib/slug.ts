// কোর্সের নাম থেকে link-এ বসার কিওয়ার্ড (AS-B04): "এইচএসসি পদার্থবিজ্ঞান ২০২৭" → "hsc-physics-2027"।
// চেনা শব্দ ইংরেজি নামে, বাকিগুলো উচ্চারণ ধরে। এটা শুধু শুরুর প্রস্তাব; Admin বদলাতে পারেন, আর ঠিক কি না API দেখে।

const MAX = 80;

const words: Record<string, string> = {
  ক্লাস: "class", এসএসসি: "ssc", এইচএসসি: "hsc", জেএসসি: "jsc", ষষ্ঠ: "class-6", সপ্তম: "class-7", অষ্টম: "class-8", নবম: "class-9",
  দশম: "class-10", একাদশ: "class-11", দ্বাদশ: "class-12", শ্রেণি: "", শ্রেণী: "",
  পদার্থবিজ্ঞান: "physics", পদার্থ: "physics", রসায়ন: "chemistry", জীববিজ্ঞান: "biology", উচ্চতর: "higher", গণিত: "math",
  সাধারণ: "general", বিজ্ঞান: "science", বাংলা: "bangla", ইংরেজি: "english", ব্যাকরণ: "grammar", আইসিটি: "ict",
  হিসাববিজ্ঞান: "accounting", ফিন্যান্স: "finance", ব্যবসায়: "business", অর্থনীতি: "economics", ভূগোল: "geography",
  ইতিহাস: "history", পৌরনীতি: "civics", কৃষিশিক্ষা: "agriculture", ধর্ম: "religion", ইসলাম: "islam",
  প্রথম: "1st", দ্বিতীয়: "2nd", "১ম": "1st", "২য়": "2nd", পত্র: "paper", কোর্স: "course", ব্যাচ: "batch",
  বেসিক: "basic", ফ্রি: "free", লাইভ: "live", রিভিশন: "revision", মডেল: "model", টেস্ট: "test", পরীক্ষা: "exam",
  ভর্তি: "admission", প্রস্তুতি: "preparation", সম্পূর্ণ: "full", ও: "", আর: "", এবং: "",
};

const letters: Record<string, string> = {
  অ: "o", আ: "a", ই: "i", ঈ: "i", উ: "u", ঊ: "u", ঋ: "ri", এ: "e", ঐ: "oi", ও: "o", ঔ: "ou",
  "া": "a", "ি": "i", "ী": "i", "ু": "u", "ূ": "u", "ৃ": "ri", "ে": "e", "ৈ": "oi", "ো": "o", "ৌ": "ou",
  ক: "k", খ: "kh", গ: "g", ঘ: "gh", ঙ: "ng", চ: "ch", ছ: "chh", জ: "j", ঝ: "jh", ঞ: "n", ট: "t", ঠ: "th", ড: "d", ঢ: "dh",
  ণ: "n", ত: "t", থ: "th", দ: "d", ধ: "dh", ন: "n", প: "p", ফ: "f", ব: "b", ভ: "bh", ম: "m", য: "j", র: "r", ল: "l",
  শ: "sh", ষ: "sh", স: "s", হ: "h", ৎ: "t", "ং": "ng", "ঃ": "",
  "০": "0", "১": "1", "২": "2", "৩": "3", "৪": "4", "৫": "5", "৬": "6", "৭": "7", "৮": "8", "৯": "9",
};

/** য়, ড়, ঢ় দুইভাবে লেখা হয় (এক অক্ষর, বা অক্ষর + ফুটকি); মেলানোর আগে এক রকম করা */
const plain = (text: string) => text.normalize("NFC");
const known = new Map(Object.entries(words).map(([word, english]) => [plain(word), english]));
/** NFC-তে য় ড় ঢ় দুই অংশে ভাঙে: ফুটকি (U+09BC) সহ */
const dotted: Record<string, string> = { য: "y", ড: "r", ঢ: "rh" };

function spell(word: string): string {
  const signs = [...word];
  return signs
    .map((sign, index) => {
      const next = signs[index + 1];
      if (next === "\u09bc" && dotted[sign]) return dotted[sign];
      return letters[sign] ?? (/[a-z0-9]/.test(sign) ? sign : "");
    })
    .join("");
}

export function slugFrom(title: string): string {
  const parts = plain(title)
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .map((word) => known.get(word) ?? spell(word))
    .filter(Boolean);
  // মাঝখানে শব্দ কাটা না পড়ে
  return parts.reduce((slug, part) => {
    const longer = slug ? `${slug}-${part}` : part;
    return longer.length <= MAX ? longer : slug;
  }, "").slice(0, MAX);
}

export const isSlug = (text: string) => text.length <= MAX && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(text);
