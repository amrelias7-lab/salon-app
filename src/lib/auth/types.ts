export const USER_ROLES = ["admin", "barber", "client"] as const;

export type UserRole = (typeof USER_ROLES)[number];

export function isUserRole(value: unknown): value is UserRole {
  return typeof value === "string" && (USER_ROLES as readonly string[]).includes(value);
}

/** الحد الأدنى من بيانات profiles اللازم لقرارات الدخول والتوجيه. */
export type AuthProfile = {
  id: string;
  role: UserRole;
  isActive: boolean;
};