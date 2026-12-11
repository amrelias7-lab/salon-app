// src/components/auth/LogoutButton.tsx
import { logoutAction } from "@/lib/auth/actions";

export function LogoutButton() {
  return (
    <form action={logoutAction}>
      <button
        type="submit"
        className="rounded-xl border border-line bg-surface-raised px-4 py-2 text-sm font-medium text-ink hover:bg-brand-soft"
      >
        تسجيل الخروج
      </button>
    </form>
  );
}