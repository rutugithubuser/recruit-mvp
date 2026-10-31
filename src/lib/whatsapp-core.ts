// Provider-independent WhatsApp logic: linking, voice notes, resume files, and routing to the agents.
// Twilio and Meta webhooks both call handleIncoming() with a normalised message and a reply function.
import { supabaseAdmin } from "./supabase/admin";
import { getContextForUser, type AuthContext } from "./auth";
import { runAgents } from "./agents";
import { buildResume } from "./agents/resume";
import { logAgent } from "./agents/log";
import { generateText } from "./gemini";
import type { ChatTurn } from "./agents/types";
import { formatForWhatsApp, linkCode } from "./whatsapp";

export type IncomingMedia = { mimeType: string; filename?: string; load: () => Promise<Buffer> };
export type Incoming = { phone: string; text: string; media?: IncomingMedia; channel: "twilio" | "meta" };
type Reply = (text: string) => Promise<void>;

const RESUME_TYPES: Record<string, string> = {
  "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp",
};

export async function handleIncoming(msg: Incoming, reply: Reply) {
  const { phone } = msg;
  const text = msg.text.trim();
  const mediaType = (msg.media?.mimeType ?? "").split(";")[0];

  try {
    // 1) Linking: "LINK 123456" (code shown on the dashboard).
    const link = text.match(/^link\s*(\d{6})$/i);
    if (link) return await linkNumber(phone, link[1], reply);

    // 2) Who is this?
    const { data: prof } = await supabaseAdmin.from("profiles").select("id").eq("phone", phone).maybeSingle();
    if (!prof) {
      return reply("👋 Welcome to VoxHire! This number isn't linked yet.\n\nOpen your VoxHire dashboard, find the *WhatsApp* card, and send the code here like this:\nLINK 123456");
    }
    const ctx = await getContextForUser(prof.id);
    if (!ctx) return reply("Your account could not be found. Please log in on the web app once.");

    // 3) Resume file (PDF / photo) from a candidate.
    if (msg.media && RESUME_TYPES[mediaType]) {
      if (ctx.profile.role !== "candidate") return reply("Only candidates can send resume files. Just type or send a voice note instead.");
      const bytes = await msg.media.load();
      const path = `${ctx.userId}/${Date.now()}-whatsapp.${RESUME_TYPES[mediaType]}`;
      await supabaseAdmin.storage.from("resumes").upload(path, bytes, { contentType: mediaType });
      const result = await buildResume({
        ctx, message: text || "Here is my resume", history: [], source: "whatsapp",
        file: { mimeType: mediaType, base64: bytes.toString("base64"), path, name: msg.media.filename || "resume sent on WhatsApp" },
      });
      await logAgent("resume", ctx.userId, { message: text, channel: msg.channel, file: true }, { reply: result.reply });
      return reply(formatForWhatsApp(result));
    }

    // 4) Voice note -> transcribe -> agents.
    let message = text;
    let heard = "";
    if (msg.media && mediaType.startsWith("audio/")) {
      const bytes = await msg.media.load();
      heard = (await generateText(
        [{ role: "user", parts: [{ inlineData: { mimeType: mediaType, data: bytes.toString("base64") } }, { text: "Transcribe this voice note exactly. It may be in English, Hindi or Marathi; if it is not English, translate it to English. Return only the text." }] }],
        "You are a speech-to-text agent for a recruiting app in India.",
        { fast: true }
      )).trim();
      await logAgent("transcription", ctx.userId, { channel: msg.channel, mediaType }, { reply: heard });
      message = [text, heard].filter(Boolean).join(" ");
    } else if (msg.media) {
      return reply("I can read text, voice notes, and resume files (PDF or photo). Please send one of those.");
    }

    if (!message) return reply("Send me a text or a voice note with what you need.");

    // 5) Same agents as the web app.
    const result = await runAgents(ctx, message, await recentHistory(ctx), heard ? "voice" : "text");
    return reply((heard ? `🎤 _I heard: "${heard}"_\n\n` : "") + formatForWhatsApp(result));
  } catch (e) {
    console.error(`[whatsapp:${msg.channel}]`, e);
    return reply("⚠️ " + ((e as Error).message || "Something went wrong. Please try again."));
  }
}

async function linkNumber(phone: string, code: string, reply: Reply) {
  const { data: profiles } = await supabaseAdmin.from("profiles").select("id, role, full_name");
  const match = (profiles ?? []).find((pr) => linkCode(pr.id) === code);
  if (!match) return reply("That code didn't match. Check the code on your dashboard and send: LINK 123456");

  // One number = one account.
  await supabaseAdmin.from("profiles").update({ phone: null }).eq("phone", phone);
  await supabaseAdmin.from("profiles").update({ phone }).eq("id", match.id);
  if (match.role === "candidate") await supabaseAdmin.from("candidates").update({ phone }).eq("user_id", match.id);

  const tips: Record<string, string> = {
    candidate: '• Send a voice note about your experience to build your resume\n• Send your resume PDF or a photo of it\n• "Find me an accountant job in Andheri East for 30k"\n• "Show my offers" / "Accept the offer"',
    employer: '• "Post a job for an accountant, 2 years, Tally, 25-30k, Andheri"\n• "Find me a CA with 2 years in Mumbai"\n• "Send an offer to Priya Shah"\n• "Check score for Aadhaar 1234 5678 9012"',
    recruiter: '• "Find me a CA with 2 years in Mumbai"\n• "Show my pipeline"\n• "Check the score of Mehta Textiles"',
  };
  return reply(`✅ Linked! Hi ${match.full_name ?? ""}. You can now use VoxHire right here by text or voice note.\n\nTry:\n${tips[match.role]}`);
}

/** Last few exchanges, so "accept the first one" works across WhatsApp messages. */
async function recentHistory(ctx: AuthContext): Promise<ChatTurn[]> {
  const { data } = await supabaseAdmin
    .from("agent_logs").select("agent, input, output").eq("user_id", ctx.userId)
    .not("agent", "in", "(intake,transcription)").order("created_at", { ascending: false }).limit(3);
  const turns: ChatTurn[] = [];
  for (const row of (data ?? []).reverse()) {
    const msg = (row.input as { message?: string } | null)?.message;
    const out = (row.output as { reply?: string } | null)?.reply;
    if (msg) turns.push({ from: "user", text: msg });
    if (out) turns.push({ from: "agent", text: out.slice(0, 400) });
  }
  return turns;
}
