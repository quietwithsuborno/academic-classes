// D-17 (RV-B06): রিভিউয়ের লেখায় link আর মোবাইল নম্বর public page-এ দেখানো হয় না — দেখানোর সময় "•••"।
// বাংলা অঙ্কের নম্বরও (০১৭…) ধরে। Backend এলে এটা server-এ জমার সময়ও হবে; এখানে শুধু দেখানোর আগে।

const LINK = /\b(?:https?:\/\/|www\.)\S+|\b[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|info|xyz|io|me|bd|link|ly)(?:\/\S*)?/giu;
const PHONE = /(?:\+?(?:88|৮৮)[\s-]?)?[0০][1১][3-9৩-৯](?:[\s-]?[0-9০-৯]){8}/gu;

export function hideContacts(text: string): string {
  return text.replace(LINK, "•••").replace(PHONE, "•••");
}
