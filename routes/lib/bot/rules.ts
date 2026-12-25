// Botning asosiy qoidalari: kim admin, kimga Premium, kunlik limit.

export const SUPER_ADMIN_ID = 8350476303;

export type AdminRole = "super_admin" | "admin";

/** Admin huquqi faqat Telegram ID bo'yicha: ro'yxatda bo'lmagan ID admin emas. */
export function resolveAdminRole(telegramId: number, storedRole: string | null | undefined): AdminRole | null {
  if (telegramId === SUPER_ADMIN_ID) return "super_admin";
  if (storedRole === "admin") return "admin";
  return null;
}

export function canManageAdmins(role: AdminRole | null): boolean {
  return role === "super_admin";
}

export function hasActivePremium(
  user: { is_premium: boolean; premium_until: string | null },
  now: Date = new Date(),
): boolean {
  if (!user.is_premium) return false;
  if (!user.premium_until) return true;
  return new Date(user.premium_until).getTime() > now.getTime();
}

export function canUsePremiumItem(itemIsPremium: boolean, userHasPremium: boolean, isAdmin: boolean): boolean {
  return !itemIsPremium || userHasPremium || isAdmin;
}

/** Bepul foydalanuvchi kuniga cheklangan miqdorda rasm/ovoz yaratadi; Premium va adminlar cheksiz. */
export function canCreateMedia(p: { premium: boolean; admin: boolean; usedToday: number; dailyLimit: number }): boolean {
  if (p.premium || p.admin) return true;
  return p.usedToday < p.dailyLimit;
}

/** Admin kiritgan "ID kun [summa]" satrini o'qiydi. kun = 0 — Premiumni bekor qilish. */
export function parsePremiumCommand(text: string): { telegramId: number; days: number; amount: number | null } | null {
  const parts = text.trim().split(/\s+/);
  if (parts.length < 2 || parts.length > 3) return null;
  const [idRaw, daysRaw, amountRaw] = parts;
  if (!idRaw || !daysRaw || !/^\d{4,15}$/.test(idRaw) || !/^\d{1,4}$/.test(daysRaw)) return null;
  let amount: number | null = null;
  if (amountRaw !== undefined) {
    if (!/^\d{1,12}$/.test(amountRaw)) return null;
    amount = Number(amountRaw);
  }
  return { telegramId: Number(idRaw), days: Number(daysRaw), amount };
}

export function fillTemplate(body: string, name: string): string {
  return body.replaceAll("{ism}", name.trim() || "aziz inson");
}
