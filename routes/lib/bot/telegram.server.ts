const GATEWAY_URL = "https://connector-gateway.lovable.dev/telegram";

function authHeaders(): Record<string, string> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const telegramKey = process.env["TELEGRAM_API_KEY"];
  if (!lovableKey) throw new Error("LOVABLE_API_KEY is not configured");
  if (!telegramKey) throw new Error("TELEGRAM_API_KEY is not configured");
  return { Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": telegramKey };
}

export class TelegramError extends Error {
  constructor(public status: number, public description: string) {
    super(`Telegram request failed [${status}]: ${description}`);
  }
}

async function parse<T>(method: string, response: Response): Promise<T> {
  const text = await response.text();
  let json: { ok?: boolean; result?: T; description?: string } = {};
  try {
    json = JSON.parse(text) as typeof json;
  } catch {
    // JSON bo'lmagan javob quyida xato sifatida qaytadi
  }
  if (!response.ok || !json.ok) {
    const description = json.description ?? text.slice(0, 300);
    console.error(`Telegram ${method} failed [${response.status}]: ${description}`);
    throw new TelegramError(response.status, description);
  }
  return json.result as T;
}

export async function tg<T = unknown>(method: string, body: Record<string, unknown> = {}): Promise<T> {
  const response = await fetch(`${GATEWAY_URL}/${method}`, {
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return parse<T>(method, response);
}

export async function tgUpload<T = unknown>(
  method: string,
  fields: Record<string, string>,
  file: { field: string; blob: Blob; filename: string },
): Promise<T> {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  form.append(file.field, file.blob, file.filename);
  const response = await fetch(`${GATEWAY_URL}/${method}`, { method: "POST", headers: authHeaders(), body: form });
  return parse<T>(method, response);
}

export async function downloadTelegramFile(fileId: string): Promise<Blob> {
  const info = await tg<{ file_path?: string }>("getFile", { file_id: fileId });
  if (!info.file_path) throw new Error("Telegram file path missing");
  const response = await fetch(`${GATEWAY_URL}/file/${info.file_path}`, { headers: authHeaders() });
  if (!response.ok) throw new Error(`Telegram file download failed [${response.status}]`);
  return response.blob();
}
