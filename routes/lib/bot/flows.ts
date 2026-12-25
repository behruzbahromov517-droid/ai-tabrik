import {
  DESIGN_CATEGORIES, EVENTS, FORMATS, LOVE_OCCASIONS, OCCASIONS, RECIPIENTS, STYLES, VOICES,
} from "./content";

export type FlowData = Record<string, string>;
export type Option = { label: string; value: string; premium?: boolean };

export type Field = {
  key: string;
  prompt: string;
  type: "choice" | "text" | "photo" | "voice";
  options?: (data: FlowData) => Option[];
  optional?: boolean;
  max?: number;
  cols?: number;
  /** Maydon allaqachon to'ldirilgan bo'lsa (masalan, tayyor matn bilan) so'ralmaydi. */
  skipIf?: (data: FlowData) => boolean;
};

export type FlowId = "greet" | "love" | "wedding" | "event" | "image" | "voice_ai" | "voice_own";
export type Flow = { id: FlowId; title: string; fields: Field[] };

const list = (items: readonly string[]) => () => items.map((x) => ({ label: x, value: x }));

const scriptField: Field = {
  key: "script", prompt: "Qaysi alifboda yozilsin?", type: "choice", cols: 2,
  options: () => [{ label: "Lotin", value: "lotin" }, { label: "Кирилл", value: "kirill" }],
};
const categoryField: Field = {
  key: "category", prompt: "Dizayn uslubini tanlang:", type: "choice", cols: 1,
  options: () => DESIGN_CATEGORIES.map((c) => ({ label: c.label, value: c.id })),
};
const designField: Field = {
  key: "design", prompt: "Dizaynni tanlang (💎 — Premium):", type: "choice", cols: 2,
  options: (data) =>
    (DESIGN_CATEGORIES.find((c) => c.id === data["category"])?.designs ?? []).map((x) => ({
      label: (x.premium ? "💎 " : "") + x.label, value: x.id, premium: x.premium,
    })),
};
const formatField: Field = {
  key: "format", prompt: "Formatni tanlang:", type: "choice", cols: 1,
  options: () => FORMATS.map((f) => ({ label: f.label, value: f.id })),
};
const dateFields: Field[] = [
  { key: "date", prompt: "Sanani yozing.\nMasalan: <i>2026-yil 15-avgust, shanba</i>", type: "text", max: 60 },
  { key: "time", prompt: "Boshlanish vaqtini yozing.\nMasalan: <i>18:00</i>", type: "text", max: 30 },
  { key: "venue", prompt: "Restoran yoki to‘yxona nomini yozing:", type: "text", max: 80 },
  { key: "address", prompt: "Manzilni yozing:", type: "text", max: 120 },
];

export const FLOWS: Record<FlowId, Flow> = {
  greet: {
    id: "greet", title: "🎉 Tabrik yaratish",
    fields: [
      { key: "occasion", prompt: "Qaysi bayram bilan tabriklaymiz?", type: "choice", cols: 2, options: list(OCCASIONS) },
      { key: "recipient", prompt: "Tabrik kim uchun?", type: "choice", cols: 3, options: list(RECIPIENTS) },
      { key: "name", prompt: "Tabriklanuvchining ismini yozing:", type: "text", optional: true, max: 60 },
      { key: "style", prompt: "Tabrik uslubini tanlang:", type: "choice", cols: 2, options: list(STYLES) },
    ],
  },
  love: {
    id: "love", title: "❤️ Sevgiga oid tabrik",
    fields: [
      { key: "occasion", prompt: "Qanday mazmunda bo‘lsin?", type: "choice", cols: 2, options: list(LOVE_OCCASIONS) },
      { key: "name", prompt: "Sevgan insoningizning ismini yozing:", type: "text", optional: true, max: 60 },
    ],
  },
  wedding: {
    id: "wedding", title: "💍 To‘y taklifnomasi",
    fields: [
      { key: "groom", prompt: "Kuyovning ismini yozing:", type: "text", max: 60 },
      { key: "bride", prompt: "Kelinning ismini yozing:", type: "text", max: 60 },
      { key: "parents", prompt: "Ota-onalar ismlarini yozing.\nMasalan: <i>Karimovlar va Aliyevlar oilasi</i>", type: "text", optional: true, max: 120 },
      ...dateFields,
      { key: "hosttext", prompt: "Taklif matnini yozing.\nO‘tkazib yuborsangiz, matnni sun’iy intellekt yozadi.", type: "text", optional: true, max: 300 },
      scriptField, categoryField, designField, formatField,
    ],
  },
  event: {
    id: "event", title: "🎊 Bayram taklifnomasi",
    fields: [
      { key: "event", prompt: "Qaysi marosim uchun?", type: "choice", cols: 2, options: list(EVENTS) },
      { key: "honoree", prompt: "Marosim kimning sharafiga? Ismini yozing:", type: "text", max: 80 },
      { key: "parents", prompt: "Taklif qiluvchilarni yozing.\nMasalan: <i>Karimovlar oilasi</i>", type: "text", optional: true, max: 120 },
      ...dateFields,
      { key: "hosttext", prompt: "Taklif matnini yozing.\nO‘tkazib yuborsangiz, matnni sun’iy intellekt yozadi.", type: "text", optional: true, max: 300 },
      scriptField, categoryField, designField, formatField,
    ],
  },
  image: {
    id: "image", title: "🖼 Rasmli tabrik",
    fields: [
      { key: "occasion", prompt: "Qaysi bayram uchun?", type: "choice", cols: 2, options: list(OCCASIONS), skipIf: (x) => x["prefilled"] === "1" },
      { key: "name", prompt: "Tabriklanuvchining ismini yozing:", type: "text", optional: true, max: 60, skipIf: (x) => x["prefilled"] === "1" },
      { key: "text", prompt: "Rasmdagi tabrik matnini yozing (qisqa bo‘lgani yaxshi).\nO‘tkazib yuborsangiz, matnni sun’iy intellekt yozadi.", type: "text", optional: true, max: 400, skipIf: (x) => x["prefilled"] === "1" },
      categoryField, designField, formatField,
      { key: "photo", prompt: "Suratingizni yuboring — u tabrik rasmiga qo‘shiladi.\nSuratsiz davom etish uchun o‘tkazib yuboring.", type: "photo", optional: true },
    ],
  },
  voice_ai: {
    id: "voice_ai", title: "🎙 Sun’iy intellekt ovozi",
    fields: [
      { key: "text", prompt: "Ovozga aylantiriladigan tabrik matnini yozing (600 belgigacha):", type: "text", max: 600, skipIf: (x) => x["prefilled"] === "1" },
      { key: "voice", prompt: "Ovozni tanlang:", type: "choice", cols: 2, options: () => VOICES.map((v) => ({ label: v.label, value: v.id })) },
      { key: "audio", prompt: "Qaysi formatda yuborilsin?", type: "choice", cols: 2, options: () => [{ label: "🎤 Ovozli xabar (OGG)", value: "ogg" }, { label: "🎵 MP3 fayl", value: "mp3" }] },
    ],
  },
  voice_own: {
    id: "voice_own", title: "🎙 O‘z ovozim bilan",
    fields: [
      { key: "voicefile", prompt: "Tabrigingizni ovozli xabar qilib yuboring (2 daqiqagacha):", type: "voice" },
      { key: "name", prompt: "Kimni tabriklayapsiz? Ismini yozing:", type: "text", max: 60 },
      { key: "occasion", prompt: "Qaysi bayram bilan?", type: "choice", cols: 2, options: list(OCCASIONS) },
    ],
  },
};

export type WizardState = { flow: FlowId; step: number; data: FlowData };

/** Berilgan joydan boshlab, so'ralishi kerak bo'lgan keyingi (yoki oldingi) bosqichni topadi. */
export function findStep(flow: Flow, from: number, data: FlowData, dir: 1 | -1): number | null {
  for (let i = from; i >= 0 && i < flow.fields.length; i += dir) {
    const field = flow.fields[i];
    if (field && !field.skipIf?.(data)) return i;
  }
  return null;
}

export function nextStep(flow: Flow, state: WizardState): number | null {
  return findStep(flow, state.step + 1, state.data, 1);
}

export function prevStep(flow: Flow, state: WizardState): number | null {
  return findStep(flow, state.step - 1, state.data, -1);
}
