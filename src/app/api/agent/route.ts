import { getAuthContext } from "@/lib/auth";
import { runAgents } from "@/lib/agents";
import { generateText } from "@/lib/gemini";
import type { ChatTurn } from "@/lib/agents/types";

export const maxDuration = 60;

export async function POST(req: Request) {
  const ctx = await getAuthContext(req);
  if (!ctx) return Response.json({ error: "Please log in again." }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { message?: string; history?: ChatTurn[]; via?: string };
  const message = body.message?.trim();
  if (!message) return Response.json({ error: "Say or type something first." }, { status: 400 });

  try {
    // Hindi or Marathi (Devanagari script): translate to English first, the same way WhatsApp voice notes are handled.
    let english = message;
    let understood: string | undefined;
    if (/[\u0900-\u097F]/.test(message)) {
      english = (await generateText(
        message,
        [
          "You translate messages for VoxHire, a recruiting app for Indian small businesses.",
          "The message is Hindi or Marathi, often spoken and turned into text by speech recognition, so English job words may be written in Devanagari or misheard.",
          "Translate it to natural English. Turn English words written in Devanagari back into English: सीए / सी ए → CA (Chartered Accountant), अकाउंटेंट → Accountant, टैली → Tally, जीएसटी → GST, एक्सेल → Excel, सेल्स → Sales, एचआर → HR, एमबीए → MBA, बीकॉम → BCom, फ्रेशर → fresher, सैलरी → salary, लाख → lakh, हज़ार / हजार → thousand.",
          "If a word that looks like a Hindi particle (for example का) sits where a job title should be and the rest of the message is about hiring, read it as the job title it sounds like (का at the start of a role usually means CA).",
          "Keep names, places, numbers and amounts exactly. Return only the English text, nothing else.",
        ].join(" "),
        { fast: true },
      )).trim() || message;
      understood = english;
    }
    const result = await runAgents(ctx, english, (body.history ?? []).slice(-6), body.via === "voice" ? "voice" : "text");
    return Response.json(understood ? { ...result, understood } : result);
  } catch (e) {
    console.error(e);
    return Response.json({ error: (e as Error).message || "The AI agent failed. Try again." }, { status: 500 });
  }
}
