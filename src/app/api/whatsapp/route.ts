// Twilio WhatsApp webhook. We answer Twilio immediately (it times out after 15s),
// then the agents work in the background and the reply is sent back on WhatsApp.
import { after } from "next/server";
import { handleIncoming } from "@/lib/whatsapp-core";
import { downloadMedia, sendWhatsApp, validTwilioSignature, waProvider } from "@/lib/whatsapp";

export const maxDuration = 60;

const EMPTY_TWIML = '<?xml version="1.0" encoding="UTF-8"?><Response></Response>';

export async function POST(req: Request) {
  if (waProvider() !== "twilio") return new Response("Twilio WhatsApp not enabled", { status: 503 });

  const form = await req.formData();
  const params: Record<string, string> = {};
  form.forEach((v, k) => { params[k] = String(v); });

  // Rebuild the public URL Twilio signed (works behind Vercel's proxy).
  const u = new URL(req.url);
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? u.host;
  const proto = req.headers.get("x-forwarded-proto") ?? u.protocol.replace(":", "");
  if (!validTwilioSignature(`${proto}://${host}${u.pathname}${u.search}`, params, req.headers.get("x-twilio-signature"))) {
    return new Response("Forbidden", { status: 403 });
  }

  const to = params.From; // "whatsapp:+91..."
  const mediaUrl = params.MediaUrl0;
  after(() =>
    handleIncoming(
      {
        channel: "twilio",
        phone: to.replace("whatsapp:", ""),
        text: params.Body ?? "",
        media: mediaUrl ? { mimeType: params.MediaContentType0 ?? "", load: () => downloadMedia(mediaUrl) } : undefined,
      },
      (text) => sendWhatsApp(to, text)
    ).catch((e) => console.error("[whatsapp:twilio] crashed:", e))
  );
  return new Response(EMPTY_TWIML, { headers: { "Content-Type": "text/xml" } });
}
