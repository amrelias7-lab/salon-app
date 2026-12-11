/**
 * بيانات المطوّر: ثابتة في الكود، ولا تُقرأ من salon_settings إطلاقاً،
 * ولذلك لا يستطيع مدير الصالون تغييرها من لوحة الإعدادات.
 *
 * عدّل القيم أدناه مرة واحدة فقط.
 */
export type DeveloperInfo = {
  /** اسمك كما تريد أن يظهر في أسفل كل الصفحات. */
  readonly name: string;
  /** رابط اختياري (موقعك أو حسابك). اتركه null إن لم تكن تريد رابطاً. */
  readonly url: string | null;
  /** سنة بدء المشروع، لعرض نطاق السنوات في سطر الحقوق. */
  readonly startYear: number;
};

export const DEVELOPER: DeveloperInfo = {
  name: "Mohamed Al-Sibrani",
  url: null,
  startYear: 2026,
};
