-- ============================================================
-- منع تداخل مواعيد الزبون نفسه عند حلاقين مختلفين
-- ملف migration فوق المرحلة 1: لا يعدّل book_appointment ولا القيد appointments_no_overlap
-- ============================================================

create or replace function public.guard_client_appointment_overlap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- الزبون المباشر غير المسجّل (client_id = null) والحالات غير الفعّالة لا تُفحص
  if new.client_id is null or new.status in ('cancelled', 'no_show') then
    return new;
  end if;

  -- تعديل لا يمسّ الزبون ولا الوقت ولا إعادة تفعيل (مثل booked -> arrived)
  -- لا يُفحص، حتى لا تُمنع انتقالات الحالة على حجوزات قديمة متداخلة أصلاً
  if tg_op = 'UPDATE'
     and new.client_id is not distinct from old.client_id
     and new.starts_at = old.starts_at
     and new.ends_at = old.ends_at
     and old.status not in ('cancelled', 'no_show') then
    return new;
  end if;

  -- قفل لكل زبون حتى نهاية العملية: يمنع نجاح حجزين متزامنين للزبون نفسه
  perform pg_advisory_xact_lock(
    hashtextextended('client_appointments:' || new.client_id::text, 0)
  );

  if exists (
    select 1
    from public.appointments a
    where a.client_id = new.client_id
      and a.id <> new.id
      and a.status not in ('cancelled', 'no_show')
      and tstzrange(a.starts_at, a.ends_at, '[)')
          && tstzrange(new.starts_at, new.ends_at, '[)')
  ) then
    raise exception 'client_has_overlapping_appointment';
  end if;

  return new;
end;
$$;

revoke all on function public.guard_client_appointment_overlap()
  from public, anon, authenticated;

drop trigger if exists appointments_client_no_overlap on public.appointments;

create trigger appointments_client_no_overlap
  before insert or update of client_id, starts_at, ends_at, status
  on public.appointments
  for each row
  execute function public.guard_client_appointment_overlap();

-- فهرس لتسريع الفحص
create index if not exists appointments_client_time_idx
  on public.appointments (client_id, starts_at, ends_at)
  where client_id is not null;

-- ============================================================
-- تحقق من وجود الـ Trigger (يجب أن يرجع صفاً واحداً)
-- ============================================================
-- select tgname from pg_trigger
-- where tgrelid = 'public.appointments'::regclass
--   and tgname = 'appointments_client_no_overlap';

-- ============================================================
-- تداخلات قديمة موجودة قبل الإصلاح (الـ Trigger لا يمسّها، فألغِ المكرر يدوياً إن أردت)
-- ============================================================
-- select a.client_id,
--        a.id as appointment_a, a.barber_id as barber_a, a.starts_at as starts_a, a.ends_at as ends_a,
--        b.id as appointment_b, b.barber_id as barber_b, b.starts_at as starts_b, b.ends_at as ends_b
-- from public.appointments a
-- join public.appointments b
--   on a.client_id = b.client_id and a.id < b.id
--  and tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(b.starts_at, b.ends_at, '[)')
-- where a.status not in ('cancelled', 'no_show')
--   and b.status not in ('cancelled', 'no_show')
-- order by a.starts_at;

-- ============================================================
-- للتراجع عن الإصلاح:
-- drop trigger if exists appointments_client_no_overlap on public.appointments;
-- drop function if exists public.guard_client_appointment_overlap();
-- ============================================================