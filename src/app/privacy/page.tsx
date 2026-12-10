import type { Metadata } from "next";
import Link from "next/link";
import Logo from "@/components/Logo";
import ThemeToggle from "@/components/ThemeToggle";

export const metadata: Metadata = { title: "Privacy policy" };

const SECTIONS: { title: string; points: string[] }[] = [
  {
    title: "What we collect",
    points: [
      "Account details: your name, email address and the role you choose (candidate, employer or recruitment firm).",
      "What you tell the app by voice or text, and the files you upload, such as a resume.",
      "Profile and hiring records the agents create for you: company profiles, job posts, resumes, applications, offers, acceptances and joining records.",
      "Trust score events and any disputes you raise.",
      "Aadhaar number, only if you choose to give it. We never store the number itself: only a one-way secure hash (to find matching records) and the last 4 digits (to show you).",
      "Your WhatsApp number, only if you link it.",
    ],
  },
  {
    title: "How we use it",
    points: [
      "To do what you ask: write documents, match candidates and jobs, send offers and keep trust scores.",
      "To show employers and recruiters the profiles and scores they search for. Candidates see company profiles and scores.",
      "We do not sell your data and we do not use it for advertising.",
    ],
  },
  {
    title: "Who processes it",
    points: [
      "Supabase stores the database and uploaded files.",
      "Google Gemini reads your messages and files to write replies and documents. Aadhaar numbers are masked in the app's activity logs.",
      "Your browser's speech recognition (Chrome or Edge) turns your voice into text.",
      "Meta or Twilio carry WhatsApp messages, only if you link WhatsApp.",
      "Vercel hosts the app.",
    ],
  },
  {
    title: "Your choices",
    points: [
      "You can view your records on your dashboard at any time.",
      "You can dispute a report against you before it changes your score.",
      "You can delete your account yourself, any time, from the menu (Delete account). Your login, contact details, Aadhaar record and resumes are removed at once; hiring records others rely on stay without your personal details.",
    ],
  },
  {
    title: "Security",
    points: [
      "Every table uses row-level security. Your browser never reads the database directly; all access goes through checked server routes.",
      "Data is sent over HTTPS.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <div className="min-h-screen">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4 sm:px-6">
          <Logo />
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight">Privacy policy</h1>
        <p className="mt-2 text-sm text-muted">Last updated 11 December 2026. This policy covers the VoxHire website and Android app.</p>
        <div className="mt-8 space-y-8">
          {SECTIONS.map((s) => (
            <section key={s.title}>
              <h2 className="text-lg font-semibold tracking-tight">{s.title}</h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted">
                {s.points.map((p) => <li key={p}>{p}</li>)}
              </ul>
            </section>
          ))}
        </div>
        <p className="mt-10 text-sm text-muted">
          <Link href="/" className="text-primary hover:underline">Back to VoxHire</Link>
        </p>
      </main>
    </div>
  );
}
