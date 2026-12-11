// توليد كلمة مرور مؤقتة عشوائية (للخادم فقط، تعتمد على node:crypto).
// بدون الأحرف الملتبسة (0 O 1 l I) لتسهيل القراءة والإملاء.
import { randomInt } from "node:crypto";

export const TEMP_PASSWORD_LENGTH = 10;

const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOWER = "abcdefghijkmnopqrstuvwxyz";
const DIGITS = "23456789";
const ALL = UPPER + LOWER + DIGITS;

function pick(chars: string): string {
  return chars.charAt(randomInt(chars.length));
}

export function generateTemporaryPassword(): string {
  // حرف واحد على الأقل من كل صنف، ثم يُكمَّل العدد عشوائياً ويُخلط الترتيب.
  const chars: string[] = [pick(UPPER), pick(LOWER), pick(DIGITS)];
  while (chars.length < TEMP_PASSWORD_LENGTH) {
    chars.push(pick(ALL));
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join("");
}