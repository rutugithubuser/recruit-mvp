// Meta WhatsApp Cloud API webhook.
// GET  = one-time verification when you save the webhook in the Meta dashboard.
// POST = incoming messages. We reply 200 at once; the agents work in the background.
import { after } from "next/server";
import { handleIncoming, type IncomingMedia } from "@/lib/whatsapp-core";
import { downloadMetaMedia, sendMeta, validMetaSignature } from "@/lib/whatsapp-meta";
import { waProvider } from "@/lib/whatsapp";

export const maxDuration = 60;

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  if (p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === process.env.META_WA_VERIFY_TOKEN) {
    return new Response(p.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

type MetaMedia = { id: string; mime_type: string; filename?: string };
type MetaMessage = {
  from: string; id: string; type: string;
  text?: { body: string };
  audio?: MetaMedia; document?: MetaMedia & { caption?: string }; image?: MetaMedia & { caption?: string };
  button?: { text: string }; interactive?: { button_reply?: { title: string }; list_reply?: { title: string } };
};

export async function POST(req: Request) {
  const raw = await req.text();
  if (!validMetaSignature(raw, req.headers.get("x-hub-signature-256"))) {
    console.warn("[whatsapp:meta] bad signature");
    return new Response("Forbidden", { status: 403 });
  }
  if (waProvider() !== "meta") return new Response("ok"); // acknowledge, but ignore

  let body: { entry?: { changes?: { value?: { messages?: MetaMessage[] } }[] }[] };
  try { body = JSON.parse(raw); } catch { return new Response("ok"); }

  // Status updates (sent/delivered/read) have no "messages"; ignore them.
  const messages = (body.entry ?? []).flatMap((e) => (e.changes ?? []).flatMap((c) => c.value?.messages ?? []));

  for (const m of messages) {
    const file = m.audio ?? m.document ?? m.image;
    const media: IncomingMedia | undefined = file
      ? { mimeType: file.mime_type, filename: file.filename, load: () => downloadMetaMedia(file.id) }
      : undefined;
    const text = m.text?.body ?? m.document?.caption ?? m.image?.caption ?? m.button?.text
      ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? "";

    after(() =>
      handleIncoming({ channel: "meta", phone: "+" + m.from, text, media }, (t) => sendMeta(m.from, t))
        .catch((e) => console.error("[whatsapp:meta] crashed:", e))
    );
  }
  return new Response("ok");
}
