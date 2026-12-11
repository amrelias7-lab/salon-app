"use client";
import { DEVELOPER } from "@/config/developer";

/**
 * حقوق المطوّر الثابتة في أسفل كل الصفحات.
 *
 * عمداً: لا يستقبل أي props ولا يستورد شيئاً من salon_settings أو من ملفات الهوية،
 * فلا يمكن لإعدادات الصالون تغييره أو إخفاؤه. القيم كلها من src/config/developer.ts.
 */
export default function DeveloperFooter() {
  const currentYear = new Date().getFullYear();
  const years =
    currentYear > DEVELOPER.startYear
      ? `${DEVELOPER.startYear}–${currentYear}`
      : `${DEVELOPER.startYear}`;

  return (
    <footer
      data-developer-credit
      className="relative z-10 border-t border-line bg-surface-raised/90 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-center text-xs leading-6 text-muted"
    >
      <p>
        تصميم وتطوير{" "}
        {DEVELOPER.url ? (
          <a
            href={DEVELOPER.url}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-ink underline underline-offset-4"
          >
            {DEVELOPER.name}
          </a>
        ) : (
          <span className="font-medium text-ink">{DEVELOPER.name}</span>
        )}
      </p>
      <p>
        <span dir="ltr">© {years}</span> جميع الحقوق محفوظة
      </p>
    </footer>
  );
}
