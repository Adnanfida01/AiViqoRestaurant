export interface CompressedImageResult {
  dataUrl: string;
  mimeType: 'image/jpeg' | 'image/webp' | 'image/png';
  width: number;
  height: number;
  approxBytes: number;
}

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_RAW_FILE_BYTES = 5 * 1024 * 1024; // 5 MB raw upload ceiling
export const MAX_STORED_DATA_URL_CHARS = 340_000; // ~250 KB image fits safely under Firestore 1 MiB limit

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file is not a valid image.'));
      img.onload = () => resolve(img);
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function compressImageFile(
  file: File,
  options: { maxDim?: number; quality?: number; preferPng?: boolean } = {}
): Promise<CompressedImageResult> {
  if (!ALLOWED_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Please upload a PNG, JPG, or WebP image.');
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('Image file is too large. Please choose an image under 5 MB.');
  }

  const maxDim = options.maxDim ?? 800;
  let quality = options.quality ?? 0.76;
  const img = await loadImage(file);

  const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
  const targetW = Math.max(1, Math.round(img.width * scale));
  const targetH = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image processing is unavailable in this browser.');
  }

  // Paint white background for transparent PNGs converted to JPEG
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  let mimeType: CompressedImageResult['mimeType'] = options.preferPng ? 'image/png' : 'image/jpeg';
  let dataUrl = canvas.toDataURL(mimeType, mimeType === 'image/png' ? undefined : quality);

  // If PNG is too large (e.g. photo QR), fall back to high-quality JPEG
  if (dataUrl.length > MAX_STORED_DATA_URL_CHARS && mimeType === 'image/png') {
    mimeType = 'image/jpeg';
    dataUrl = canvas.toDataURL(mimeType, quality);
  }

  // Progressively compress JPEG if still over Firestore cap
  let attempt = 0;
  while (dataUrl.length > MAX_STORED_DATA_URL_CHARS && attempt < 4) {
    attempt += 1;
    quality = Math.max(0.42, quality - 0.12);
    mimeType = 'image/jpeg';
    const shrink = attempt >= 2 ? 0.8 : 1;
    if (shrink < 1) {
      const nextW = Math.max(120, Math.round(canvas.width * shrink));
      const nextH = Math.max(120, Math.round(canvas.height * shrink));
      const small = document.createElement('canvas');
      small.width = nextW;
      small.height = nextH;
      const sctx = small.getContext('2d');
      if (!sctx) break;
      sctx.fillStyle = '#FFFFFF';
      sctx.fillRect(0, 0, nextW, nextH);
      sctx.drawImage(canvas, 0, 0, nextW, nextH);
      canvas.width = nextW;
      canvas.height = nextH;
      ctx.drawImage(small, 0, 0);
    }
    dataUrl = canvas.toDataURL(mimeType, quality);
  }

  if (dataUrl.length > MAX_STORED_DATA_URL_CHARS) {
    throw new Error('Could not compress image small enough. Please use a clearer, smaller screenshot.');
  }

  const base64Part = dataUrl.split(',')[1] || '';
  const approxBytes = Math.round((base64Part.length * 3) / 4);

  return {
    dataUrl,
    mimeType,
    width: canvas.width,
    height: canvas.height,
    approxBytes,
  };
}

export function isValidImageSrc(value?: string): boolean {
  if (!value) return false;
  return (
    value.startsWith('https://') ||
    value.startsWith('http://') ||
    value.startsWith('data:image/jpeg;base64,') ||
    value.startsWith('data:image/png;base64,') ||
    value.startsWith('data:image/webp;base64,')
  );
}
