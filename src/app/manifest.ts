import type { MetadataRoute } from "next";
import { getSalonBranding } from "@/lib/branding.server";
import { getPwaIconHref } from "@/lib/pwa";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { salonName, primaryColor, logoUrl } = await getSalonBranding();

  return {
    id: "/",
    name: salonName,
    short_name: salonName,
    description: `احجز موعدك في ${salonName} بسهولة من جوالك.`,
    lang: "ar",
    dir: "rtl",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: primaryColor,
    icons: [
      {
        src: getPwaIconHref(192, logoUrl),
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: getPwaIconHref(512, logoUrl),
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: getPwaIconHref(512, logoUrl, true),
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}