/** Keep in sync with API default MAX_UPLOAD_BYTES (10 MB). */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/**
 * Target decoded size so base64 JSON stays under common reverse-proxy defaults (~1 MB).
 * Base64 expands ~33%; keep headroom for JSON field names.
 */
const PROXY_SAFE_DECODED_BYTES = 700 * 1024;
const MAX_IMAGE_EDGE = 1600;

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const ALLOWED_IMAGE_ACCEPT = ALLOWED_IMAGE_MIME_TYPES.join(',');

const EXTENSION_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

export function resolveImageMimeType(file: File): string {
  const type = file.type?.toLowerCase();
  if (type && (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(type)) {
    return type === 'image/jpg' || type === 'image/pjpeg' ? 'image/jpeg' : type;
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return EXTENSION_MIME[ext] ?? 'image/png';
}

export function validateImageFile(file: File): string | null {
  const mime = resolveImageMimeType(file);
  if (!(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(mime)) {
    return 'Only JPEG, PNG, and WebP images are allowed.';
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return `Image must be ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB or smaller.`;
  }
  if (file.name.includes('..') || /[/\\]/.test(file.name)) {
    return 'Invalid file name.';
  }
  return null;
}

export async function toBase64Body(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Unable to read file'));
    reader.readAsDataURL(file);
  });
  const commaIndex = dataUrl.indexOf(',');
  return commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl;
}

function replaceExtension(filename: string, ext: string): string {
  const base = filename.replace(/\.[^.]+$/, '') || 'image';
  return `${base}.${ext}`;
}

async function loadImageElement(file: File): Promise<HTMLImageElement> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Unable to read image'));
      el.src = objectUrl;
    });
    return img;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Downscale and JPEG-compress large images so base64 POSTs fit proxy body limits.
 * Small files are returned unchanged.
 */
export async function compressImageForUpload(file: File): Promise<File> {
  if (file.size <= PROXY_SAFE_DECODED_BYTES) return file;

  const img = await loadImageElement(file);
  const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return file;
  ctx.drawImage(img, 0, 0, width, height);

  let quality = 0.82;
  let blob: Blob | null = null;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), 'image/jpeg', quality);
    });
    if (!blob) break;
    if (blob.size <= PROXY_SAFE_DECODED_BYTES || quality <= 0.45) break;
    quality -= 0.1;
  }

  if (!blob || blob.size >= file.size) return file;

  return new File([blob], replaceExtension(file.name, 'jpg'), {
    type: 'image/jpeg',
    lastModified: Date.now(),
  });
}

export async function prepareImageUpload(file: File): Promise<{
  filename: string;
  mimeType: string;
  base64Data: string;
}> {
  const ready = await compressImageForUpload(file);
  return {
    filename: ready.name,
    mimeType: resolveImageMimeType(ready),
    base64Data: await toBase64Body(ready),
  };
}

export function formatMaxUploadSize(): string {
  return `${MAX_UPLOAD_BYTES / (1024 * 1024)} MB`;
}
