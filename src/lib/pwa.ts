/** رابط الأيقونة، ومعه اسم ملف اللوجو ليتغيّر الرابط عند تبديله. */
export function getPwaIconHref(
  size: 180 | 192 | 512,
  logoUrl: string | null,
  maskable = false,
): string {
  const params = new URLSearchParams({
    v: logoUrl?.split("/").pop() ?? "default",
  });
  if (maskable) params.set("maskable", "1");
  return `/pwa-icon/${size}?${params.toString()}`;
}