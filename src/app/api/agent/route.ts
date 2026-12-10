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
        "Translate the user's message from Hindi or Marathi to English. Keep names, places, numbers and amounts exactly. Return only the English text.",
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
