type SalonLogoSize = "sm" | "md" | "lg";

type SalonLogoProps = {
  /** رابط اللوجو من salon_settings.logo_url (أو null إن لم يُرفع). */
  logoUrl: string | null;
  salonName: string;
  size?: SalonLogoSize;
};

const SIZES: Record<SalonLogoSize, { image: string; fallback: string }> = {
  sm: { image: "h-8", fallback: "h-8 w-8 text-base" },
  md: { image: "h-12", fallback: "h-12 w-12 text-xl" },
  lg: { image: "h-20", fallback: "h-20 w-20 text-3xl" },
};

/**
 * يعرض لوجو الصالون، وإن لم يوجد لوجو يعرض دائرة بأول حرف من اسم الصالون
 * بلون الهوية الرئيسي.
 */
export default function SalonLogo({ logoUrl, salonName, size = "md" }: SalonLogoProps) {
  const sizing = SIZES[size];

  if (logoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={logoUrl}
        alt={`شعار ${salonName}`}
        decoding="async"
        className={`${sizing.image} w-auto max-w-[14rem] object-contain`}
      />
    );
  }

  const initial = Array.from(salonName)[0] ?? "ص";

  return (
    <span
      role="img"
      aria-label={`شعار ${salonName}`}
      className={`${sizing.fallback} inline-flex items-center justify-center rounded-full bg-brand font-bold text-brand-contrast`}
    >
      {initial}
    </span>
  );
}
