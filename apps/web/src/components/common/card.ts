// Click করলে কোথাও নিয়ে যায় এমন card-এর hover এক জায়গায় (D-227, design audit #৭):
// ২px উপরে ওঠা + pink border + হালকা ছায়া। Card-টা নিজে link (বা ছবি/নাম link) হলে এটা;
// যে card-এ শুধু ভেতরের button কাজ করে (হোমওয়ার্ক, লাইভ পরীক্ষা, প্র্যাকটিস, ই-বুক) সেখানে card-এ hover নেই।
// নড়াচড়া শুধু translate (D-39); border আর ছায়া রঙের মতো বদলায়।
export const cardHover =
  "transition-[translate,border-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:border-primary hover:shadow-[0_8px_20px_rgb(0_0_0/0.08)] dark:hover:shadow-[0_8px_20px_rgb(0_0_0/0.45)] motion-reduce:transition-none motion-reduce:hover:translate-y-0";
