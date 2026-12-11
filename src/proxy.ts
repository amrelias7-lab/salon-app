import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/auth/update-session";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    /*
     * كل المسارات ما عدا الملفات الثابتة:
     * _next/static و_next/image والأيقونة والـ manifest والـ service worker والصور.
     */
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};