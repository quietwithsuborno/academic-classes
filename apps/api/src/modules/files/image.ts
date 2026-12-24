import type { FilePurpose, FileRejection } from "@academic-classes/contracts/files";
import sharp from "sharp";

/** Opening one takes memory by its pixels, not by the size of the file. */
const MOST_PIXELS = 40_000_000;

/** The largest size on a page, and the shape it is cut to. Without a height the shape stays. */
const shapes: Record<FilePurpose, { width: number; height?: number }> = {
  courseImage: { width: 1600, height: 900 },
  gradeIcon: { width: 256, height: 256 },
  mentorPhoto: { width: 800, height: 800 },
  banner: { width: 2400 },
};

// Only these three ever get opened. The library knows many more, such as SVG, which can load files.
sharp.block({ operation: ["VipsForeignLoad"] });
sharp.unblock({
  operation: ["VipsForeignLoadJpegBuffer", "VipsForeignLoadPngBuffer", "VipsForeignLoadWebpBuffer"],
});

export type PreparedImage = { body: Buffer; width: number; height: number };

/**
 * Draws the image again from its pixels, as WebP. Whatever else was in the file, such as the place
 * where a photo was taken or a hidden script, does not come along.
 */
export async function prepareImage(
  original: Buffer,
  purpose: FilePurpose,
): Promise<PreparedImage | FileRejection> {
  if (!looksLikeImage(original)) return "type";
  try {
    const { width, height } = await sharp(original, { limitInputPixels: false })
      .metadata()
      // Photos from a phone are often stored on their side.
      .then(({ autoOrient }) => autoOrient);
    if (width * height > MOST_PIXELS) return "tooManyPixels";

    const { data, info } = await sharp(original, { limitInputPixels: MOST_PIXELS, failOn: "error" })
      .autoOrient()
      .resize({ ...targetSize(purpose, width, height), fit: "cover" })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    return { body: data, width: info.width, height: info.height };
  } catch {
    return "broken";
  }
}

/** The largest middle part with the right shape, made smaller when needed and never larger. */
function targetSize(purpose: FilePurpose, width: number, height: number) {
  const { width: most, height: mostHigh } = shapes[purpose];
  const ratio = mostHigh ? most / mostHigh : width / height;
  const wide = Math.min(most, width, height * ratio);
  return { width: Math.max(1, Math.round(wide)), height: Math.max(1, Math.round(wide / ratio)) };
}

/** By the first bytes. The name and the content type are only what the browser said. */
function looksLikeImage(file: Buffer): boolean {
  const starts = (text: string, at = 0) =>
    file.subarray(at, at + text.length).equals(Buffer.from(text, "latin1"));
  return (
    starts("\xff\xd8\xff") || starts("\x89PNG\r\n\x1a\n") || (starts("RIFF") && starts("WEBP", 8))
  );
}
