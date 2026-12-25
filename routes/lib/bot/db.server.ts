import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database, Json } from "@/integrations/supabase/types";
import type { WizardState } from "./flows";

export type TgUserRow = Database["public"]["Tables"]["tg_users"]["Row"];
export type CreationRow = Database["public"]["Tables"]["creations"]["Row"];
export type TemplateRow = Database["public"]["Tables"]["templates"]["Row"];

export type AdminState = { flow: "admin"; action: string };
export type TemplateState = { flow: "tpl"; templateId: string };
export type BotState = WizardState | AdminState | TemplateState;

function fail(context: string, error: { message: string } | null): void {
  if (error) {
    console.error(`[db] ${context}: ${error.message}`);
    throw new Error(`Database error: ${context}`);
  }
}

/** Yangi xabar bo'lsa true; Telegram qayta yuborgan bo'lsa false. */
export async function claimUpdate(updateId: number): Promise<boolean> {
  const { error } = await supabaseAdmin.from("tg_updates").insert({ update_id: updateId });
  if (!error) return true;
  if (error.code === "23505") return false;
  fail("claimUpdate", error);
  return false;
}

export async function touchUser(from: { id: number; first_name?: string; username?: string }): Promise<{ user: TgUserRow; isNew: boolean }> {
  const { data: existing, error } = await supabaseAdmin.from("tg_users").select("*").eq("telegram_id", from.id).maybeSingle();
  fail("touchUser.select", error);
  const fields = { first_name: from.first_name ?? "", username: from.username ?? null, last_active_at: new Date().toISOString() };
  if (existing) {
    const { error: updateError } = await supabaseAdmin.from("tg_users").update(fields).eq("telegram_id", from.id);
    fail("touchUser.update", updateError);
    return { user: { ...existing, ...fields }, isNew: false };
  }
  const { data: created, error: insertError } = await supabaseAdmin.from("tg_users").insert({ telegram_id: from.id, ...fields }).select("*").single();
  fail("touchUser.insert", insertError);
  if (!created) throw new Error("Database error: touchUser.insert returned nothing");
  return { user: created, isNew: true };
}

export async function setState(telegramId: number, state: BotState | null): Promise<void> {
  const { error } = await supabaseAdmin.from("tg_users").update({ state: state as unknown as Json }).eq("telegram_id", telegramId);
  fail("setState", error);
}

export async function getAdminRole(telegramId: number): Promise<string | null> {
  const { data, error } = await supabaseAdmin.from("tg_admins").select("role").eq("telegram_id", telegramId).maybeSingle();
  fail("getAdminRole", error);
  return data?.role ?? null;
}

export async function getDailyLimit(): Promise<number> {
  const { data, error } = await supabaseAdmin.from("bot_settings").select("value").eq("key", "free_daily_limit").maybeSingle();
  fail("getDailyLimit", error);
  const value = Number(data?.value);
  return Number.isFinite(value) && value >= 0 ? value : 3;
}

function startOfTodayIso(): string {
  // Toshkent vaqti (UTC+5) bo'yicha kun boshi.
  const now = new Date(Date.now() + 5 * 3600_000);
  now.setUTCHours(0, 0, 0, 0);
  return new Date(now.getTime() - 5 * 3600_000).toISOString();
}

export async function countMediaToday(telegramId: number): Promise<number> {
  const { count, error } = await supabaseAdmin
    .from("creations").select("id", { count: "exact", head: true })
    .eq("telegram_id", telegramId).in("kind", ["image", "invitation", "voice"]).gte("created_at", startOfTodayIso());
  fail("countMediaToday", error);
  return count ?? 0;
}

export async function saveCreation(row: {
  telegram_id: number; kind: string; title: string; content?: string | null; file_id?: string | null; meta: Record<string, unknown>;
}): Promise<CreationRow> {
  const { data, error } = await supabaseAdmin
    .from("creations")
    .insert({ telegram_id: row.telegram_id, kind: row.kind, title: row.title, content: row.content ?? null, file_id: row.file_id ?? null, meta: row.meta as unknown as NonNullable<Json> })
    .select("*").single();
  fail("saveCreation", error);
  if (!data) throw new Error("Database error: saveCreation returned nothing");
  return data;
}

export async function getCreation(id: string, telegramId: number): Promise<CreationRow | null> {
  const { data, error } = await supabaseAdmin.from("creations").select("*").eq("id", id).eq("telegram_id", telegramId).maybeSingle();
  fail("getCreation", error);
  return data;
}

export async function countRows(
  table: "tg_users" | "creations" | "templates" | "payments",
  filter?: { column: string; gte?: string; eq?: string | boolean | number },
): Promise<number> {
  let query = supabaseAdmin.from(table).select("*", { count: "exact", head: true });
  if (filter?.gte !== undefined) query = query.gte(filter.column, filter.gte);
  if (filter?.eq !== undefined) query = query.eq(filter.column, filter.eq);
  const { count, error } = await query;
  fail(`countRows.${table}`, error);
  return count ?? 0;
}

export { startOfTodayIso, supabaseAdmin as db, fail as failOn };
