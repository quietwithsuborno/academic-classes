// Q-03 ছবি বা গ্রাফ (Q3-5): browser-এ ছবি খোলা, কাটা আর পরিষ্কার করা — শুধু canvas দিয়ে, নতুন package না (D-39)।
// শুধু browser-এ ডাকা হয় (event handler / effect থেকে); server-এ import হলেও কিছু চালায় না।
//
// - "কাগজের দাগ ও ছায়া মুছুন": প্রতিটা জায়গার কাগজের আলো দিয়ে ভাগ — ছবিকে ২৪px-এর ব্লকে ভাগ করে প্রতিটার
//   সবচেয়ে উজ্জ্বল মান (কাগজ; কালির দাগ সরু, তাই বাদ পড়ে), সেটা মসৃণ করে পুরো মাপে। তাই পাতার এক পাশের ছায়া
//   বা হলদে ভাব সাদা হয়, কালি থাকে; তারপর রঙের সীমা টানা (levels), কালি আরও গাঢ়। বড় গাঢ় ভরাট জায়গা (২৪px-এর
//   বেশি) হালকা হয়ে যেতে পারে — তখন টিক তুলে দিলে ছবি যেমন ছিল।
//   রং থাকে (প্রতিটা channel আলাদা)। Backend এলে server-এ আরও ভালো পরিষ্কার (একই টিক)।
// - "বাঁকা থাকলে সোজা করুন": browser-এ করা হয় না (লেখার রেখা খুঁজে কোণ মাপা ভারী কাজ); টিকটা সাথে যায়,
//   backend upload-এর সময় সোজা করবে। Mock-এ ছবি যেমন ছিল তেমন।

/** কাটার জায়গা, পুরো ছবির ভাগ হিসেবে (০–১) */
export type QbCrop = { x: number; y: number; w: number; h: number };
/** কোন কোণ বা পুরো ঘর টানা হচ্ছে */
export type QbCropHandle = "nw" | "ne" | "sw" | "se" | "move";

export const QB_CROP_FULL: QbCrop = { x: 0, y: 0, w: 1, h: 1 };
/** কাটার জায়গা এর চেয়ে ছোট না (ছবির ৫%) */
const MIN = 0.05;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** কোণ বা পুরো ঘর (dx, dy) সরালে নতুন কাটার জায়গা (ছবির বাইরে যায় না) */
export function qbMoveCrop(from: QbCrop, handle: QbCropHandle, dx: number, dy: number): QbCrop {
  if (handle === "move") {
    return { ...from, x: clamp(from.x + dx, 0, 1 - from.w), y: clamp(from.y + dy, 0, 1 - from.h) };
  }
  let left = from.x;
  let top = from.y;
  let right = from.x + from.w;
  let bottom = from.y + from.h;
  if (handle.includes("w")) left = clamp(left + dx, 0, right - MIN);
  else right = clamp(right + dx, left + MIN, 1);
  if (handle.includes("n")) top = clamp(top + dy, 0, bottom - MIN);
  else bottom = clamp(bottom + dy, top + MIN, 1);
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/**
 * File/Blob থেকে ছবি একটা canvas-এ (বড় দিক `maxSide`-এর বেশি হলে ছোট করে)। ছবি না হলে বা খোলা না গেলে null।
 * ফোনের ছবির ঘোরানো (EXIF) `createImageBitmap` নিজেই ঠিক করে।
 */
export async function qbLoadImage(blob: Blob, maxSide: number): Promise<HTMLCanvasElement | null> {
  if (!blob.type.startsWith("image/")) return null;
  try {
    const bitmap = await createImageBitmap(blob);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas;
  } catch {
    return null;
  }
}

/** এক canvas থেকে আরেকটায় হুবহু (দেখানোর canvas-এ মূল ছবি আঁকা) */
export function qbDrawCanvas(source: HTMLCanvasElement, target: HTMLCanvasElement) {
  target.width = source.width;
  target.height = source.height;
  target.getContext("2d")?.drawImage(source, 0, 0);
}

/** কাটা অংশ `target`-এ আঁকা, দরকার হলে পরিষ্কার করে — এটাই প্রশ্নে বসে */
export function qbRenderFigure(source: HTMLCanvasElement, crop: QbCrop, clean: boolean, target: HTMLCanvasElement) {
  const sx = Math.round(crop.x * source.width);
  const sy = Math.round(crop.y * source.height);
  const width = Math.max(1, Math.round(crop.w * source.width));
  const height = Math.max(1, Math.round(crop.h * source.height));
  target.width = width;
  target.height = height;
  const context = target.getContext("2d", { willReadFrequently: clean });
  if (!context) return;
  context.drawImage(source, sx, sy, width, height, 0, 0, width, height);
  if (!clean) return;
  const image = context.getImageData(0, 0, width, height);
  const data = image.data;
  // কাগজের আলো: ব্লক প্রতি প্রতিটা channel-এর সবচেয়ে বড় মান, এক pixel = এক ব্লক
  const BLOCK = 24;
  const small = document.createElement("canvas");
  small.width = Math.ceil(width / BLOCK);
  small.height = Math.ceil(height / BLOCK);
  const smallContext = small.getContext("2d");
  if (!smallContext) return;
  const paper = smallContext.createImageData(small.width, small.height);
  for (let y = 0; y < height; y += 1) {
    const row = Math.floor(y / BLOCK) * small.width;
    for (let x = 0; x < width; x += 1) {
      const from = (y * width + x) * 4;
      const to = (row + Math.floor(x / BLOCK)) * 4;
      paper.data[to] = Math.max(paper.data[to], data[from]);
      paper.data[to + 1] = Math.max(paper.data[to + 1], data[from + 1]);
      paper.data[to + 2] = Math.max(paper.data[to + 2], data[from + 2]);
      paper.data[to + 3] = 255;
    }
  }
  smallContext.putImageData(paper, 0, 0);
  const light = document.createElement("canvas");
  light.width = width;
  light.height = height;
  const lightContext = light.getContext("2d", { willReadFrequently: true });
  if (!lightContext) return;
  lightContext.imageSmoothingQuality = "high";
  lightContext.drawImage(small, 0, 0, width, height);
  const back = lightContext.getImageData(0, 0, width, height).data;
  // ভাগের পর কাগজ ≈ ২৫৫; তারপর কালো বিন্দু ৬০, সাদা বিন্দু ২২০ (এর উপরে সব সাদা, নিচে টেনে গাঢ়)
  const BLACK = 60;
  const WHITE = 220;
  const factor = 255 / (WHITE - BLACK);
  for (let index = 0; index < data.length; index += 4) {
    for (let channel = index; channel < index + 3; channel += 1) {
      const even = (data[channel] / Math.max(back[channel], 1)) * 255;
      data[channel] = clamp((even - BLACK) * factor, 0, 255);
    }
  }
  context.putImageData(image, 0, 0);
}

/** canvas থেকে PNG (গ্রাফের সরু দাগ ঝাপসা হয় না) */
export function qbCanvasBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}
