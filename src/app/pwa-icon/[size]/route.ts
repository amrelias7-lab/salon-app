import { createElement } from "react";
import { ImageResponse } from "next/og";
import { getSalonBranding } from "@/lib/branding.server";

const ICON_SIZES = [180, 192, 512];
const FETCH_TIMEOUT_MS = 10_000;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ size: string }> },
) {
  const size = Number((await params).size);
  if (!ICON_SIZES.includes(size)) return new Response(null, { status: 404 });

  const maskable = new URL(request.url).searchParams.get("maskable") === "1";
  const { logoUrl, primaryColor } = await getSalonBranding();

  const logoDataUri = logoUrl
    ? await fetchLogoAsDataUri(new URL(logoUrl, request.url).toString())
    : null;

  const base = {
    width: size,
    height: size,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  } as const;

  const side = Math.round(size * (maskable ? 0.56 : 0.8));
  const circle = Math.round(size * 0.4);

  const root = logoDataUri
    ? createElement(
        "div",
        { style: { ...base, background: "#ffffff" } },
        createElement("img", {
          src: logoDataUri,
          alt: "",
          width: side,
          height: side,
          style: { objectFit: "contain" },
        }),
      )
    : createElement(
        "div",
        { style: { ...base, background: primaryColor } },
        createElement("div", {
          style: {
            width: circle,
            height: circle,
            borderRadius: "50%",
            background: "#ffffff",
          },
        }),
      );

  return new ImageResponse(root, {
    width: size,
    height: size,
    headers: {
      // لا نخزّن الأيقونة البديلة إذا كان هناك لوجو فشل رسمه
      // (الاسم بحروف صغيرة ليستبدل الافتراضي ولا يندمج معه)
      "cache-control":
        logoUrl && !logoDataUri ? "no-store" : "public, max-age=3600",
    },
  });
}

async function fetchLogoAsDataUri(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const type = (response.headers.get("content-type") ?? "")
      .split(";")[0]
      .trim()
      .toLowerCase();
    if (!/^image\/(png|jpe?g|gif|svg\+xml)$/.test(type)) {
      throw new Error(`صيغة اللوجو غير مدعومة: ${type}`);
    }

    const bytes = Buffer.from(await response.arrayBuffer());
    return `data:${type};base64,${bytes.toString("base64")}`;
  } catch (error) {
    console.error("[pwa-icon] تعذّر جلب اللوجو", url, error);
    return null;
  }
}