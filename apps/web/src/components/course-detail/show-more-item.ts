/**
 * `ShowMore`-এর ভেতরের তালিকার item-এর class: শুরুতে দেখানোর সংখ্যার বাইরের item বন্ধ অবস্থায় লুকানো।
 * Server component থেকেও ব্যবহার করা যায় (client file না)। Class দুটো পুরো লেখা, কারণ জোড়া লাগানো
 * class-এর নাম Tailwind খুঁজে পায় না।
 */
export function showMoreItemClass(index: number, preview: { mobile: number; desktop: number }) {
  const classes: string[] = [];
  if (index >= preview.mobile) classes.push("max-lg:group-data-[expanded=false]/more:hidden");
  if (index >= preview.desktop) classes.push("lg:group-data-[expanded=false]/more:hidden");
  return classes.join(" ");
}
