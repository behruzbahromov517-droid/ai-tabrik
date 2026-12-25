import { editImage, generateImage, generateSpeech, streamResponse } from "@lovable.dev/ai-gateway";

const WRITER_RULES = `Sen o'zbek tilida tabrik va taklifnoma matnlari yozadigan mohir yozuvchisan.
Qoidalar:
- Faqat o'zbek tilida, lotin alifbosida yoz. o‘ va g‘ harflarida ‘ belgisidan foydalan.
- Grammatika va imlo xatosiz, tabiiy va samimiy bo'lsin. Shablon iboralarni takrorlama.
- Markdown, yulduzcha, sarlavha yoki izoh qo'shma. Faqat tayyor matnning o'zini qaytar.
- Berilgan ismlarni aynan qanday yozilgan bo'lsa shunday ishlat.`;

async function write(input: string): Promise<string> {
  const stream = await streamResponse({
    model: "openai/gpt-6-astra",
    instructions: WRITER_RULES,
    input,
    reasoning: { effort: "low" },
  });
  let out = "";
  for await (const event of stream) {
    if (event.type === "response.output_text.delta") out += event.delta;
  }
  const text = out.trim();
  if (!text) throw new Error("AI returned empty text");
  return text;
}

export function writeGreeting(p: { occasion: string; recipient: string; name: string; style: string }): Promise<string> {
  return write(
    `Tabrik matni yoz.\nBayram yoki mavzu: ${p.occasion}\nKim uchun: ${p.recipient}\n` +
      `Ismi: ${p.name || "ko'rsatilmagan (ismsiz, umumiy murojaat bilan yoz)"}\nUslub: ${p.style}\n` +
      `Hajmi: 50–90 so'z. 1–3 ta mos emoji ishlatish mumkin.`,
  );
}

export function writeCardText(p: { occasion: string; name: string }): Promise<string> {
  return write(
    `Tabrik otkritkasi uchun juda qisqa matn yoz (ko'pi bilan 22 so'z, emojisiz).\n` +
      `Bayram: ${p.occasion}\nIsmi: ${p.name || "ko'rsatilmagan"}`,
  );
}

export function writeInvitationText(p: { event: string; names: string; hosts: string }): Promise<string> {
  return write(
    `Taklifnoma uchun qisqa, nafis taklif matni yoz (ko'pi bilan 28 so'z, emojisiz).\n` +
      `Marosim: ${p.event}\nMarosim egalari: ${p.names}\nTaklif qiluvchilar: ${p.hosts || "ko'rsatilmagan"}\n` +
      `Sana, vaqt va manzilni yozma — ular alohida ko'rsatiladi.`,
  );
}

export type EditMode = "shorten" | "expand" | "fix";

export function editText(text: string, mode: EditMode): Promise<string> {
  const task =
    mode === "shorten"
      ? "Quyidagi matnni ma'nosini saqlagan holda taxminan ikki barobar qisqartir."
      : mode === "expand"
        ? "Quyidagi matnni xuddi shu uslubda, yangi iliq tilaklar qo'shib, taxminan bir yarim barobar kengaytir."
        : "Quyidagi matndagi imlo va grammatik xatolarni tuzat. Mazmun va uslubni o'zgartirma.";
  return write(`${task}\n\nMatn:\n${text}`);
}

type ImageSize = "1024x1792" | "1024x1024" | "1536x1024";
type EditSize = "1024x1536" | "1024x1024" | "1536x1024";

function decodeImage(b64: string | undefined): Blob {
  if (!b64) throw new Error("AI returned no image");
  return new Blob([Buffer.from(b64, "base64")], { type: "image/jpeg" });
}

export async function renderCard(prompt: string, size: ImageSize): Promise<Blob> {
  const result = await generateImage({
    model: "openai/gpt-image-2.5-sunburst",
    prompt,
    size,
    quality: "medium",
    output_format: "jpeg",
  });
  return decodeImage(result.data?.[0]?.b64_json);
}

export async function renderCardWithPhoto(prompt: string, size: EditSize, photo: Blob): Promise<Blob> {
  const result = await editImage({
    model: "openai/gpt-image-2.5-sunburst",
    image: photo,
    prompt,
    size,
    quality: "medium",
    output_format: "jpeg",
  });
  return decodeImage(result.data?.[0]?.b64_json);
}

type VoiceId = "gOupLcAkjEnguROwi4oS" | "OZ0L6eISlOejga3XjDFt" | "ktkP7Nsj67dw2zcplQYt" | "6WwXjDDEMyNmFG95zycZ";

export async function speak(text: string, voiceId: VoiceId, format: "ogg" | "mp3"): Promise<Blob> {
  const audio = await generateSpeech({
    model: "elevenlabs/eleven_v3",
    text,
    voice_id: voiceId,
    output_format: format === "ogg" ? "opus_48000_64" : "mp3_44100_128",
  });
  const bytes = await audio.arrayBuffer();
  return new Blob([bytes], { type: format === "ogg" ? "audio/ogg" : "audio/mpeg" });
}
