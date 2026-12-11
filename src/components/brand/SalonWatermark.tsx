type SalonWatermarkProps = {
  /** رابط العلامة المائية من salon_settings.watermark_url (أو null إن لم تُضبط). */
  url: string | null;
};

/**
 * العلامة المائية الخاصة بالصالون: طبقة ثابتة خلف كل المحتوى، شفافة جداً،
 * لا تستقبل نقرات ولا تظهر لقارئات الشاشة.
 * تُستخدم وسم img عادياً (وليس next/image) حتى لا يتعطل العرض إن تغيّر نطاق الرابط.
 */
export default function SalonWatermark({ url }: SalonWatermarkProps) {
  if (!url) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 flex items-center justify-center overflow-hidden"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt=""
        decoding="async"
        draggable={false}
        className="max-h-[70vh] w-[min(80vw,32rem)] select-none object-contain opacity-[0.06]"
      />
    </div>
  );
}
