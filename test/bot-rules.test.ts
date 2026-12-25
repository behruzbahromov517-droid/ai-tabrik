import { describe, expect, it } from "vitest";

import { FLOWS, nextStep, prevStep, type WizardState } from "@/lib/bot/flows";
import {
  SUPER_ADMIN_ID, canCreateMedia, canManageAdmins, canUsePremiumItem, fillTemplate, hasActivePremium,
  parsePremiumCommand, resolveAdminRole,
} from "@/lib/bot/rules";
import { toCyrillic } from "@/lib/bot/translit";

describe("admin huquqlari", () => {
  it("8350476303 doim super admin", () => {
    expect(SUPER_ADMIN_ID).toBe(8350476303);
    expect(resolveAdminRole(8350476303, null)).toBe("super_admin");
  });
  it("ro'yxatda bo'lmagan ID admin emas", () => {
    expect(resolveAdminRole(111222333, null)).toBeNull();
    expect(resolveAdminRole(111222333, "super_admin")).toBeNull();
  });
  it("tayinlangan admin adminlarni boshqara olmaydi", () => {
    const role = resolveAdminRole(111222333, "admin");
    expect(role).toBe("admin");
    expect(canManageAdmins(role)).toBe(false);
    expect(canManageAdmins("super_admin")).toBe(true);
  });
});

describe("premium", () => {
  const now = new Date("2026-12-25T00:00:00Z");
  it("muddati o'tgan Premium faol emas", () => {
    expect(hasActivePremium({ is_premium: true, premium_until: "2026-12-24T00:00:00Z" }, now)).toBe(false);
    expect(hasActivePremium({ is_premium: true, premium_until: "2026-12-26T00:00:00Z" }, now)).toBe(true);
    expect(hasActivePremium({ is_premium: false, premium_until: "2027-01-01T00:00:00Z" }, now)).toBe(false);
  });
  it("Premium dizayn bepul foydalanuvchiga berilmaydi", () => {
    expect(canUsePremiumItem(true, false, false)).toBe(false);
    expect(canUsePremiumItem(true, true, false)).toBe(true);
    expect(canUsePremiumItem(false, false, false)).toBe(true);
  });
  it("bepul foydalanuvchi kunlik limitdan oshmaydi, Premium cheksiz", () => {
    expect(canCreateMedia({ premium: false, admin: false, usedToday: 2, dailyLimit: 3 })).toBe(true);
    expect(canCreateMedia({ premium: false, admin: false, usedToday: 3, dailyLimit: 3 })).toBe(false);
    expect(canCreateMedia({ premium: true, admin: false, usedToday: 50, dailyLimit: 3 })).toBe(true);
  });
  it("admin buyrug'i: ID kun summa", () => {
    expect(parsePremiumCommand("123456789 30 25000")).toEqual({ telegramId: 123456789, days: 30, amount: 25000 });
    expect(parsePremiumCommand("123456789 0")).toEqual({ telegramId: 123456789, days: 0, amount: null });
    expect(parsePremiumCommand("abc 30")).toBeNull();
    expect(parsePremiumCommand("123456789")).toBeNull();
  });
});

describe("bosqichlar", () => {
  it("tayyor matn bilan rasm yaratishda matn savollari so'ralmaydi, orqaga ham qaytmaydi", () => {
    const flow = FLOWS.image;
    const start: WizardState = { flow: "image", step: -1, data: { text: "Tabrik", prefilled: "1" } };
    const first = nextStep(flow, start);
    expect(flow.fields[first ?? -1]?.key).toBe("category");
    expect(prevStep(flow, { ...start, step: first ?? 0 })).toBeNull();
  });
  it("oddiy jarayonda orqaga oldingi savolga qaytadi", () => {
    const state: WizardState = { flow: "wedding", step: 2, data: {} };
    expect(prevStep(FLOWS.wedding, state)).toBe(1);
    expect(nextStep(FLOWS.wedding, state)).toBe(3);
  });
});

describe("matn", () => {
  it("lotindan kirillga", () => {
    expect(toCyrillic("Jasur va Madina")).toBe("Жасур ва Мадина");
    expect(toCyrillic("To‘yxona, Chilonzor")).toBe("Тўйхона, Чилонзор");
    expect(toCyrillic("G'ayrat Shoira")).toBe("Ғайрат Шоира");
  });
  it("shablonga ism qo'yiladi", () => {
    expect(fillTemplate("Aziz {ism}, {ism}!", "Dilnoza")).toBe("Aziz Dilnoza, Dilnoza!");
  });
});
