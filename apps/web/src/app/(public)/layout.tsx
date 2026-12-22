import { Footer } from "@/components/layout/footer";
import { FooterGate } from "@/components/layout/footer-gate";
import { Header } from "@/components/layout/header";

// Public site-এর সব page (home, কোর্সের তালিকা, course details…): একই header আর footer (D-18, D-47)।
// `(public)` route group, তাই URL-এ কিছু যোগ হয় না। Student portal (`/dashboard`) এর বাইরে, সেখানে
// নিজের উপরের বার আর menu (D-134)।
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      {children}
      {/* শুধু course details-এ footer নেই (FooterGate, D-88) */}
      <FooterGate>
        <Footer />
      </FooterGate>
    </>
  );
}
