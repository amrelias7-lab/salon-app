import sharp from "sharp";
import { getSalonBranding } from "@/lib/branding.server";

const ICON_SIZES = [180, 192, 512];
const FETCH_TIMEOUT_MS = 20_000;
const MAX_CACHED_ICONS = 30;

// الأيقونات المولّدة محفوظة في ذاكرة السيرفر. المفتاح يتضمن رابط اللوجو،
// فإذا تغيّر اللوجو تُولَّد أيقونة جديدة تلقائياً.
const iconCache = new Map<string, Buffer>();

export async function GET(
  request: Request,
  { params }: { params: Promise<{ size: string }> },
) {
  const size = Number((await params).size);
  if (!ICON_SIZES.includes(size)) return new Response(null, { status: 404 });

  const maskable = new URL(request.url).searchParams.get("maskable") === "1";
  const { logoUrl, primaryColor } = await getSalonBranding();

  const cacheKey = logoUrl ? `${logoUrl}|${size}|${maskable ? 1 : 0}` : null;
  let fromLogo: Buffer | null = cacheKey
    ? (iconCache.get(cacheKey) ?? null)
    : null;

  if (!fromLogo && logoUrl && cacheKey) {
    fromLogo = await renderLogoIcon(
      resolveLogoUrl(logoUrl, request),
      size,
      maskable ? 0.56 : 0.8,
    );

    if (fromLogo) {
      if (iconCache.size >= MAX_CACHED_ICONS) {
        const oldest = iconCache.keys().next().value;
        if (oldest !== undefined) iconCache.delete(oldest);
      }
      iconCache.set(cacheKey, fromLogo);
    }
  }

  const png = fromLogo ?? (await renderFallbackIcon(primaryColor, size));

  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      // لا نخزّن الأيقونة البديلة إذا كان هناك لوجو فشل رسمه
      "Cache-Control":
        logoUrl && !fromLogo ? "no-store" : "public, max-age=3600",
    },
  });
}

/** يدعم الرابط الكامل والنسبي (مثل /uploads/logo.png). */
function resolveLogoUrl(logoUrl: string, request: Request): string {
  if (/^https?:\/\//i.test(logoUrl)) return logoUrl;

  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") ?? "https";
  const base = host ? `${proto}://${host}` : new URL(request.url).origin;

  return new URL(logoUrl, base).toString();
}

async function renderLogoIcon(
  logoUrl: string,
  size: number,
  scale: number,
): Promise<Buffer | null> {
  try {
    const response = await fetch(logoUrl, {
      cache: "no-store",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const side = Math.round(size * scale);
    const logo = await sharp(Buffer.from(await response.arrayBuffer()))
      .resize(side, side, {
        fit: "contain",
        background: { r: 255, g: 255, b: 255, alpha: 0 },
      })
      .png()
      .toBuffer();

    return await sharp({
      create: { width: size, height: size, channels: 4, background: "#ffffff" },
    })
      .composite([{ input: logo, gravity: "centre" }])
      .png()
      .toBuffer();
  } catch (error) {
    console.error("[pwa-icon] تعذّر توليد الأيقونة من اللوجو", logoUrl, error);
    return null;
  }
}

/** بلا لوجو: مربع بلون الصالون وفيه دائرة بيضاء. */
async function renderFallbackIcon(
  color: string,
  size: number,
): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="100%" height="100%" fill="${color}"/><circle cx="50%" cy="50%" r="${size / 5}" fill="#ffffff"/></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}