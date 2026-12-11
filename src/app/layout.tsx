import type { Metadata, Viewport } from "next";
import { Tajawal } from "next/font/google";
import { Suspense, type ReactNode } from "react";

import "./globals.css";

import DeveloperFooter from "@/components/brand/DeveloperFooter";
import SalonWatermark from "@/components/brand/SalonWatermark";
import { PwaSetup } from "@/components/pwa/PwaSetup";
import { DEVELOPER } from "@/config/developer";
import { brandCssVariables } from "@/lib/branding";
import { getSalonBranding, getSalonThemeColor } from "@/lib/branding.server";
import { getPwaIconHref } from "@/lib/pwa";

const tajawal = Tajawal({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "700"],
  display: "swap",
  variable: "--font-arabic",
});

export async function generateMetadata(): Promise<Metadata> {
  const branding = await getSalonBranding();

  return {
    title: {
      default: branding.salonName,
      template: `%s | ${branding.salonName}`,
    },
    description: `احجز موعدك في ${branding.salonName} بسهولة من جوالك.`,
    applicationName: branding.salonName,
    authors: [{ name: DEVELOPER.name }],
    creator: DEVELOPER.name,
    appleWebApp: {
      capable: true,
      title: branding.salonName,
      statusBarStyle: "default",
    },
    icons: { apple: getPwaIconHref(180, branding.logoUrl) },
  };
}

export async function generateViewport(): Promise<Viewport> {
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor: await getSalonThemeColor(),
  };
}

export default async function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const branding = await getSalonBranding();

  return (
    <html
      lang="ar"
      dir="rtl"
      className={tajawal.variable}
      style={brandCssVariables(branding)}
    >
      <body className="flex min-h-dvh flex-col bg-surface font-sans text-ink antialiased">
        {/* علامة الصالون المائية: من salon_settings */}
        <SalonWatermark url={branding.watermarkUrl} />

        <div className="relative z-10 flex flex-1 flex-col">
          {/* usePathname يحتاج Suspense في المسارات الديناميكية */}
          <Suspense fallback={null}>
            <PwaSetup />
          </Suspense>
          {children}
        </div>

        {/* حقوق المطوّر: تقرأ السنة الحالية، فتحتاج Suspense وقت البناء */}
        <Suspense fallback={null}>
          <DeveloperFooter />
        </Suspense>
      </body>
    </html>
  );
}