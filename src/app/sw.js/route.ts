import { getReadableTextColor } from "@/lib/branding";
import { getSalonBranding } from "@/lib/branding.server";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function GET() {
  const { salonName, primaryColor } = await getSalonBranding();

  const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>لا يوجد اتصال</title></head><body style="margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;box-sizing:border-box;font-family:Tahoma,sans-serif;text-align:center"><main><h1 style="font-size:20px">${escapeHtml(salonName)}</h1><p>لا يوجد اتصال بالإنترنت.</p><button onclick="location.reload()" style="border:0;border-radius:12px;padding:12px 24px;font:inherit;background:${primaryColor};color:${getReadableTextColor(primaryColor)}">إعادة المحاولة</button></main></body></html>`;

  // لا تخزين لأي صفحة: الشبكة دائماً، وصفحة الانقطاع عند فشلها فقط.
  const script = `const OFFLINE_HTML = ${JSON.stringify(html)};
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(
      () => new Response(OFFLINE_HTML, {
        status: 503,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      }),
    ),
  );
});
`;

  return new Response(script, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-cache",
    },
  });
}