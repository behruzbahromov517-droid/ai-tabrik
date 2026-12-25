import { GatewayError } from "@lovable.dev/ai-gateway";
import { editText, renderCard, renderCardWithPhoto, speak, writeCardText, writeGreeting, writeInvitationText, type EditMode } from "./ai.server";
import { DESIGN_CATEGORIES, FORMATS, HELP_TEXT, MENU, MENU_LAYOUT, VOICES, findDesign, type MenuKey } from "./content";
import {
  claimUpdate, countMediaToday, countRows, db, failOn, getAdminRole, getCreation, getDailyLimit, saveCreation, setState,
  startOfTodayIso, touchUser, type BotState, type CreationRow, type TgUserRow,
} from "./db.server";
import { FLOWS, findStep, nextStep, prevStep, type FlowData, type FlowId, type WizardState } from "./flows";
import {
  SUPER_ADMIN_ID, canCreateMedia, canManageAdmins, canUsePremiumItem, fillTemplate, hasActivePremium, parsePremiumCommand,
  resolveAdminRole, type AdminRole,
} from "./rules";
import { downloadTelegramFile, tg, tgUpload, TelegramError } from "./telegram.server";
import { toCyrillic } from "./translit";

type TgFrom = { id: number; first_name?: string; username?: string; is_bot?: boolean };
type TgMessage = {
  message_id: number;
  from?: TgFrom;
  chat: { id: number; type: string };
  text?: string;
  photo?: { file_id: string; file_size?: number }[];
  voice?: { file_id: string; duration: number; file_size?: number };
  audio?: { file_id: string; duration: number; file_size?: number };
  document?: { file_id: string };
};
export type TgUpdate = {
  update_id: number;
  message?: TgMessage;
  callback_query?: { id: string; from: TgFrom; data?: string; message?: TgMessage };
};

type Ctx = { chatId: number; user: TgUserRow; role: AdminRole | null; premium: boolean };
type Button = { text: string; callback_data: string };

const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const MAX_VOICE_BYTES = 5 * 1024 * 1024;
const MEDIA_FLOWS: FlowId[] = ["wedding", "event", "image", "voice_ai"];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const chunk = <T,>(items: T[], size: number): T[][] => {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += size) rows.push(items.slice(i, i + size));
  return rows;
};
const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function send(ctx: Ctx, text: string, keyboard?: Button[][]) {
  return tg("sendMessage", {
    chat_id: ctx.chatId, text, parse_mode: "HTML",
    ...(keyboard ? { reply_markup: { inline_keyboard: keyboard } } : {}),
  });
}

function sendMenu(ctx: Ctx, text: string) {
  return tg("sendMessage", {
    chat_id: ctx.chatId, text, parse_mode: "HTML",
    reply_markup: { keyboard: MENU_LAYOUT.map((row) => row.map((k) => ({ text: MENU[k] }))), resize_keyboard: true },
  });
}

const typing = (ctx: Ctx, action: string) => tg("sendChatAction", { chat_id: ctx.chatId, action }).catch(() => undefined);

// ---------- Ko'p bosqichli jarayon ----------

async function ask(ctx: Ctx, state: WizardState) {
  const flow = FLOWS[state.flow];
  const field = flow.fields[state.step];
  if (!field) return;
  const rows: Button[][] = [];
  if (field.type === "choice" && field.options) {
    const buttons = field.options(state.data).map((o, i) => ({ text: o.label, callback_data: `w:${state.step}:${i}` }));
    rows.push(...chunk(buttons, field.cols ?? 2));
  }
  const nav: Button[] = [];
  if (prevStep(flow, state) !== null) nav.push({ text: "⬅️ Orqaga", callback_data: "w:back" });
  if (field.optional) nav.push({ text: "⏭ O‘tkazib yuborish", callback_data: `w:skip:${state.step}` });
  nav.push({ text: "❌ Bekor qilish", callback_data: "w:cancel" });
  rows.push(nav);
  await send(ctx, `<b>${flow.title}</b>\n\n${field.prompt}`, rows);
}

async function mediaAllowed(ctx: Ctx): Promise<boolean> {
  if (ctx.premium || ctx.role) return true;
  const [used, limit] = await Promise.all([countMediaToday(ctx.user.telegram_id), getDailyLimit()]);
  if (canCreateMedia({ premium: false, admin: false, usedToday: used, dailyLimit: limit })) return true;
  await send(
    ctx,
    `⏳ Bugungi bepul limit tugadi (kuniga ${limit} ta rasm, taklifnoma yoki ovoz).\n\nErtaga yana yaratishingiz mumkin yoki 💎 Premium bilan cheksiz foydalaning.`,
    [[{ text: "💎 Premium haqida", callback_data: "p:info" }]],
  );
  return false;
}

async function startFlow(ctx: Ctx, flowId: FlowId, data: FlowData = {}, fromStep = 0) {
  if (MEDIA_FLOWS.includes(flowId) && !(await mediaAllowed(ctx))) {
    await setState(ctx.user.telegram_id, null);
    return;
  }
  const flow = FLOWS[flowId];
  const step = findStep(flow, fromStep, data, 1);
  if (step === null) return finish(ctx, flowId, data);
  const state: WizardState = { flow: flowId, step, data };
  await setState(ctx.user.telegram_id, state);
  await ask(ctx, state);
}

async function advance(ctx: Ctx, state: WizardState) {
  const flow = FLOWS[state.flow];
  const next = nextStep(flow, state);
  if (next === null) {
    await setState(ctx.user.telegram_id, null);
    return finish(ctx, state.flow, state.data);
  }
  const updated: WizardState = { ...state, step: next };
  await setState(ctx.user.telegram_id, updated);
  await ask(ctx, updated);
}

// ---------- Natijalar ----------

const textKeyboard = (c: CreationRow): Button[][] => [
  [{ text: "🔄 Qayta yaratish", callback_data: `c:re:${c.id}` }, { text: "✂️ Qisqartirish", callback_data: `c:sh:${c.id}` }],
  [{ text: "➕ Kengaytirish", callback_data: `c:ex:${c.id}` }, { text: "📝 Imloni tekshirish", callback_data: `c:fx:${c.id}` }],
  [{ text: "🖼 Rasmga aylantirish", callback_data: `c:im:${c.id}` }, { text: "🎙 Ovozga aylantirish", callback_data: `c:vo:${c.id}` }],
  [{ text: c.is_favorite ? "💔 Sevimlilardan olish" : "⭐ Sevimlilarga", callback_data: `c:fav:${c.id}` }],
];

const mediaKeyboard = (c: CreationRow): Button[][] => {
  const rows: Button[][] = [[
    { text: "🔄 Qayta yaratish", callback_data: `c:re:${c.id}` },
    { text: c.is_favorite ? "💔 Sevimlilardan olish" : "⭐ Sevimlilarga", callback_data: `c:fav:${c.id}` },
  ]];
  if (c.kind === "image" || c.kind === "invitation") rows.push([{ text: "🎨 Boshqa dizayn", callback_data: `c:ds:${c.id}` }]);
  return rows;
};

async function deliverText(ctx: Ctx, text: string, title: string, meta: Record<string, unknown>) {
  const creation = await saveCreation({ telegram_id: ctx.user.telegram_id, kind: "text", title, content: text, meta });
  await send(ctx, esc(text), textKeyboard(creation));
}

async function finishGreeting(ctx: Ctx, flow: "greet" | "love", data: FlowData) {
  await typing(ctx, "typing");
  const params = {
    occasion: data["occasion"] ?? "Bayram",
    recipient: flow === "love" ? "Sevgilim" : (data["recipient"] ?? "Boshqa inson"),
    name: data["name"] ?? "",
    style: flow === "love" ? "Romantik" : (data["style"] ?? "Samimiy"),
  };
  const text = await writeGreeting(params);
  const title = `${params.occasion}${params.name ? ` — ${params.name}` : ""}`;
  await deliverText(ctx, text, title, { flow, data });
}

function designPrompt(data: FlowData) {
  const design = findDesign(data["category"] ?? "", data["design"] ?? "") ?? DESIGN_CATEGORIES[0]?.designs[0];
  const format = FORMATS.find((f) => f.id === data["format"]) ?? FORMATS[0];
  if (!design || !format) throw new Error("Design catalogue is empty");
  return { design, format };
}

async function deliverImage(ctx: Ctx, image: Blob, kind: "image" | "invitation", title: string, caption: string, data: FlowData, flow: FlowId) {
  const sent = await tgUpload<{ photo?: { file_id: string }[] }>(
    "sendPhoto", { chat_id: String(ctx.chatId), caption }, { field: "photo", blob: image, filename: "tabrik.jpg" },
  );
  const fileId = sent.photo?.at(-1)?.file_id ?? null;
  const creation = await saveCreation({ telegram_id: ctx.user.telegram_id, kind, title, content: caption, file_id: fileId, meta: { flow, data } });
  if (ctx.premium || ctx.role) {
    await tgUpload("sendDocument", { chat_id: String(ctx.chatId), caption: "📎 Yuqori sifatli fayl" }, { field: "document", blob: image, filename: "tabrik-ai.jpg" });
  }
  await send(ctx, "Tayyor! Yoqmagan bo‘lsa, qayta yaratishingiz yoki boshqa dizayn tanlashingiz mumkin.", mediaKeyboard(creation));
}

async function finishInvitation(ctx: Ctx, flow: "wedding" | "event", data: FlowData) {
  await send(ctx, "⏳ Taklifnoma tayyorlanmoqda… Bu 20–40 soniya olishi mumkin.");
  await typing(ctx, "upload_photo");
  const { design, format } = designPrompt(data);
  const isWedding = flow === "wedding";
  const eventName = isWedding ? "Nikoh to‘yi" : (data["event"] ?? "Marosim");
  const names = isWedding ? `${data["groom"] ?? ""} & ${data["bride"] ?? ""}` : (data["honoree"] ?? "");
  const invite = data["hosttext"] || (await writeInvitationText({ event: eventName, names, hosts: data["parents"] ?? "" }));
  const cyr = data["script"] === "kirill";
  const t = (s: string) => (cyr ? toCyrillic(s) : s);
  const lines = [
    data["parents"] ? `small line: "${t(data["parents"])}"` : null,
    `invitation text: "${t(invite)}"`,
    `event title: "${t(eventName)}"`,
    `largest, most prominent line (names): "${t(names)}"`,
    `date and time: "${t(data["date"] ?? "")} · ${t(data["time"] ?? "")}"`,
    `venue: "${t(data["venue"] ?? "")}"`,
    `address: "${t(data["address"] ?? "")}"`,
  ].filter((x): x is string => x !== null);
  const prompt =
    `Design a finished, print-quality ${isWedding ? "wedding" : "celebration"} invitation card for an Uzbek event.\n` +
    `Visual style: ${design.prompt}.\n` +
    `Elegant typography, generous margins, all text centred and perfectly legible.\n` +
    `Render exactly these text lines in this order, character-for-character as written ` +
    `(Uzbek language, ${cyr ? "Cyrillic" : "Latin"} script). Do not translate, correct, add or omit any text:\n` +
    lines.map((l, i) => `${i + 1}. ${l}`).join("\n") +
    `\nNo other text, no watermark, no logos, no people, no mock-up background — the card fills the whole image.`;
  const image = await renderCard(prompt, format.size);
  await deliverImage(ctx, image, "invitation", `${eventName}: ${names}`, `💌 ${t(names)} — ${t(eventName)}`, data, flow);
}

async function finishImage(ctx: Ctx, data: FlowData) {
  await send(ctx, "⏳ Rasm tayyorlanmoqda… Bu 20–40 soniya olishi mumkin.");
  await typing(ctx, "upload_photo");
  const { design, format } = designPrompt(data);
  const occasion = data["occasion"] ?? "Bayram";
  const text = data["text"] || (await writeCardText({ occasion, name: data["name"] ?? "" }));
  const base =
    `Visual style: ${design.prompt}.\nElegant typography, generous margins, text perfectly legible.\n` +
    `Render exactly this Uzbek text, character-for-character, do not translate, correct, add or omit anything:\n"${text}"\n` +
    `No other text, no watermark, no logos.`;
  let image: Blob;
  if (data["photo"]) {
    const photo = await downloadTelegramFile(data["photo"]);
    if (photo.size > MAX_PHOTO_BYTES) {
      await send(ctx, "Surat hajmi juda katta. 8 MB dan kichik surat yuboring.");
      return;
    }
    image = await renderCardWithPhoto(
      `Create a finished greeting card (${occasion}) that features the provided photo as the main picture inside a beautiful frame. ` +
        `Keep the people in the photo exactly as they are — do not change faces.\n${base}`,
      format.editSize, new Blob([await photo.arrayBuffer()], { type: "image/jpeg" }),
    );
  } else {
    image = await renderCard(`Design a finished greeting card (${occasion}), no people.\n${base}\nThe card fills the whole image.`, format.size);
  }
  await deliverImage(ctx, image, "image", `${occasion}${data["name"] ? ` — ${data["name"]}` : ""}`, "🖼 Rasmli tabrik", data, "image");
}

async function finishVoiceAi(ctx: Ctx, data: FlowData) {
  await send(ctx, "⏳ Ovoz tayyorlanmoqda…");
  await typing(ctx, "record_voice");
  const voice = VOICES.find((v) => v.id === data["voice"]) ?? VOICES[0];
  const format = data["audio"] === "mp3" ? "mp3" : "ogg";
  const text = (data["text"] ?? "").slice(0, 800);
  const audio = await speak(text, voice.voiceId, format);
  const sent = format === "ogg"
    ? await tgUpload<{ voice?: { file_id: string } }>("sendVoice", { chat_id: String(ctx.chatId) }, { field: "voice", blob: audio, filename: "tabrik.ogg" })
    : await tgUpload<{ audio?: { file_id: string } }>("sendAudio", { chat_id: String(ctx.chatId), title: "Ovozli tabrik", performer: "TABRIK AI" }, { field: "audio", blob: audio, filename: "tabrik.mp3" });
  const fileId = ("voice" in sent ? sent.voice?.file_id : undefined) ?? ("audio" in sent ? sent.audio?.file_id : undefined) ?? null;
  const creation = await saveCreation({ telegram_id: ctx.user.telegram_id, kind: "voice", title: short(text, 40), content: text, file_id: fileId, meta: { flow: "voice_ai", data } });
  await send(ctx, "Tayyor! 🎙", mediaKeyboard(creation));
}

async function finishVoiceOwn(ctx: Ctx, data: FlowData) {
  const caption = `🎉 ${data["name"] ?? ""}, ${data["occasion"] ?? "bayram"} muborak bo‘lsin!`;
  await tg("sendVoice", { chat_id: ctx.chatId, voice: data["voicefile"], caption });
  await saveCreation({ telegram_id: ctx.user.telegram_id, kind: "voice_own", title: caption, file_id: data["voicefile"] ?? null, meta: { flow: "voice_own", data } });
  await send(ctx, "Tayyor! Ovozli tabrikni yaqiningizga ulashing (xabarni bosib, «Ulashish»ni tanlang).");
}

async function finish(ctx: Ctx, flow: FlowId, data: FlowData) {
  if (MEDIA_FLOWS.includes(flow) && !(await mediaAllowed(ctx))) return;
  switch (flow) {
    case "greet":
    case "love":
      return finishGreeting(ctx, flow, data);
    case "wedding":
    case "event":
      return finishInvitation(ctx, flow, data);
    case "image":
      return finishImage(ctx, data);
    case "voice_ai":
      return finishVoiceAi(ctx, data);
    case "voice_own":
      return finishVoiceOwn(ctx, data);
  }
}

// ---------- Menyu bo'limlari ----------

async function showTemplateCategories(ctx: Ctx) {
  const { data, error } = await db.from("templates").select("category").order("category").limit(1000);
  failOn("templates.categories", error);
  const cats = [...new Set((data ?? []).map((r) => r.category))];
  if (cats.length === 0) return send(ctx, "Hozircha shablonlar yo‘q.");
  return send(ctx, "📚 <b>Tayyor shablonlar</b>\n\nKategoriyani tanlang:", chunk(cats.map((c, i) => ({ text: c, callback_data: `t:c:${i}` })), 2));
}

async function templateCategoryByIndex(index: number): Promise<string | null> {
  const { data, error } = await db.from("templates").select("category").order("category").limit(1000);
  failOn("templates.categories", error);
  return [...new Set((data ?? []).map((r) => r.category))][index] ?? null;
}

async function showFavorites(ctx: Ctx) {
  const id = ctx.user.telegram_id;
  const [creations, favTemplates] = await Promise.all([
    db.from("creations").select("id,title,kind").eq("telegram_id", id).eq("is_favorite", true).order("created_at", { ascending: false }).limit(15),
    db.from("favorite_templates").select("template_id, templates(title)").eq("telegram_id", id).order("created_at", { ascending: false }).limit(15),
  ]);
  failOn("favorites.creations", creations.error);
  failOn("favorites.templates", favTemplates.error);
  const icon: Record<string, string> = { text: "✍️", image: "🖼", invitation: "💌", voice: "🎙" };
  const rows: Button[][] = [
    ...(creations.data ?? []).map((c) => [{ text: `${icon[c.kind] ?? "⭐"} ${short(c.title || "Nomsiz", 40)}`, callback_data: `c:show:${c.id}` }]),
    ...(favTemplates.data ?? []).map((f) => [{ text: `📚 ${short(f.templates?.title ?? "Shablon", 40)}`, callback_data: `t:v:${f.template_id}` }]),
  ];
  if (rows.length === 0) return send(ctx, "⭐ Sevimlilar ro‘yxati bo‘sh.\n\nTayyor natija ostidagi «⭐ Sevimlilarga» tugmasini bosing.");
  return send(ctx, "⭐ <b>Sevimlilarim</b>", rows);
}

async function showProfile(ctx: Ctx) {
  const id = ctx.user.telegram_id;
  const count = async (kinds: string[]) => {
    const { count: n, error } = await db.from("creations").select("id", { count: "exact", head: true }).eq("telegram_id", id).in("kind", kinds);
    failOn("profile.count", error);
    return n ?? 0;
  };
  const [texts, images, invitations, voices, favs] = await Promise.all([
    count(["text"]), count(["image"]), count(["invitation"]), count(["voice", "voice_own"]),
    db.from("creations").select("id", { count: "exact", head: true }).eq("telegram_id", id).eq("is_favorite", true),
  ]);
  const { data: payments, error } = await db.from("payments").select("amount,currency,status,created_at").eq("telegram_id", id).order("created_at", { ascending: false }).limit(5);
  failOn("profile.payments", error);
  const premiumLine = ctx.premium
    ? `💎 Premium: faol${ctx.user.premium_until ? ` (${new Date(ctx.user.premium_until).toLocaleDateString("ru-RU")} gacha)` : ""}`
    : "💎 Premium: yo‘q";
  const paymentLines = (payments ?? []).length
    ? (payments ?? []).map((p) => `• ${new Date(p.created_at).toLocaleDateString("ru-RU")} — ${p.amount} ${p.currency}`).join("\n")
    : "hali yo‘q";
  await send(
    ctx,
    `👤 <b>Mening profilim</b>\n\nIsm: ${esc(ctx.user.first_name || "—")}\nTelegram ID: <code>${id}</code>\n${premiumLine}\n\n` +
      `✍️ Tabriklar: ${texts}\n🖼 Rasmli tabriklar: ${images}\n💌 Taklifnomalar: ${invitations}\n🎙 Ovozli tabriklar: ${voices}\n⭐ Sevimlilar: ${favs.count ?? 0}\n\n` +
      `💳 Xaridlar tarixi:\n${paymentLines}`,
  );
}

async function showPremium(ctx: Ctx) {
  const limit = await getDailyLimit();
  await send(
    ctx,
    `💎 <b>Premium xizmatlar</b>\n\nBepul: matnli tabriklar cheksiz, kuniga ${limit} ta rasm, taklifnoma yoki ovoz.\n\n` +
      `Premium bilan:\n• 💎 belgili barcha dizaynlar va shablonlar\n• Cheksiz rasm, taklifnoma va ovoz\n• Yuqori sifatli fayl ko‘rinishida yuklab olish\n\n` +
      `Holatingiz: ${ctx.premium ? "✅ Premium faol" : "bepul"}\n\n` +
      `Onlayn to‘lov hali ulanmagan. Premium olish uchun so‘rov yuboring — admin siz bilan bog‘lanadi va to‘lov tasdiqlangach Premiumni yoqadi.`,
    ctx.premium ? undefined : [[{ text: "📨 Premium so‘rovini yuborish", callback_data: "p:req" }]],
  );
}

async function openMenu(ctx: Ctx, key: MenuKey) {
  await setState(ctx.user.telegram_id, null);
  switch (key) {
    case "greet":
    case "text":
      return startFlow(ctx, "greet");
    case "love":
      return startFlow(ctx, "love");
    case "wedding":
      return startFlow(ctx, "wedding");
    case "event":
      return startFlow(ctx, "event");
    case "image":
      return startFlow(ctx, "image");
    case "voice":
      return send(ctx, "🎙 <b>Ovozli tabrik</b>\n\nQanday usulda tayyorlaymiz?", [
        [{ text: "🎤 O‘z ovozim bilan", callback_data: "v:own" }],
        [{ text: "🤖 Sun’iy intellekt ovozi", callback_data: "v:ai" }],
      ]);
    case "video":
      return send(ctx, "🎬 <b>Video tabrik</b>\n\nBu bo‘lim hali ishga tushirilmagan. Hozircha 🖼 rasmli yoki 🎙 ovozli tabrik yaratishingiz mumkin.");
    case "templates":
      return showTemplateCategories(ctx);
    case "favorites":
      return showFavorites(ctx);
    case "profile":
      return showProfile(ctx);
    case "premium":
      return showPremium(ctx);
    case "help":
      return send(ctx, HELP_TEXT);
  }
}

// ---------- Admin panel ----------

function adminKeyboard(role: AdminRole): Button[][] {
  const rows: Button[][] = [
    [{ text: "📊 Statistika", callback_data: "a:stats" }],
    [{ text: "📣 Xabar yuborish", callback_data: "a:bc" }, { text: "💎 Premium", callback_data: "a:prem" }],
    [{ text: "📚 Shablonlar", callback_data: "a:tpl" }, { text: "💳 To‘lovlar", callback_data: "a:pay" }],
    [{ text: "⚙️ Sozlamalar", callback_data: "a:set" }],
  ];
  if (canManageAdmins(role)) rows.push([{ text: "👮 Adminlar", callback_data: "a:adm" }]);
  return rows;
}

const showAdmin = (ctx: Ctx, role: AdminRole) =>
  send(ctx, `🛠 <b>Admin panel</b>\n\nRolingiz: ${role === "super_admin" ? "Super admin" : "Admin"}`, adminKeyboard(role));

async function adminStats(ctx: Ctx) {
  const day = startOfTodayIso();
  const week = new Date(Date.now() - 7 * 86400_000).toISOString();
  const last24 = new Date(Date.now() - 86400_000).toISOString();
  const [total, today, week7, active24, active7] = await Promise.all([
    countRows("tg_users"), countRows("tg_users", { column: "created_at", gte: day }), countRows("tg_users", { column: "created_at", gte: week }),
    countRows("tg_users", { column: "last_active_at", gte: last24 }), countRows("tg_users", { column: "last_active_at", gte: week }),
  ]);
  const [premium, creations, creationsToday, templates] = await Promise.all([
    countRows("tg_users", { column: "is_premium", eq: true }), countRows("creations"),
    countRows("creations", { column: "created_at", gte: day }), countRows("templates"),
  ]);
  const kinds: [string, string][] = [["text", "✍️ Matn"], ["image", "🖼 Rasm"], ["invitation", "💌 Taklifnoma"], ["voice", "🎙 Ovoz"]];
  const perKind = await Promise.all(kinds.map(([k]) => countRows("creations", { column: "kind", eq: k })));
  await send(
    ctx,
    `📊 <b>Statistika</b>\n\n👥 Jami foydalanuvchilar: ${total}\n🆕 Bugun qo‘shilgan: ${today}\n🆕 7 kunda qo‘shilgan: ${week7}\n` +
      `🟢 24 soatda faol: ${active24}\n🟢 7 kunda faol: ${active7}\n💎 Premium: ${premium}\n\n` +
      `🎨 Jami yaratilgan: ${creations} (bugun: ${creationsToday})\n${kinds.map(([, label], i) => `${label}: ${perKind[i] ?? 0}`).join("\n")}\n\n📚 Shablonlar: ${templates}`,
    [[{ text: "⬅️ Admin panel", callback_data: "a:home" }]],
  );
}

async function adminCallback(ctx: Ctx, role: AdminRole, action: string, arg: string | undefined) {
  const uid = ctx.user.telegram_id;
  const back: Button[] = [{ text: "⬅️ Admin panel", callback_data: "a:home" }];
  switch (action) {
    case "home":
      await setState(uid, null);
      return showAdmin(ctx, role);
    case "stats":
      return adminStats(ctx);
    case "bc":
      await setState(uid, { flow: "admin", action: "bc" });
      return send(ctx, "📣 Barcha foydalanuvchilarga yuboriladigan xabarni yuboring (matn, rasm yoki video).", [back]);
    case "prem": {
      const { data, error } = await db.from("tg_users").select("telegram_id,first_name,premium_until").eq("is_premium", true).order("premium_until", { ascending: false }).limit(20);
      failOn("admin.premium", error);
      const list = (data ?? []).map((u) => `• <code>${u.telegram_id}</code> ${esc(u.first_name)}${u.premium_until ? ` — ${new Date(u.premium_until).toLocaleDateString("ru-RU")} gacha` : ""}`).join("\n") || "hozircha yo‘q";
      await setState(uid, { flow: "admin", action: "prem" });
      return send(ctx, `💎 <b>Premium foydalanuvchilar</b>\n${list}\n\nPremium berish uchun yozing:\n<code>ID kun summa</code>\nMasalan: <code>123456789 30 25000</code>\n\nBekor qilish: <code>ID 0</code>\nSumma — tasdiqlangan to‘lov miqdori (ixtiyoriy).`, [back]);
    }
    case "pay": {
      const { data, error } = await db.from("payments").select("telegram_id,amount,currency,status,created_at").order("created_at", { ascending: false }).limit(20);
      failOn("admin.payments", error);
      const list = (data ?? []).map((p) => `• ${new Date(p.created_at).toLocaleDateString("ru-RU")} — <code>${p.telegram_id}</code> — ${p.amount} ${p.currency} (${p.status})`).join("\n") || "hozircha to‘lovlar yo‘q";
      return send(ctx, `💳 <b>So‘nggi to‘lovlar</b>\n${list}\n\nOnlayn to‘lov ulanmagan: to‘lovlar Premium berishda kiritilgan summa bo‘yicha yoziladi.`, [back]);
    }
    case "set": {
      const limit = await getDailyLimit();
      await setState(uid, { flow: "admin", action: "limit" });
      return send(ctx, `⚙️ <b>Sozlamalar</b>\n\nKunlik bepul limit: ${limit} ta (rasm, taklifnoma, ovoz).\n\nYangi limitni raqam bilan yuboring (0–100).`, [back]);
    }
    case "tpl":
      return send(ctx, "📚 <b>Shablonlar</b>", [
        [{ text: "➕ Shablon qo‘shish", callback_data: "a:tadd" }, { text: "🗑 Shablon o‘chirish", callback_data: "a:tdel" }], back,
      ]);
    case "tadd":
      await setState(uid, { flow: "admin", action: "tadd" });
      return send(ctx, "Yangi shablonni shu ko‘rinishda yuboring:\n\n<code>Kategoriya | Sarlavha | Matn</code>\n\nIsm o‘rniga <code>{ism}</code> yozing. Premium shablon uchun oxiriga <code>| premium</code> qo‘shing.\nYangi kategoriya nomi yozilsa, u avtomatik yaratiladi.", [back]);
    case "tdel": {
      const { data, error } = await db.from("templates").select("id,title,category").order("created_at", { ascending: false }).limit(40);
      failOn("admin.templates", error);
      return send(ctx, "O‘chiriladigan shablonni tanlang:", [
        ...(data ?? []).map((t) => [{ text: `🗑 ${short(`${t.category}: ${t.title}`, 45)}`, callback_data: `a:td:${t.id}` }]), back,
      ]);
    }
    case "td": {
      if (!arg) return;
      const { error } = await db.from("templates").delete().eq("id", arg);
      failOn("admin.templateDelete", error);
      return send(ctx, "✅ Shablon o‘chirildi.", [back]);
    }
    case "adm": {
      if (!canManageAdmins(role)) return send(ctx, "Bu bo‘lim faqat super admin uchun.");
      const { data, error } = await db.from("tg_admins").select("telegram_id,role").order("created_at");
      failOn("admin.admins", error);
      const rows: Button[][] = (data ?? []).filter((a) => a.telegram_id !== SUPER_ADMIN_ID).map((a) => [{ text: `🗑 ${a.telegram_id}`, callback_data: `a:ad:${a.telegram_id}` }]);
      await setState(uid, { flow: "admin", action: "aadd" });
      return send(ctx, `👮 <b>Adminlar</b>\n\n👑 <code>${SUPER_ADMIN_ID}</code> — super admin\n${(data ?? []).filter((a) => a.telegram_id !== SUPER_ADMIN_ID).map((a) => `• <code>${a.telegram_id}</code> — admin`).join("\n")}\n\nYangi admin qo‘shish uchun uning Telegram ID raqamini yuboring.`, [...rows, back]);
    }
    case "ad": {
      if (!canManageAdmins(role) || !arg || Number(arg) === SUPER_ADMIN_ID) return;
      const { error } = await db.from("tg_admins").delete().eq("telegram_id", Number(arg));
      failOn("admin.adminDelete", error);
      return send(ctx, "✅ Admin olib tashlandi.", [back]);
    }
  }
  return undefined;
}

async function broadcast(ctx: Ctx, message: TgMessage) {
  await send(ctx, "📣 Yuborilmoqda…");
  let sent = 0, failed = 0, after = 0;
  for (;;) {
    const { data, error } = await db.from("tg_users").select("telegram_id").eq("is_blocked", false).gt("telegram_id", after).order("telegram_id").limit(500);
    failOn("broadcast.users", error);
    const page = data ?? [];
    if (page.length === 0) break;
    for (const group of chunk(page, 5)) {
      const results = await Promise.allSettled(group.map((u) => tg("copyMessage", { chat_id: u.telegram_id, from_chat_id: ctx.chatId, message_id: message.message_id })));
      for (const r of results) r.status === "fulfilled" ? sent++ : failed++;
    }
    after = page.at(-1)?.telegram_id ?? after;
    if (page.length < 500) break;
  }
  await send(ctx, `✅ Yuborildi: ${sent}\n❌ Yetib bormadi: ${failed}`, [[{ text: "⬅️ Admin panel", callback_data: "a:home" }]]);
}

async function adminInput(ctx: Ctx, role: AdminRole, action: string, message: TgMessage) {
  const uid = ctx.user.telegram_id;
  const text = (message.text ?? "").trim();
  const back: Button[][] = [[{ text: "⬅️ Admin panel", callback_data: "a:home" }]];
  if (action === "bc") {
    await setState(uid, null);
    return broadcast(ctx, message);
  }
  if (action === "prem") {
    const cmd = parsePremiumCommand(text);
    if (!cmd) return send(ctx, "Noto‘g‘ri format. Masalan: <code>123456789 30 25000</code>", back);
    const { data: target, error } = await db.from("tg_users").select("telegram_id").eq("telegram_id", cmd.telegramId).maybeSingle();
    failOn("admin.premTarget", error);
    if (!target) return send(ctx, "Bu ID bilan foydalanuvchi topilmadi. U avval botga /start bosishi kerak.", back);
    const until = cmd.days > 0 ? new Date(Date.now() + cmd.days * 86400_000).toISOString() : null;
    const { error: updateError } = await db.from("tg_users").update({ is_premium: cmd.days > 0, premium_until: until }).eq("telegram_id", cmd.telegramId);
    failOn("admin.premUpdate", updateError);
    if (cmd.days > 0 && cmd.amount !== null) {
      const { error: payError } = await db.from("payments").insert({ telegram_id: cmd.telegramId, amount: cmd.amount, status: "confirmed", note: `Admin ${uid} tasdiqladi, ${cmd.days} kun` });
      failOn("admin.payment", payError);
    }
    await tg("sendMessage", { chat_id: cmd.telegramId, text: cmd.days > 0 ? `💎 Sizga ${cmd.days} kunlik Premium yoqildi. Rahmat!` : "Premium obunangiz to‘xtatildi." }).catch(() => undefined);
    return send(ctx, cmd.days > 0 ? `✅ ${cmd.telegramId} ga ${cmd.days} kunlik Premium berildi.` : `✅ ${cmd.telegramId} Premiumi bekor qilindi.`, back);
  }
  if (action === "limit") {
    if (!/^\d{1,3}$/.test(text) || Number(text) > 100) return send(ctx, "0 dan 100 gacha raqam yuboring.", back);
    const { error } = await db.from("bot_settings").upsert({ key: "free_daily_limit", value: Number(text) });
    failOn("admin.limit", error);
    await setState(uid, null);
    return send(ctx, `✅ Kunlik bepul limit: ${text} ta.`, back);
  }
  if (action === "tadd") {
    const parts = text.split("|").map((p) => p.trim());
    const [category, title, body, flag] = parts;
    if (!category || !title || !body || category.length > 40 || title.length > 80 || body.length > 1500) {
      return send(ctx, "Noto‘g‘ri format. Namuna:\n<code>Tug‘ilgan kun | Akaga | Aziz {ism}, tug‘ilgan kuningiz muborak!</code>", back);
    }
    const { error } = await db.from("templates").insert({ category, title, body, is_premium: flag?.toLowerCase() === "premium" });
    failOn("admin.templateAdd", error);
    return send(ctx, "✅ Shablon qo‘shildi. Yana qo‘shish uchun keyingisini yuboring.", back);
  }
  if (action === "aadd") {
    if (!canManageAdmins(role)) return;
    if (!/^\d{4,15}$/.test(text)) return send(ctx, "Telegram ID faqat raqamlardan iborat bo‘ladi.", back);
    const { error } = await db.from("tg_admins").upsert({ telegram_id: Number(text), role: "admin" });
    failOn("admin.adminAdd", error);
    return send(ctx, `✅ ${text} admin qilib tayinlandi.`, back);
  }
  return undefined;
}

// ---------- Tugmalar ----------

async function creationCallback(ctx: Ctx, action: string, id: string) {
  const creation = await getCreation(id, ctx.user.telegram_id);
  if (!creation) return send(ctx, "Bu natija topilmadi.");
  const meta = (creation.meta ?? {}) as { flow?: FlowId; data?: FlowData };
  const data = meta.data ?? {};
  switch (action) {
    case "fav": {
      const { error } = await db.from("creations").update({ is_favorite: !creation.is_favorite }).eq("id", creation.id);
      failOn("creation.fav", error);
      return send(ctx, creation.is_favorite ? "Sevimlilardan olib tashlandi." : "⭐ Sevimlilarga qo‘shildi.");
    }
    case "re":
      if (!meta.flow) return send(ctx, "Bu natijani qayta yaratib bo‘lmaydi.");
      return finish(ctx, meta.flow, data);
    case "sh":
    case "ex":
    case "fx": {
      if (!creation.content) return;
      await typing(ctx, "typing");
      const mode: EditMode = action === "sh" ? "shorten" : action === "ex" ? "expand" : "fix";
      return deliverText(ctx, await editText(creation.content, mode), creation.title, creation.meta as Record<string, unknown>);
    }
    case "im":
      return startFlow(ctx, "image", { text: short(creation.content ?? "", 400), prefilled: "1" });
    case "vo":
      return startFlow(ctx, "voice_ai", { text: (creation.content ?? "").slice(0, 800), prefilled: "1" });
    case "ds": {
      if (meta.flow !== "wedding" && meta.flow !== "event" && meta.flow !== "image") return;
      const step = FLOWS[meta.flow].fields.findIndex((f) => f.key === "category");
      const { category: _c, design: _d, ...rest } = data;
      return startFlow(ctx, meta.flow, rest, step);
    }
    case "show": {
      if (creation.kind === "text") return send(ctx, esc(creation.content ?? ""), textKeyboard(creation));
      if (!creation.file_id) return send(ctx, "Fayl topilmadi.");
      if (creation.kind === "voice") {
        const method = data["audio"] === "mp3" ? "sendAudio" : "sendVoice";
        await tg(method, { chat_id: ctx.chatId, [method === "sendAudio" ? "audio" : "voice"]: creation.file_id });
      } else {
        await tg("sendPhoto", { chat_id: ctx.chatId, photo: creation.file_id, caption: creation.content ?? "" });
      }
      return send(ctx, esc(creation.title), mediaKeyboard(creation));
    }
  }
  return undefined;
}

async function templateCallback(ctx: Ctx, action: string, arg: string) {
  const uid = ctx.user.telegram_id;
  if (action === "cats") return showTemplateCategories(ctx);
  if (action === "c") {
    const category = await templateCategoryByIndex(Number(arg));
    if (!category) return showTemplateCategories(ctx);
    const { data, error } = await db.from("templates").select("id,title,is_premium").eq("category", category).order("created_at").limit(50);
    failOn("templates.list", error);
    return send(ctx, `📚 <b>${esc(category)}</b>`, [
      ...(data ?? []).map((t) => [{ text: `${t.is_premium ? "💎 " : ""}${short(t.title, 45)}`, callback_data: `t:v:${t.id}` }]),
      [{ text: "⬅️ Kategoriyalar", callback_data: "t:cats" }],
    ]);
  }
  const { data: tpl, error } = await db.from("templates").select("*").eq("id", arg).maybeSingle();
  failOn("templates.get", error);
  if (!tpl) return send(ctx, "Shablon topilmadi.");
  if (!canUsePremiumItem(tpl.is_premium, ctx.premium, ctx.role !== null)) {
    return send(ctx, "💎 Bu Premium shablon.", [[{ text: "💎 Premium haqida", callback_data: "p:info" }]]);
  }
  if (action === "v") {
    return send(ctx, `<b>${esc(tpl.title)}</b>\n\n${esc(fillTemplate(tpl.body, "…"))}`, [
      [{ text: "✍️ Ism qo‘yib ishlatish", callback_data: `t:u:${tpl.id}` }],
      [{ text: "⭐ Sevimli shablonlarga", callback_data: `t:f:${tpl.id}` }],
      [{ text: "⬅️ Kategoriyalar", callback_data: "t:cats" }],
    ]);
  }
  if (action === "f") {
    const { data: existing, error: favError } = await db.from("favorite_templates").select("template_id").eq("telegram_id", uid).eq("template_id", tpl.id).maybeSingle();
    failOn("templates.fav", favError);
    const result = existing
      ? await db.from("favorite_templates").delete().eq("telegram_id", uid).eq("template_id", tpl.id)
      : await db.from("favorite_templates").insert({ telegram_id: uid, template_id: tpl.id });
    failOn("templates.favToggle", result.error);
    return send(ctx, existing ? "Sevimlilardan olib tashlandi." : "⭐ Sevimli shablonlarga qo‘shildi.");
  }
  if (action === "u") {
    await setState(uid, { flow: "tpl", templateId: tpl.id });
    return send(ctx, "Tabriklanuvchining ismini yozing:", [[{ text: "❌ Bekor qilish", callback_data: "w:cancel" }]]);
  }
  return undefined;
}

async function wizardCallback(ctx: Ctx, state: BotState | null, parts: string[], messageId: number | undefined) {
  const uid = ctx.user.telegram_id;
  if (parts[1] === "cancel") {
    await setState(uid, null);
    return sendMenu(ctx, "Bekor qilindi. Bosh menyudan bo‘lim tanlang.");
  }
  if (!state || !(state.flow in FLOWS)) return send(ctx, "Bu jarayon tugagan. Menyudan qaytadan boshlang.");
  const wizard = state as WizardState;
  const flow = FLOWS[wizard.flow];
  if (parts[1] === "back") {
    const prev = prevStep(flow, wizard);
    if (prev === null) return;
    const updated: WizardState = { ...wizard, step: prev };
    await setState(uid, updated);
    return ask(ctx, updated);
  }
  const step = Number(parts[1] === "skip" ? parts[2] : parts[1]);
  const field = flow.fields[wizard.step];
  if (step !== wizard.step || !field) return send(ctx, "Bu tugma eskirgan. Oxirgi savolga javob bering.");
  if (parts[1] === "skip") {
    if (!field.optional) return;
    const { [field.key]: _removed, ...rest } = wizard.data;
    return advance(ctx, { ...wizard, data: rest });
  }
  const option = field.options?.(wizard.data)[Number(parts[2])];
  if (!option) return;
  if (!canUsePremiumItem(option.premium === true, ctx.premium, ctx.role !== null)) {
    return send(ctx, "💎 Bu dizayn faqat Premium foydalanuvchilar uchun. Boshqasini tanlang yoki Premium oling.", [[{ text: "💎 Premium haqida", callback_data: "p:info" }]]);
  }
  if (messageId) {
    await tg("editMessageText", {
      chat_id: ctx.chatId, message_id: messageId, parse_mode: "HTML",
      text: `<b>${flow.title}</b>\n\n${field.prompt}\n\n✅ ${esc(option.label)}`,
    }).catch(() => undefined);
  }
  return advance(ctx, { ...wizard, data: { ...wizard.data, [field.key]: option.value } });
}

async function onCallback(ctx: Ctx, data: string, state: BotState | null, messageId: number | undefined) {
  const parts = data.split(":");
  const [scope, action, arg] = parts;
  if (scope === "w") return wizardCallback(ctx, state, parts, messageId);
  if (scope === "c" && action && arg) return creationCallback(ctx, action, arg);
  if (scope === "t" && action) return templateCallback(ctx, action, arg ?? "");
  if (scope === "v") return startFlow(ctx, action === "own" ? "voice_own" : "voice_ai");
  if (scope === "p" && action === "info") return showPremium(ctx);
  if (scope === "p" && action === "req") {
    const { data: admins, error } = await db.from("tg_admins").select("telegram_id");
    failOn("premium.admins", error);
    const uid = ctx.user.telegram_id;
    const who = `${esc(ctx.user.first_name)}${ctx.user.username ? ` (@${esc(ctx.user.username)})` : ""}`;
    await Promise.allSettled((admins ?? []).slice(0, 5).map((a) =>
      tg("sendMessage", { chat_id: a.telegram_id, parse_mode: "HTML", text: `💎 Premium so‘rovi\n\n${who}\nID: <code>${uid}</code>\n\nTo‘lov tasdiqlangach: /admin → 💎 Premium → <code>${uid} 30 summa</code>` }),
    ));
    return send(ctx, "✅ So‘rovingiz adminga yuborildi. Tez orada siz bilan bog‘lanishadi.");
  }
  if (scope === "a" && action) {
    // Admin huquqi har bir bosishda Telegram ID bo'yicha qayta tekshiriladi.
    if (!ctx.role) return send(ctx, "Bu bo‘lim faqat adminlar uchun.");
    return adminCallback(ctx, ctx.role, action, arg);
  }
  return undefined;
}

// ---------- Xabarlar ----------

async function wizardInput(ctx: Ctx, state: WizardState, message: TgMessage) {
  const flow = FLOWS[state.flow];
  const field = flow.fields[state.step];
  if (!field) return setState(ctx.user.telegram_id, null);
  let value: string | undefined;
  if (field.type === "choice") return send(ctx, "Iltimos, yuqoridagi tugmalardan birini tanlang.");
  if (field.type === "text") {
    const text = message.text?.trim();
    if (!text) return send(ctx, "Iltimos, matn yuboring.");
    const max = field.max ?? 200;
    if (text.length > max) return send(ctx, `Matn juda uzun. ${max} belgidan oshmasin.`);
    value = text;
  } else if (field.type === "photo") {
    const photo = message.photo?.at(-1);
    if (!photo) return send(ctx, "Iltimos, suratni rasm sifatida yuboring (fayl emas). Faqat JPG yoki PNG surat qabul qilinadi.");
    if ((photo.file_size ?? 0) > MAX_PHOTO_BYTES) return send(ctx, "Surat hajmi juda katta. 8 MB dan kichik surat yuboring.");
    value = photo.file_id;
  } else {
    const voice = message.voice;
    if (!voice) return send(ctx, "Iltimos, ovozli xabar yuboring (mikrofon tugmasini bosib turing).");
    if (voice.duration > 120 || (voice.file_size ?? 0) > MAX_VOICE_BYTES) return send(ctx, "Ovozli xabar 2 daqiqadan oshmasin.");
    value = voice.file_id;
  }
  return advance(ctx, { ...state, data: { ...state.data, [field.key]: value } });
}

async function onMessage(ctx: Ctx, message: TgMessage, state: BotState | null, isNew: boolean) {
  const uid = ctx.user.telegram_id;
  const text = message.text?.trim() ?? "";
  if (text.startsWith("/start") || isNew) {
    await setState(uid, null);
    return sendMenu(ctx, `Assalomu alaykum, ${esc(ctx.user.first_name || "aziz foydalanuvchi")}! 🎉\n\n<b>TABRIK AI</b> ga xush kelibsiz. Men yaqinlaringiz uchun tabriklar, rasmli va ovozli tabriklar hamda to‘y va boshqa marosimlarga taklifnomalar tayyorlab beraman.\n\nQuyidagi menyudan bo‘limni tanlang 👇`);
  }
  if (text === "/cancel") {
    await setState(uid, null);
    return sendMenu(ctx, "Bekor qilindi. Bosh menyudan bo‘lim tanlang.");
  }
  if (text === "/help") return send(ctx, HELP_TEXT);
  if (text === "/admin") {
    if (!ctx.role) return send(ctx, "Bu buyruq faqat adminlar uchun.");
    await setState(uid, null);
    return showAdmin(ctx, ctx.role);
  }
  const menuKey = (Object.keys(MENU) as MenuKey[]).find((k) => MENU[k] === text);
  if (menuKey) return openMenu(ctx, menuKey);

  if (state?.flow === "admin") {
    if (!ctx.role) return setState(uid, null);
    return adminInput(ctx, ctx.role, state.action, message);
  }
  if (state?.flow === "tpl") {
    if (!text || text.length > 60) return send(ctx, "Ismni matn bilan yozing (60 belgigacha).");
    const { data: tpl, error } = await db.from("templates").select("*").eq("id", state.templateId).maybeSingle();
    failOn("templates.use", error);
    await setState(uid, null);
    if (!tpl || !canUsePremiumItem(tpl.is_premium, ctx.premium, ctx.role !== null)) return send(ctx, "Shablon topilmadi.");
    return deliverText(ctx, fillTemplate(tpl.body, text), `${tpl.title} — ${text}`, { template: tpl.id });
  }
  if (state && state.flow in FLOWS) return wizardInput(ctx, state as WizardState, message);
  return sendMenu(ctx, "Bo‘limni pastdagi menyudan tanlang 👇");
}

function friendlyError(error: unknown): string {
  if (error instanceof GatewayError) {
    if (error.httpStatus === 402) return "Sun’iy intellekt xizmati vaqtincha to‘xtatilgan. Keyinroq urinib ko‘ring.";
    if (error.httpStatus === 429) return "Hozir so‘rovlar juda ko‘p. Bir daqiqadan so‘ng qayta urinib ko‘ring.";
    if (error.remote?.code === "content_filter" || error.httpStatus === 400) return "Bu matn yoki surat bilan natija tayyorlab bo‘lmadi. Boshqacha yozib ko‘ring.";
  }
  return "Kechirasiz, xatolik yuz berdi. Iltimos, qayta urinib ko‘ring.";
}

export async function handleUpdate(update: TgUpdate): Promise<void> {
  const message = update.message ?? update.callback_query?.message;
  const from = update.callback_query?.from ?? update.message?.from;
  if (!message || !from || from.is_bot || message.chat.type !== "private") return;
  if (!(await claimUpdate(update.update_id))) return;

  if (update.callback_query) await tg("answerCallbackQuery", { callback_query_id: update.callback_query.id }).catch(() => undefined);

  const { user, isNew } = await touchUser(from);
  if (user.is_blocked) return;
  const role = resolveAdminRole(user.telegram_id, await getAdminRole(user.telegram_id));
  const ctx: Ctx = { chatId: message.chat.id, user, role, premium: hasActivePremium(user) };
  const state = (user.state ?? null) as BotState | null;

  try {
    if (update.callback_query) {
      await onCallback(ctx, update.callback_query.data ?? "", state, update.callback_query.message?.message_id);
    } else if (update.message) {
      await onMessage(ctx, update.message, state, isNew);
    }
  } catch (error) {
    if (error instanceof TelegramError && error.status === 403) return; // foydalanuvchi botni bloklagan
    console.error("[bot] update failed:", error instanceof Error ? error.message : error);
    await send(ctx, friendlyError(error)).catch(() => undefined);
  }
}
