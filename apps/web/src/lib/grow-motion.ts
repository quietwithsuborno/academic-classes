// Button থেকে popup বড় হয়ে ওঠা আর সেখানে ফিরে যাওয়া (D-120, A1-9)।
// FLIP: popup তার আসল জায়গায় বসে, তারপর `transform` দিয়ে button-এর মাপে ছোট করে শুরু করে আসল মাপে
// নিয়ে যাওয়া। শুধু transform/opacity (D-39), browser-এর নিজের Web Animations API — নতুন package না।

const OPEN_MS = 560;
const CLOSE_MS = 420;
const OPEN_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const CLOSE_EASE = "cubic-bezier(0.55, 0, 0.75, 0.15)";

export function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Button চোখে দেখা গেলে তার মাপ; লুকানো/মুছে গেলে null (তখন মাঝখানে হালকা zoom) */
function visibleRect(origin: HTMLElement | null) {
  if (!origin?.isConnected || origin.getClientRects().length === 0) return null;
  const rect = origin.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0 ? rect : null;
}

/** Popup-কে button-এর জায়গায় বসানোর transform (`transform-origin: top left` ধরে) */
function collapsedTransform(panel: HTMLElement, origin: HTMLElement | null) {
  const from = visibleRect(origin);
  if (!from) return "scale(0.92)";
  const to = panel.getBoundingClientRect();
  const dx = from.left - to.left;
  const dy = from.top - to.top;
  return `translate(${dx}px, ${dy}px) scale(${from.width / to.width}, ${from.height / to.height})`;
}

export function growFromOrigin(panel: HTMLElement, backdrop: HTMLElement | null, origin: HTMLElement | null) {
  if (prefersReducedMotion()) return;
  // Dev-এ React ref callback দুবার চালায় (Strict Mode): আগের animation চলতে থাকলে popup ছোট অবস্থায়
  // মাপা পড়ে আর হিসাব শূন্য হয় — তাই মাপার আগে আগেরটা বাতিল
  for (const element of [panel, backdrop]) for (const animation of element?.getAnimations() ?? []) animation.cancel();
  const start = collapsedTransform(panel, origin);
  panel.animate([{ transform: start }, { transform: "none" }], { duration: OPEN_MS, easing: OPEN_EASE });
  // শুরুতে button-এর আকারে popup-এর লেখা চেপে থাকে, তাই প্রথম অংশে আস্তে ফুটে ওঠা
  panel.animate([{ opacity: 0 }, { opacity: 1 }], { duration: OPEN_MS * 0.4, easing: "linear" });
  backdrop?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: OPEN_MS * 0.7, easing: "ease-out" });
}

/** উল্টো পথে button-এ ফেরা; শেষ হলে `done` (তখন popup DOM থেকে মুছবে) */
export function shrinkToOrigin(
  panel: HTMLElement,
  backdrop: HTMLElement | null,
  origin: HTMLElement | null,
  done: () => void
) {
  if (prefersReducedMotion()) {
    done();
    return;
  }
  // খোলার animation মাঝপথে থাকলে সেই মুহূর্তের অবস্থা থেকেই ফেরা (লাফ না দিয়ে)
  for (const element of [panel, backdrop]) {
    for (const animation of element?.getAnimations() ?? []) {
      animation.commitStyles();
      animation.cancel();
    }
  }
  const end = collapsedTransform(panel, origin);
  const options = { duration: CLOSE_MS, easing: CLOSE_EASE, fill: "forwards" } as const;
  const shrink = panel.animate([{ transform: end }], options);
  panel.animate([{ opacity: 1 }, { opacity: 1, offset: 0.55 }, { opacity: 0 }], { ...options, easing: "linear" });
  backdrop?.animate([{ opacity: 0 }], { ...options, easing: "ease-in" });
  shrink.finished.then(done, done);
}
