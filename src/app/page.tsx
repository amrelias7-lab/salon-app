import Link from "next/link";
import { Suspense } from "react";
import SalonLogo from "@/components/brand/SalonLogo";
import type { ServiceItem } from "@/lib/admin/services";
import { AUTH_ROUTES } from "@/lib/auth/routes";
import { getBarberInitial, type BookableBarber } from "@/lib/booking/catalog";
import { BOOKING_PATH } from "@/lib/booking/selection";
import { getSalonBranding } from "@/lib/branding.server";
import { loadPublicCatalog } from "@/lib/home/public-catalog.server";

// الروابط تستعمل معاملات /login الموثّقة (portal وmode وnext).
// المسجّل المفعّل الذي يفتح /login يُوجَّه تلقائياً إلى وجهته حسب دوره.
const CLIENT_BOOK_HREF = `${AUTH_ROUTES.login}?${new URLSearchParams({
  portal: "client",
  next: BOOKING_PATH,
}).toString()}`;

const CLIENT_SIGNUP_HREF = `${AUTH_ROUTES.login}?${new URLSearchParams({
  portal: "client",
  mode: "signup",
  next: BOOKING_PATH,
}).toString()}`;

const STAFF_LOGIN_HREF = AUTH_ROUTES.login;

export default function HomePage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <Suspense fallback={<HomeSkeleton />}>
        <HomeContent />
      </Suspense>
    </main>
  );
}

async function HomeContent() {
  const { salonName, logoUrl, currency } = await getSalonBranding();
  const catalog = await loadPublicCatalog(currency);

  return (
    <div className="space-y-10">
      <section className="rounded-2xl border border-line bg-surface-raised p-6 text-center">
        <div className="flex justify-center">
          <SalonLogo logoUrl={logoUrl} salonName={salonName} size="lg" />
        </div>
        <h1 className="mt-4 text-2xl font-bold text-ink">{salonName}</h1>
        <p className="mt-2 text-sm text-muted">
          اختر الخدمة والحلاق والوقت المناسب لك، وأكّد حجزك في دقائق.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href={CLIENT_BOOK_HREF}
            className="rounded-xl bg-brand px-5 py-2.5 text-sm font-medium text-brand-contrast transition-colors hover:bg-brand-strong"
          >
            احجز موعداً
          </Link>
          <Link
            href={CLIENT_SIGNUP_HREF}
            className="rounded-xl border border-line bg-surface-raised px-5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-surface"
          >
            إنشاء حساب جديد
          </Link>
        </div>
      </section>

      <ServicesSection services={catalog.services} />
      <BarbersSection barbers={catalog.barbers} />

      <p className="text-center text-sm text-muted">
        <Link href={STAFF_LOGIN_HREF} className="underline">
          دخول المدير أو الحلاق
        </Link>
      </p>
    </div>
  );
}

function ServicesSection({ services }: { services: ServiceItem[] | null }) {
  return (
    <section aria-labelledby="services-heading">
      <h2 id="services-heading" className="text-lg font-bold text-ink">
        خدماتنا
      </h2>

      {services === null ? (
        <p
          role="alert"
          className="mt-3 rounded-2xl border border-line bg-surface-raised p-4 text-sm text-muted"
        >
          تعذّر تحميل الخدمات الآن. حدّث الصفحة وحاول مرة أخرى.
        </p>
      ) : services.length === 0 ? (
        <p className="mt-3 rounded-2xl border border-line bg-surface-raised p-4 text-sm text-muted">
          لا توجد خدمات متاحة حالياً.
        </p>
      ) : (
        <ul className="mt-3 space-y-3">
          {services.map((service) => (
            <li
              key={service.id}
              className="rounded-2xl border border-line bg-surface-raised p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-bold text-ink">{service.name}</h3>
                <span className="shrink-0 text-sm font-medium text-ink">
                  {service.priceLabel}
                </span>
              </div>
              <p className="mt-1 text-sm text-muted">{service.durationLabel}</p>
              {service.description ? (
                <p className="mt-2 whitespace-pre-line text-sm text-muted">
                  {service.description}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function BarbersSection({ barbers }: { barbers: BookableBarber[] | null }) {
  return (
    <section aria-labelledby="barbers-heading">
      <h2 id="barbers-heading" className="text-lg font-bold text-ink">
        فريقنا
      </h2>

      {barbers === null ? (
        <p
          role="alert"
          className="mt-3 rounded-2xl border border-line bg-surface-raised p-4 text-sm text-muted"
        >
          تعذّر تحميل الحلاقين الآن. حدّث الصفحة وحاول مرة أخرى.
        </p>
      ) : barbers.length === 0 ? (
        <p className="mt-3 rounded-2xl border border-line bg-surface-raised p-4 text-sm text-muted">
          لا يوجد حلاقون متاحون حالياً.
        </p>
      ) : (
        <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {barbers.map((barber) => (
            <li
              key={barber.id}
              className="flex flex-col items-center rounded-2xl border border-line bg-surface-raised p-4 text-center"
            >
              <BarberAvatar barber={barber} />
              <p className="mt-2 text-sm font-medium text-ink">{barber.name}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function BarberAvatar({ barber }: { barber: BookableBarber }) {
  if (barber.avatarUrl) {
    return (
      // وسم <img> عادي عمداً (قرار المشروع، القسم 1-ب): لا next/image.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={barber.avatarUrl}
        alt=""
        loading="lazy"
        className="h-16 w-16 rounded-full object-cover"
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className="flex h-16 w-16 items-center justify-center rounded-full bg-brand text-xl font-bold text-brand-contrast"
    >
      {getBarberInitial(barber.name)}
    </div>
   );
}

function HomeSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-6">
      <div className="h-56 animate-pulse rounded-2xl border border-line bg-surface-raised" />
      <div className="h-24 animate-pulse rounded-2xl border border-line bg-surface-raised" />
      <div className="h-24 animate-pulse rounded-2xl border border-line bg-surface-raised" />
    </div>
  );
}