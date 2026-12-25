// Bot matnlari va tanlov ro'yxatlari (faqat ma'lumot, server kodi yo'q).

export const BOT_USERNAME = "TabriklarProBot";

export const MENU = {
  greet: "🎉 Tabrik yaratish",
  wedding: "💍 To‘y taklifnomasi",
  event: "🎊 Bayram taklifnomasi",
  voice: "🎙 Ovozli tabrik",
  image: "🖼 Rasmli tabrik",
  video: "🎬 Video tabrik",
  text: "✍️ Matnli tabrik",
  love: "❤️ Sevgiga oid tabriklar",
  templates: "📚 Tayyor shablonlar",
  favorites: "⭐ Sevimlilarim",
  profile: "👤 Mening profilim",
  premium: "💎 Premium xizmatlar",
  help: "📞 Yordam",
} as const;

export type MenuKey = keyof typeof MENU;

export const MENU_LAYOUT: MenuKey[][] = [
  ["greet"],
  ["wedding", "event"],
  ["voice", "image"],
  ["video", "text"],
  ["love", "templates"],
  ["favorites", "profile"],
  ["premium", "help"],
];

export const OCCASIONS = [
  "Tug‘ilgan kun", "To‘y", "Nikoh", "Fotiha", "Sunnat to‘yi", "Beshik to‘yi", "Yangi yil",
  "Navro‘z", "Ramazon hayiti", "Qurbon hayiti", "Mustaqillik kuni", "Ustozlar kuni",
  "Onalar kuni", "Sevishganlar kuni", "Bitiruv", "Yubiley", "Yangi uy", "Yangi ish",
  "Farzand tug‘ilishi", "Boshqa bayram",
];

export const RECIPIENTS = [
  "Ota", "Ona", "Aka", "Uka", "Opa", "Singil", "Do‘st", "Sevgilim",
  "Turmush o‘rtog‘im", "Ustoz", "Hamkasb", "Boshqa inson",
];

export const STYLES = [
  "Samimiy", "Romantik", "Hazilomuz", "Rasmiy", "Diniy", "Milliy", "Premium",
  "Ta’sirli va yurakka yetib boradigan",
];

export const LOVE_OCCASIONS = [
  "Sevgi izhori", "Sog‘inch", "Tug‘ilgan kun", "Sevishganlar kuni", "Tanishgan kunimiz",
  "Xayrli tong", "Xayrli tun", "Kechirim so‘rash",
];

export const EVENTS = [
  "Sunnat to‘yi", "Beshik to‘yi", "Nikoh marosimi", "Fotiha marosimi", "Tug‘ilgan kun",
  "Yubiley", "Bitiruv kechasi", "Oilaviy bayram", "Korporativ tadbir", "Xatna to‘yi",
  "Yangi uyga ko‘chish marosimi",
];

export type Design = { id: string; label: string; prompt: string; premium: boolean };
export type DesignCategory = { id: string; label: string; designs: Design[] };

const d = (id: string, label: string, prompt: string, premium = false): Design => ({
  id, label, prompt, premium,
});

export const DESIGN_CATEGORIES: DesignCategory[] = [
  {
    id: "milliy", label: "🇺🇿 Milliy o‘zbekona",
    designs: [
      d("naqsh", "Milliy naqshlar", "traditional Uzbek girih and floral ornaments framing the card, deep blue and turquoise majolica tile motifs with gold details"),
      d("suzani", "Suzani ornamentlari", "Uzbek suzani embroidery style, large round pomegranate and floral medallions in red, burgundy and gold on warm cream fabric texture"),
      d("atlas", "Atlas va adras", "Uzbek ikat (atlas / adras) silk pattern borders in vivid yellow, green, pink and blue, clean ivory centre panel for text"),
      d("islimiy", "Islimiy naqshlar", "fine islimi vegetal arabesque scrollwork in emerald and gold, symmetrical carved wood ganch style frame", true),
      d("zarhal", "Zarhal bezaklar", "luxurious gold-embroidered zardozi ornaments on deep burgundy velvet, shining gold foil lettering", true),
      d("sharqona", "Sharqona me’morchilik", "Samarkand Registan style arches and blue domes silhouette, turquoise tiles, warm sunset gold accents"),
    ],
  },
  {
    id: "zamonaviy", label: "✨ Zamonaviy",
    designs: [
      d("minimal", "Minimalist", "minimalist modern layout, lots of white space, thin black line frame, one delicate botanical sprig"),
      d("elegant", "Elegant", "elegant modern stationery, soft greige background, refined serif typography, subtle gold hairline border"),
      d("luxury", "Luxury", "modern luxury style, marble texture with gold veins, geometric art-deco gold frame", true),
      d("typo", "Modern typography", "bold modern typographic poster composition, oversized names, neutral beige and charcoal palette"),
      d("floral", "Premium floral", "premium watercolor floral arrangement of peonies and eucalyptus around the text, soft blush and sage", true),
      d("white", "Clean white", "clean white embossed paper look, blind-embossed floral relief, minimal silver typography"),
    ],
  },
  {
    id: "premium", label: "💎 Premium",
    designs: [
      d("qora", "Qora va oltin", "matte black background with shining gold foil ornaments and gold lettering", true),
      d("zumrad", "Zumrad va oltin", "deep emerald green velvet background with gold foil frame and gold lettering", true),
      d("krem", "Krem va shampan", "cream and champagne palette, pearl shimmer, soft satin ribbons, rose-gold lettering", true),
      d("oq", "Oq va oltin", "pure white background with fine gold foil ornaments and gold calligraphy", true),
      d("uchd", "3D bezaklar", "3D embossed gold ornaments with realistic depth and soft shadows on ivory paper", true),
      d("ramka", "Nafis ramkalar", "exquisite multi-layered ornate baroque frame in antique gold on ivory background", true),
    ],
  },
  {
    id: "romantik", label: "🌸 Romantik",
    designs: [
      d("gullar", "Gullar", "romantic roses and peonies in soft pink and white surrounding the text"),
      d("yurak", "Yurak shakllari", "delicate heart shapes and ribbons, soft red and blush tones"),
      d("pastel", "Nozik pastel ranglar", "dreamy pastel watercolor wash in lilac, peach and mint, tiny wildflowers"),
      d("yozuv", "Elegant yozuvlar", "romantic hand-lettered calligraphy focus with flourishes, dusty rose background"),
    ],
  },
  {
    id: "islomiy", label: "☪️ Islomiy",
    designs: [
      d("hilol", "Hilol va yulduzlar", "crescent moon and stars in gold on deep navy night sky, subtle lanterns"),
      d("geometrik", "Geometrik naqshlar", "Islamic geometric star pattern borders in teal and gold on ivory"),
      d("masjid", "Masjid silueti", "mosque silhouette with domes and minarets at dawn, soft gold and teal gradient"),
      d("arabesk", "Arabesk bezaklar", "fine arabesque ornaments in gold on emerald background, pointed arch frame", true),
    ],
  },
];

export type Format = { id: string; label: string; size: "1024x1792" | "1024x1024" | "1536x1024"; editSize: "1024x1536" | "1024x1024" | "1536x1024" };

export const FORMATS: Format[] = [
  { id: "vertical", label: "📱 Vertikal (story, 9:16)", size: "1024x1792", editSize: "1024x1536" },
  { id: "square", label: "🟦 Instagram post (1:1)", size: "1024x1024", editSize: "1024x1024" },
  { id: "wide", label: "🖥 Telegram uchun (3:2)", size: "1536x1024", editSize: "1536x1024" },
];

// ElevenLabs litsenziyalangan ovozlari.
export const VOICES = [
  { id: "erkak", label: "👨 Erkak ovozi", voiceId: "gOupLcAkjEnguROwi4oS" },
  { id: "ayol", label: "👩 Ayol ovozi", voiceId: "OZ0L6eISlOejga3XjDFt" },
  { id: "yosh", label: "🧑 Yosh ovoz", voiceId: "ktkP7Nsj67dw2zcplQYt" },
  { id: "katta", label: "👴 Katta yoshdagi ovoz", voiceId: "6WwXjDDEMyNmFG95zycZ" },
] as const;

export function findDesign(categoryId: string, designId: string): Design | undefined {
  return DESIGN_CATEGORIES.find((c) => c.id === categoryId)?.designs.find((x) => x.id === designId);
}

export const HELP_TEXT = `📞 <b>Yordam</b>

TABRIK AI — tabrik va taklifnomalar yaratuvchi bot.

• Kerakli bo‘limni pastdagi menyudan tanlang.
• Bot har bir bosqichda nima qilish kerakligini aytib boradi.
• <b>⬅️ Orqaga</b> — oldingi bosqichga qaytadi.
• <b>❌ Bekor qilish</b> — jarayonni to‘xtatadi.
• /start — bosh menyu.

Tayyor natija ostidagi tugmalar orqali uni qayta yaratish, qisqartirish, rasm yoki ovozga aylantirish va sevimlilarga qo‘shish mumkin.`;
