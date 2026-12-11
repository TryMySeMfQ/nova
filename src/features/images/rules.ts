export const IMAGE_PURPOSES = ["photo", "logo", "cover"] as const;
export type ImagePurpose = (typeof IMAGE_PURPOSES)[number];
export type ImageStatus = "pending" | "approved" | "rejected";
export type ImageMime = "image/jpeg" | "image/png" | "image/webp";

export const PURPOSE_LABELS: Record<ImagePurpose, string> = { photo: "Foto de perfil", logo: "Logotipo", cover: "Capa" };
export const STATUS_LABELS: Record<ImageStatus, string> = {
  pending: "Em análise pela moderação",
  approved: "Aprovada",
  rejected: "Não aprovada",
};

/** Per-purpose limits (ADR 0009). The database and the bucket repeat the size limits. */
export const MAX_BYTES: Record<ImagePurpose, number> = { photo: 2 * 1024 * 1024, logo: 2 * 1024 * 1024, cover: 4 * 1024 * 1024 };
const MIN_SIDE = 100;
const MAX_SIDE = 4096;
const MIN_COVER_WIDTH = 600;

const EXTENSIONS: Record<ImageMime, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export type InspectedImage = { ok: true; mime: ImageMime; extension: string; width: number; height: number } | { ok: false; message: string };

const be16 = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];
const be32 = (b: Uint8Array, i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const le16 = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8);
const le24 = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
const ascii = (b: Uint8Array, start: number, end: number) => String.fromCharCode(...b.subarray(start, end));

type Detected = { mime: ImageMime; width: number; height: number };

function readPng(b: Uint8Array): Detected | null {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length < 24 || !signature.every((byte, i) => b[i] === byte) || ascii(b, 12, 16) !== "IHDR") return null;
  return { mime: "image/png", width: be32(b, 16), height: be32(b, 20) };
}

function readJpeg(b: Uint8Array): Detected | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isFrame) return { mime: "image/jpeg", height: be16(b, i + 5), width: be16(b, i + 7) };
    i += 2 + be16(b, i + 2);
  }
  return null;
}

function readWebp(b: Uint8Array): Detected | null {
  if (b.length < 30 || ascii(b, 0, 4) !== "RIFF" || ascii(b, 8, 12) !== "WEBP") return null;
  const kind = ascii(b, 12, 16);
  if (kind === "VP8 " && b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a) {
    return { mime: "image/webp", width: le16(b, 26) & 0x3fff, height: le16(b, 28) & 0x3fff };
  }
  if (kind === "VP8L" && b[20] === 0x2f) {
    const bits = (b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24)) >>> 0;
    return { mime: "image/webp", width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (kind === "VP8X") return { mime: "image/webp", width: le24(b, 24) + 1, height: le24(b, 27) + 1 };
  return null;
}

/**
 * Checks an uploaded file by its CONTENT, never by its name or the type the browser claims:
 * JPEG, PNG or WebP only (SVG and everything else are refused), size and dimensions per purpose.
 */
export function inspectImage(bytes: Uint8Array, purpose: ImagePurpose): InspectedImage {
  if (bytes.length === 0) return { ok: false, message: "Escolha um arquivo." };
  if (bytes.length > MAX_BYTES[purpose]) {
    return { ok: false, message: `A imagem passa do limite de ${MAX_BYTES[purpose] / (1024 * 1024)} MB.` };
  }
  const found = readPng(bytes) ?? readJpeg(bytes) ?? readWebp(bytes);
  if (!found) return { ok: false, message: "Use uma imagem JPEG, PNG ou WebP." };
  const { width, height } = found;
  if (Math.min(width, height) < MIN_SIDE || (purpose === "cover" && width < MIN_COVER_WIDTH)) {
    return { ok: false, message: purpose === "cover" ? `A capa precisa ter pelo menos ${MIN_COVER_WIDTH} px de largura.` : `A imagem precisa ter pelo menos ${MIN_SIDE} px de cada lado.` };
  }
  if (Math.max(width, height) > MAX_SIDE) return { ok: false, message: `A imagem passa de ${MAX_SIDE} px de lado.` };
  return { ok: true, mime: found.mime, extension: EXTENSIONS[found.mime], width, height };
}
