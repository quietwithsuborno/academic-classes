import { cn } from "@/lib/utils";

// নিবিড়ের মুখ (wireframe-এর robot): সাদা মাথা, কালো পর্দা, দুই চোখ, হাসি। রং theme-এর foreground/background,
// তাই dark-এ উল্টে যায়। শুধু সাজ (aria-hidden); নাম আর কাজ button-এর লেখায়।
export function NibirFace({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={cn("block shrink-0", className)}>
      <path d="M32 11V5" className="stroke-foreground" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="32" cy="4.5" r="3.5" className="fill-foreground" />
      <path d="M20 47Q32 62 44 47Z" className="fill-background stroke-foreground" strokeWidth="2.5" strokeLinejoin="round" />
      <rect x="8" y="11" width="48" height="37" rx="17" className="fill-background stroke-foreground" strokeWidth="2.5" />
      <rect x="15" y="18.5" width="34" height="21" rx="10" className="fill-foreground" />
      <ellipse cx="25.5" cy="28.5" rx="3.2" ry="4.2" className="fill-background" />
      <ellipse cx="38.5" cy="28.5" rx="3.2" ry="4.2" className="fill-background" />
      <path d="M28.5 34.5q3.5 2.6 7 0" className="stroke-background" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}
