// মনোযোগের page-এর group (D-15 লাইভ ক্লাস; পরে D-10 লেকচার দেখাও): URL `/dashboard/...`-ই থাকে, কিন্তু
// `dashboard/layout.tsx`-এর portal shell (sidebar, tab bar, WhatsApp) আসে না, public header/footer-ও না (LC-B01)।
// Login অবস্থা cookie-নির্ভর, তাই portal-এর মতো instant validation বন্ধ (D-09, D-142)।
export const instant = false;

export default function FocusLayout({ children }: { children: React.ReactNode }) {
  return children;
}
