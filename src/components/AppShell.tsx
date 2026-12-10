"use client";
// Signed-in layout: sidebar navigation (desktop), slide-in menu (mobile), top bar with theme + user.
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import { ROLE_LABEL, initials, type Role } from "@/lib/ui";
import Icon, { type IconName } from "./ui/Icon";
import Logo from "./Logo";
import ThemeToggle from "./ThemeToggle";
import { apiFetch } from "@/lib/api";

export type ShellUser = { name: string | null; email: string | null; role: Role };
type ShellAlert = { tone: "urgent" | "warn" | "info" | "good"; title: string; note?: string; cta: string; prompt?: string; hint?: string };

type NavLink = { label: string; icon: IconName; href: string };

const MAIN: NavLink[] = [
  { label: "Assistant", icon: "dashboard", href: "/dashboard" },
  { label: "Data lake", icon: "database", href: "/data-lake" },
];

// Shortcuts open the assistant and run the request for you.
const ask = (q: string) => `/dashboard?ask=${encodeURIComponent(q)}`;
const SHORTCUTS: Record<Role, NavLink[]> = {
  candidate: [
    { label: "My resume", icon: "file", href: ask("Show all my resume versions") },
    { label: "Find jobs", icon: "search", href: ask("Find jobs that match my resume") },
    { label: "Applications", icon: "clipboard", href: ask("Show my applications") },
    { label: "Offers", icon: "mail", href: ask("Show my offers") },
    { label: "Trust score", icon: "shield", href: ask("What is my score?") },
  ],
  employer: [
    { label: "Company profile", icon: "building", href: ask("Show my company profile") },
    { label: "My jobs", icon: "briefcase", href: ask("Show my jobs") },
    { label: "Applicants", icon: "users", href: ask("Show applicants for all my jobs") },
    { label: "Offers", icon: "mail", href: ask("Show my offers") },
    { label: "Trust score", icon: "shield", href: ask("What is my score?") },
  ],
  recruiter: [
    { label: "Firm profile", icon: "building", href: ask("Show my firm profile") },
    { label: "Find candidates", icon: "users", href: ask("Find me candidates") },
    { label: "Open jobs", icon: "briefcase", href: ask("Show me open jobs") },
    { label: "Pipeline", icon: "chart", href: ask("Show my pipeline") },
  ],
};

export default function AppShell({
  user, title, subtitle, children, alerts = [], onAlert,
}: {
  user: ShellUser | null; title: React.ReactNode; subtitle?: string; children: React.ReactNode;
  alerts?: ShellAlert[]; onAlert?: (a: { prompt?: string; hint?: string }) => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => setOpen(false), [pathname]);

  async function logout() {
    await supabase.auth.signOut();
    router.push("/");
  }

  const nav = (
    <nav className="flex h-full flex-col gap-6 p-4">
      <div className="flex items-center justify-between px-1">
        <Logo href="/dashboard" small />
        <button className="btn-ghost h-9 w-9 !px-0 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
          <Icon name="x" />
        </button>
      </div>

      <div className="space-y-1">
        <div className="eyebrow px-3 pb-1">Workspace</div>
        {MAIN.map((l) => {
          const active = pathname === l.href;
          return (
            <Link key={l.href} href={l.href}
              className={`flex items-center gap-3 rounded-control px-3 py-2 text-sm font-medium transition ${
                active ? "bg-primary-soft text-primary" : "text-muted hover:bg-surface-2 hover:text-fg"}`}>
              <Icon name={l.icon} /> {l.label}
            </Link>
          );
        })}
      </div>

      {user && (
        <div className="space-y-1">
          <div className="eyebrow px-3 pb-1">Shortcuts</div>
          {SHORTCUTS[user.role].map((l) => (
            <Link key={l.label} href={l.href}
              className="group flex items-center gap-3 rounded-control px-3 py-2 text-sm text-muted transition hover:bg-surface-2 hover:text-fg">
              <Icon name={l.icon} /> <span className="flex-1">{l.label}</span>
              <Icon name="chevron" className="h-3.5 w-3.5 opacity-0 transition group-hover:opacity-60" />
            </Link>
          ))}
        </div>
      )}

      <div className="mt-auto space-y-3">
      <div className="rounded-tile border border-line bg-surface-2/60 p-3">
        <div className="flex items-center gap-2 text-xs font-semibold"><Icon name="sparkles" className="h-3.5 w-3.5 text-primary" /> Tip</div>
        <p className="mt-1 text-xs leading-relaxed text-muted">Tap the mic and just say what you need. AI agents fill everything in for you.</p>
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 px-1 text-[11px] text-muted">
        <Link href="/privacy" className="hover:text-fg">Privacy</Link>
        <Link href="/terms" className="hover:text-fg">Terms</Link>
        {user && <button onClick={() => setDeleting(true)} className="text-urgent hover:underline">Delete account</button>}
      </div>
      </div>
    </nav>
  );

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-line bg-surface lg:block">{nav}</aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 border-r border-line bg-surface shadow-xl">{nav}</aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-surface/85 px-4 backdrop-blur sm:px-6">
          <button className="btn-ghost h-9 w-9 !px-0 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <Icon name="menu" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-semibold tracking-tight sm:text-lg">{title}</h1>
            {subtitle && <p className="hidden truncate text-xs text-muted sm:block">{subtitle}</p>}
          </div>
          {onAlert && <Bell alerts={alerts} onAlert={onAlert} />}
          <ThemeToggle />
          {user && (
            <div className="flex items-center gap-3 border-l border-line pl-3">
              <div className="hidden text-right sm:block">
                <div className="text-sm font-medium leading-tight">{user.name}</div>
                <div className="text-[11px] text-muted">{ROLE_LABEL[user.role]}</div>
              </div>
              <span className="grid h-9 w-9 place-items-center rounded-full bg-primary-soft text-xs font-semibold text-primary" title={user.email ?? ""}>
                {initials(user.name)}
              </span>
              <button onClick={logout} className="btn-ghost h-9 w-9 !px-0" title="Log out" aria-label="Log out">
                <Icon name="logout" />
              </button>
            </div>
          )}
        </header>
        <main className="flex-1">{children}</main>
        {deleting && <DeleteAccount onClose={() => setDeleting(false)} onDone={() => router.push("/")} />}
      </div>
    </div>
  );
}

const DOT: Record<ShellAlert["tone"], string> = { urgent: "bg-urgent", warn: "bg-warn", info: "bg-info", good: "bg-good" };

// The bell: how many things need you, red if any of them is urgent. Opens a short
// list; tapping one runs it in the assistant.
function Bell({ alerts, onAlert }: { alerts: ShellAlert[]; onAlert: (a: { prompt?: string; hint?: string }) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const needs = alerts.filter((a) => a.tone === "urgent" || a.tone === "warn").length;
  const urgent = alerts.some((a) => a.tone === "urgent");
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  return (
    <div ref={box} className="relative">
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label={needs ? `${needs} things need your attention` : "Notifications"}
        className="btn-ghost press relative h-9 w-9 !px-0">
        <Icon name="bell" />
        {needs > 0 && (
          <span key={needs} className={`pop absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full px-1 text-center text-[10px] font-bold leading-[18px] text-white ring-2 ring-surface ${urgent ? "bg-urgent" : "bg-warn"}`}>
            {needs}
          </span>
        )}
      </button>
      {open && (
        <div className="card enter fixed inset-x-3 top-[4.25rem] z-50 overflow-hidden p-0 sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-80">
          <div className="border-b border-line px-4 py-2.5 text-sm font-bold">Notifications</div>
          {alerts.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted">You&apos;re all caught up.</p>
          ) : (
            <ul className="max-h-80 divide-y divide-line overflow-y-auto">
              {alerts.map((a, i) => (
                <li key={i}>
                  <button onClick={() => { setOpen(false); onAlert({ prompt: a.prompt, hint: a.hint }); }}
                    className="flex w-full gap-3 px-4 py-3 text-left transition hover:bg-surface-2">
                    <span aria-hidden="true" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[a.tone]}`} />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold leading-snug">{a.title}</span>
                      {a.note && <span className="mt-0.5 line-clamp-2 block text-xs text-muted">{a.note}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

// Deleting an account can't be undone, so it says what happens and asks for DELETE.
function DeleteAccount({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);
  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await apiFetch("/api/me", { method: "DELETE", body: JSON.stringify({ confirm: "DELETE" }) });
    if (!res.ok) {
      setError((await res.json().catch(() => ({}))).error ?? "Couldn't delete your account. Please try again.");
      setBusy(false);
      return;
    }
    await supabase.auth.signOut();
    onDone();
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-end sm:place-items-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <form onSubmit={confirm} role="dialog" aria-modal="true" aria-label="Delete account"
        className="card enter relative w-full rounded-b-none p-6 sm:max-w-md sm:rounded-card">
        <span className="tone-urgent grid h-11 w-11 place-items-center rounded-full"><Icon name="alert" className="h-5 w-5" /></span>
        <h2 className="mt-3 text-lg font-bold">Delete your account?</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-muted">
          <li>Your login, name, contact details, Aadhaar record and resumes are deleted.</li>
          <li>Offers and joinings other people rely on stay, without your personal details.</li>
          <li>This can&apos;t be undone.</li>
        </ul>
        <label htmlFor="del" className="label mt-4">Type DELETE to confirm</label>
        <input id="del" value={typed} onChange={(e) => setTyped(e.target.value.toUpperCase())} autoComplete="off" className="input tracking-widest" />
        {error && <p role="alert" className="tone-urgent mt-3 rounded-control px-3 py-2 text-sm">{error}</p>}
        <div className="mt-5 flex gap-2">
          <button type="button" onClick={onClose} className="btn-outline flex-1">Keep account</button>
          <button disabled={typed !== "DELETE" || busy} className="btn flex-1 bg-urgent text-white hover:opacity-90">{busy ? "Deleting…" : "Delete"}</button>
        </div>
      </form>
    </div>
  );
}
