// Meta WhatsApp Cloud API (official). Webhook signature check, sending text, downloading media.
import { createHmac, timingSafeEqual } from "crypto";
import { chunkText } from "./whatsapp";

const GRAPH = `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v23.0"}`;
const TOKEN = () => process.env.META_WA_TOKEN ?? "";
const PHONE_ID = () => process.env.META_WA_PHONE_NUMBER_ID ?? "";

/** Check X-Hub-Signature-256 (HMAC-SHA256 of the raw body with the app secret). */
export function validMetaSignature(rawBody: string, header: string | null): boolean {
  const secret = process.env.META_APP_SECRET;
  if (!secret) {
    console.warn("[whatsapp-meta] META_APP_SECRET not set: signature check skipped");
    return true;
  }
  if (!header?.startsWith("sha256=")) return false;
  const expected = Buffer.from("sha256=" + createHmac("sha256", secret).update(rawBody, "utf8").digest("hex"));
  const got = Buffer.from(header);
  return expected.length === got.length && timingSafeEqual(expected, got);
}

/** Send a free-text reply (allowed within 24h of the user's last message). `to` is digits, e.g. "919876543210". */
export async function sendMeta(to: string, text: string) {
  for (const body of chunkText(text, 3500)) {
    const res = await fetch(`${GRAPH}/${PHONE_ID()}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${TOKEN()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to, type: "text", text: { body, preview_url: false } }),
    });
    if (!res.ok) console.error("[whatsapp-meta] send failed:", res.status, (await res.text()).slice(0, 300));
  }
}

/** Download a media file by its Meta media id (two steps: get URL, then fetch bytes). */
export async function downloadMetaMedia(mediaId: string): Promise<Buffer> {
  const meta = await fetch(`${GRAPH}/${mediaId}`, { headers: { Authorization: `Bearer ${TOKEN()}` } });
  if (!meta.ok) throw new Error(`Could not get the file (${meta.status}).`);
  const { url } = (await meta.json()) as { url: string };
  const file = await fetch(url, { headers: { Authorization: `Bearer ${TOKEN()}` } });
  if (!file.ok) throw new Error(`Could not download the file (${file.status}).`);
  return Buffer.from(await file.arrayBuffer());
}
