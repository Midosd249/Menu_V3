export const MAX_IMAGE_DATA_URL_LENGTH = 450_000;

export async function compressImageFile(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("الملف ليس صورة");
  const bitmap = await createImageBitmap(file);
  try {
    let maxDimension = 1400;
    let quality = 0.82;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height, 1));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width; canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("تعذر معالجة الصورة");
      ctx.drawImage(bitmap, 0, 0, width, height);
      const webp = canvas.toDataURL("image/webp", quality);
      if (webp.length <= MAX_IMAGE_DATA_URL_LENGTH) return webp;
      if (quality > 0.5) quality = Math.max(0.5, quality - 0.08);
      else maxDimension = Math.max(640, Math.round(maxDimension * 0.82));
    }
  } finally { bitmap.close(); }
  throw new Error("تعذر ضغط الصورة بالحجم المسموح. جرّب صورة أصغر أو أقل دقة.");
}

export type ImageTransformOptions = {
  width?: number;
  quality?: number;
  fit?: "crop" | "max";
};

export type ResponsiveImageOptions = ImageTransformOptions & {
  widths?: readonly number[];
};

export type ResponsiveImageSources = {
  src: string | undefined;
  srcSet?: string;
};

const UNSPLASH_HOSTNAMES = new Set(["images.unsplash.com"]);

function isTransformableImageUrl(src: string): boolean {
  try {
    return UNSPLASH_HOSTNAMES.has(new URL(src).hostname);
  } catch {
    return false;
  }
}

function normalizeWidth(width: number): number {
  return Math.max(64, Math.min(2400, Math.round(width)));
}

export function getOptimizedImageUrl(src: string | undefined, options: ImageTransformOptions = {}): string | undefined {
  if (!src || src.startsWith("data:") || src.startsWith("blob:")) return src;

  let url: URL;
  try {
    url = new URL(src);
  } catch {
    return src;
  }

  if (!UNSPLASH_HOSTNAMES.has(url.hostname)) return src;

  if (options.width && Number.isFinite(options.width)) {
    url.searchParams.set("w", String(normalizeWidth(options.width)));
  }
  if (options.quality && Number.isFinite(options.quality)) {
    url.searchParams.set("q", String(Math.max(40, Math.min(90, Math.round(options.quality)))));
  }
  if (options.fit) url.searchParams.set("fit", options.fit);
  url.searchParams.set("auto", "format");

  return url.toString();
}

export function getResponsiveImageSources(src: string | undefined, options: ResponsiveImageOptions = {}): ResponsiveImageSources {
  if (!src) return { src: undefined };

  const widths = [...new Set((options.widths ?? (options.width ? [options.width] : []))
    .filter((width) => Number.isFinite(width))
    .map(normalizeWidth))].sort((a, b) => a - b);

  if (!widths.length || !isTransformableImageUrl(src)) {
    return { src: getOptimizedImageUrl(src, options) };
  }

  const largestWidth = widths[widths.length - 1];
  return {
    src: getOptimizedImageUrl(src, { ...options, width: largestWidth }),
    srcSet: widths
      .map((width) => getOptimizedImageUrl(src, { ...options, width }) + " " + width + "w")
      .join(", "),
  };
}


export type TenantMediaKind = "logo" | "cover";

export function getPublicTenantMediaUrl(
  src: string | undefined,
  tenantId: string,
  kind: TenantMediaKind,
  updatedAt?: string,
): string | undefined {
  if (!src) return src;
  if (!src.startsWith("data:image/")) return src;
  const version = updatedAt ? `?v=${encodeURIComponent(updatedAt)}` : "";
  return `/api/media/tenant/${encodeURIComponent(tenantId)}/${kind}${version}`;
}

export function getPublicProductMediaUrl(
  src: string | undefined,
  tenantId: string,
  productId: string,
  updatedAt?: string,
): string | undefined {
  if (!src) return src;
  if (!src.startsWith("data:image/")) return src;
  const version = updatedAt ? `?v=${encodeURIComponent(updatedAt)}` : "";
  return `/api/media/product/${encodeURIComponent(tenantId)}/${encodeURIComponent(productId)}${version}`;
}

const PUBLIC_MEDIA_MIME_TYPES = new Set(["image/webp", "image/png", "image/jpeg", "image/gif"]);

/**
 * Decode a stored image data URL for the public media routes. Returns null
 * for anything that is not a bounded, whitelisted base64 image so callers
 * can answer 404 without leaking stored content.
 */
export function decodeImageDataUrl(value: string): { mime: string; bytes: Uint8Array } | null {
  if (!value.startsWith("data:image/")) return null;
  if (value.length > MAX_IMAGE_DATA_URL_LENGTH) return null;
  const comma = value.indexOf(",");
  if (comma < 0) return null;

  const header = value.slice(5, comma).toLowerCase();
  const payload = value.slice(comma + 1);
  const mime = header.split(";")[0];
  if (!PUBLIC_MEDIA_MIME_TYPES.has(mime)) return null;
  if (!/;base64$/i.test(header)) return null;

  try {
    const binary = atob(payload);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return { mime, bytes };
  } catch {
    return null;
  }
}
