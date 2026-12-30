import type { Course, CourseAccess, LocalizedText, ManualProofKind, PaymentMethod, PaymentStatus } from "@/lib/types";
import { loadCart, loadMyCourses, loadOrder, loadOrders, type ApiOrder } from "./api/me";
import type { Loaded } from "./api/public";
import { usesApi } from "./api/session";
import { getAuth } from "./auth";
import { getMockCartCount } from "./mock-data/auth";
import { getMockCourseAccess } from "./mock-data/course-access";
import { getMockCourses } from "./mock-data/courses";
import { getMockCartLines, getMockOrder, getMockOrders } from "./mock-data/orders";
import { getCourses } from "./public-site";

// কেনার page-গুলোর একমাত্র দরজা (ধাপ ৩-৫, `public-site.ts`-এর মতো): `API_ORIGIN` থাকলে আসল কার্ট আর অর্ডার, না থাকলে
// (Vercel-এর demo) mock। চাপলে যা হয় তা `components/purchase/use-buying.ts`-এ।

// ---------- কার্ট ----------

export type CartLine = {
  courseId: string;
  slug: string;
  title: LocalizedText;
  /** সাইটে এখন না থাকলে নেই */
  course: Course | undefined;
  /** এখনকার দাম; কেনা না গেলে null */
  price: number | null;
  /** দাম বদলে থাকলে আগেরটা; কার্ট দাম মনে রাখে না, তাই শুধু demo-তে */
  previousPrice: number | null;
};

export type Cart = {
  lines: CartLine[];
  /** টাকা পাঠানোর একটাও নম্বর না থাকলে false: তখন কেনা বন্ধ */
  buyingOpen: boolean;
};

export async function getCart(): Promise<Loaded<Cart>> {
  if (!usesApi()) {
    const lines = (await getMockCartLines()).map(({ course, price, previousPrice, available }) => ({
      courseId: course.id,
      slug: course.slug,
      title: course.title,
      course,
      price: available ? price : null,
      previousPrice,
    }));
    return { state: "ok", data: { lines, buyingOpen: true } };
  }
  const [cart, courses] = await Promise.all([loadCart(), getCourses()]);
  if (cart.state !== "ok") return cart;
  const courseOf = new Map(courses?.map((course) => [course.id, course]));
  const lines = cart.data.courses.map(({ courseId, slug, title, priceTaka }) => ({
    courseId,
    slug,
    title,
    course: courseOf.get(courseId),
    price: priceTaka,
    previousPrice: null,
  }));
  return { state: "ok", data: { lines, buyingOpen: cart.data.buyingOpen } };
}

export type BuyableLine = CartLine & { price: number };
export const buyable = (lines: CartLine[]): BuyableLine[] =>
  lines.filter((line): line is BuyableLine => line.price !== null);
/** কেনা যায় এমন লাইনের মোট (PU-B04) */
export const cartTotal = (lines: CartLine[]) => buyable(lines).reduce((sum, { price }) => sum + price, 0);

/** Header-এর সংখ্যা; login না থাকলে বা জানা না গেলে ০ */
export async function getCartCount(): Promise<number> {
  if (!usesApi()) return getMockCartCount();
  if ((await getAuth()).status === "visitor") return 0;
  const cart = await loadCart();
  return cart.state === "ok" ? cart.data.courses.length : 0;
}

// ---------- অর্ডার ----------

export type PayNumber = ApiOrder["shownNumbers"][number];
type ApiRejection = NonNullable<NonNullable<ApiOrder["proof"]>["rejection"]>;

export type StudentOrder = {
  /** ঠিকানায় যা থাকে */
  id: string;
  /** যা মানুষ পড়ে, যেমন "AC-1024" */
  number: string;
  status: PaymentStatus;
  method: PaymentMethod;
  createdAt: string;
  /** অর্ডারের সময়ের দাম */
  items: { courseId: string; slug: string; title: LocalizedText; price: number }[];
  amount: number;
  /** এই সময় পর্যন্ত দাম ধরা থাকে আর টাকা পাঠানো যায়; demo-তে সময় নেই */
  priceEndsAt: string | null;
  /** এই সময় পর্যন্ত টাকার তথ্য নেওয়া হয় */
  proofEndsAt: string | null;
  /** যে নম্বরগুলো এই অর্ডারে দেখানো হয়েছে; এখন বদলেও থাকতে পারে */
  shownNumbers: PayNumber[];
  /** শেষ যে তথ্য দিয়েছে */
  submittedAt: string | null;
  proof: { kind: ManualProofKind; value: string } | null;
  /** bKash-এর নিজের (শুধু demo-তে) */
  transactionId: string | null;
  rejection: { code: ApiRejection["code"]; reason: LocalizedText | null; receivedTaka: number | null } | null;
};

/** একসাথে শুধু একটা দেওয়া যায়; পুরো নম্বর না হলে শেষের কয়টা অঙ্ক */
function proofOf({ transactionId, sender }: NonNullable<ApiOrder["proof"]>): StudentOrder["proof"] {
  if (transactionId) return { kind: "transactionId", value: transactionId };
  return sender ? { kind: sender.length > 4 ? "sender" : "lastDigits", value: sender } : null;
}

const toOrder = (order: ApiOrder): StudentOrder => ({
  id: order.id,
  number: order.number,
  status: order.status,
  method: "manual",
  createdAt: order.createdAt,
  items: order.items.map(({ courseId, slug, title, priceTaka }) => ({ courseId, slug, title, price: priceTaka })),
  amount: order.totalTaka,
  priceEndsAt: order.priceEndsAt,
  proofEndsAt: order.proofEndsAt,
  shownNumbers: order.shownNumbers,
  submittedAt: order.proof?.sentAt ?? null,
  proof: order.proof && proofOf(order.proof),
  transactionId: null,
  rejection: order.proof?.rejection
    ? { ...order.proof.rejection, reason: order.proof.rejection.reason ? { bn: order.proof.rejection.reason } : null }
    : null,
});

type MockOrder = NonNullable<Awaited<ReturnType<typeof getMockOrder>>>;

const fromMock = (order: MockOrder): StudentOrder => {
  const courses = getMockCourses();
  return {
    ...order,
    number: order.id,
    items: order.courseSlugs.map((slug) => {
      const course = courses.find((item) => item.slug === slug);
      return { courseId: course?.id ?? "", slug, title: course?.title ?? { bn: slug }, price: course?.price ?? 0 };
    }),
    priceEndsAt: null,
    proofEndsAt: null,
    shownNumbers: [],
    rejection: order.rejectReason && { code: "notFound", reason: order.rejectReason, receivedTaka: null },
  };
};

export type OrderPage = { orders: StudentOrder[]; more: boolean };

/** নতুন আগে; `after`: আগের পাতার শেষ অর্ডার */
export async function getOrders(after?: string): Promise<Loaded<OrderPage>> {
  if (!usesApi()) return { state: "ok", data: { orders: (await getMockOrders()).map(fromMock), more: false } };
  const list = await loadOrders(after);
  return list.state === "ok" ? { state: "ok", data: { ...list.data, orders: list.data.orders.map(toOrder) } } : list;
}

/** অন্যের অর্ডার `missing` */
export async function getOrder(id: string): Promise<Loaded<StudentOrder>> {
  if (!usesApi()) {
    const order = await getMockOrder(id);
    return order ? { state: "ok", data: fromMock(order) } : { state: "missing" };
  }
  const order = await loadOrder(id);
  return order.state === "ok" ? { state: "ok", data: toOrder(order.data) } : order;
}

/**
 * টাকার কিছুটা এসেছে, বা কোর্সটা আগেই ছিল: তথ্য আবার দিলে কিছু বদলায় না, আমরাই যোগাযোগ করি। নাহলে আবার তথ্য দিতে পারে।
 */
export const canSendAgain = ({ status, rejection }: StudentOrder) =>
  status === "rejected" && rejection?.code !== "underpaid" && rejection?.code !== "alreadyOwned";

// ---------- কোর্সের page ----------

/** এই কোর্স তার আছে কি না, কার্টে কি না, টাকা যাচাই চলছে কি না (spec 3.4) */
export async function getCourseAccess({ id, slug }: Pick<Course, "id" | "slug">): Promise<CourseAccess> {
  if (!usesApi()) return getMockCourseAccess(slug);
  const access: CourseAccess = { enrolled: false, inCart: false, paymentPending: false, watchedLectureIds: [] };
  if ((await getAuth()).status === "visitor") return access;
  const [mine, cart, orders] = await Promise.all([loadMyCourses(), loadCart(), loadOrders()]);
  if (mine.state === "ok" && mine.data.courses.some((course) => course.id === id && course.isOpen))
    return { ...access, enrolled: true };
  const isPaying = (order: ApiOrder) => order.status === "reviewing" || order.status === "activating";
  return {
    ...access,
    paymentPending:
      orders.state === "ok" &&
      orders.data.orders.some((order) => isPaying(order) && order.items.some(({ courseId }) => courseId === id)),
    inCart: cart.state === "ok" && cart.data.courses.some(({ courseId }) => courseId === id),
  };
}
