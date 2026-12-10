import type { Metadata } from "next";
import Link from "next/link";
import Logo from "@/components/Logo";
import ThemeToggle from "@/components/ThemeToggle";

export const metadata: Metadata = { title: "Terms of use" };

const SECTIONS: { title: string; points: string[] }[] = [
  {
    title: "Your account",
    points: [
      "You must be 18 or older and give your real name.",
      "One account per person, company or recruitment firm. Keep your password private.",
      "We may suspend accounts that post fake jobs, fake profiles or false reports.",
    ],
  },
  {
    title: "What the AI does",
    points: [
      "AI agents write job posts, resumes, offer letters and acceptance letters from what you say. Read them before you send or accept anything.",
      "Agents are told to use only what you said or uploaded, but they can make mistakes. You are responsible for what you send.",
      "Match percentages are suggestions to help you shortlist, not a judgement of anyone's worth.",
    ],
  },
  {
    title: "Offers and trust scores",
    points: [
      "Everyone starts at 100. A confirmed broken promise costs 5 points: accepting an offer and not joining, withdrawing an offer after giving it, leaving or firing without notice.",
      "A report made against you can be disputed before it counts. Actions you take yourself show a warning first.",
      "Don't file reports you know are false. False reports can get an account suspended.",
    ],
  },
  {
    title: "Fair hiring",
    points: [
      "Don't post jobs or make choices that discriminate by religion, caste, gender, disability or any other protected ground.",
      "Never ask candidates for money to apply or to get a job.",
    ],
  },
  {
    title: "Aadhaar",
    points: [
      "Giving an Aadhaar number is optional and only used to look up trust scores. We store a one-way secure hash and the last 4 digits, never the number.",
    ],
  },
  {
    title: "Law",
    points: ["These terms are governed by the laws of India. Courts in Mumbai have jurisdiction."],
  },
];

export default function TermsPage() {
  return (
    <div className="min-h-screen">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4 sm:px-6">
          <Logo />
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <h1 className="enter text-3xl font-semibold tracking-tight">Terms of use</h1>
        <p className="mt-2 text-sm text-muted">Last updated 11 December 2026. By using VoxHire you agree to these terms.</p>
        <div className="mt-8 space-y-5">
          {SECTIONS.map((s, i) => (
            <section key={s.title} className={`card enter enter-${Math.min(i + 1, 5)} p-5`}>
              <h2 className="text-lg font-semibold tracking-tight">{s.title}</h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted">
                {s.points.map((p) => <li key={p}>{p}</li>)}
              </ul>
            </section>
          ))}
        </div>
        <p className="mt-10 text-sm text-muted">
          See also our <Link href="/privacy" className="text-primary hover:underline">Privacy policy</Link>.
          {" "}<Link href="/" className="text-primary hover:underline">Back to VoxHire</Link>
        </p>
      </main>
    </div>
  );
}
