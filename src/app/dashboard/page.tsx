"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase/browser";
import { apiFetch } from "@/lib/api";
import ChatPanel from "@/components/ChatPanel";
import AppShell from "@/components/AppShell";
import Icon, { type IconName } from "@/components/ui/Icon";
import { ROLE_LABEL, scoreBand, statusClass, statusLabel, type Role } from "@/lib/ui";

type WhatsApp = { linked: boolean; phone: string | null; code: string; number: string; join: string | null };
type Me = { profile: { id: string; role: Role; full_name: string | null }; email: string | null; entity: Record<string, unknown> | null; whatsapp: WhatsApp | null };
export type Alert = { tone: "urgent" | "warn" | "info" | "good"; title: string; note?: string; cta: string; prompt?: string; hint?: string };
type Dash = {
  attention?: Alert[];
  stats: { label: string; value: number; prompt?: string }[];
  lists: { title: string; items: { title: string; status?: string; note?: string; prompt?: string }[] }[];
  agentActivity: { agent: string; at: string; summary: string }[];
};
type Action = { label: string; icon: IconName; prompt?: string; hint?: string };

// Each kind of alert has its own colour, icon and label, so people can tell at a
// glance what must be done now and what can wait.
const TONE_UI: Record<Alert["tone"], { icon: IconName; label: string; chip: string; text: string; bar: string; button: string }> = {
  urgent: { icon: "alert", label: "Act now", chip: "tone-urgent", text: "text-urgent", bar: "bg-urgent", button: "bg-urgent text-white hover:opacity-90" },
  warn: { icon: "clock", label: "Waiting on you", chip: "tone-warn", text: "text-warn", bar: "bg-warn", button: "bg-warn text-white hover:opacity-90 dark:text-black" },
  info: { icon: "bell", label: "New", chip: "tone-info", text: "text-info", bar: "bg-info", button: "bg-info text-white hover:opacity-90 dark:text-black" },
  good: { icon: "party", label: "Good news", chip: "tone-good", text: "text-good", bar: "bg-good", button: "bg-good text-white hover:opacity-90 dark:text-black" },
};
const TONE_ORDER: Alert["tone"][] = ["urgent", "warn", "info", "good"];

// Quick-action tiles each get their own hue so the grid scans quickly.
const ACTION_HUES = ["tone-info", "tone-ai", "tone-good", "tone-warn", "tone-info", "tone-urgent"];
const STAT_HUES = ["text-info", "text-ai", "text-warn", "text-good"];

// Quick actions = the "auto-generate" buttons. Each one either runs a request or opens the mic with a hint.
const ACTIONS: Record<Role, Action[]> = {
  candidate: [
    { label: "Generate resume", icon: "file", hint: "Say your name, role, years of experience, skills, past companies, area and expected salary" },
    { label: "Jobs for me", icon: "search", prompt: "Find jobs that match my resume" },
    { label: "Accept an offer", icon: "check", prompt: "Show my offers" },
    { label: "Application status", icon: "clipboard", prompt: "Show my applications" },
    { label: "Check a company", icon: "shield", hint: "Say the company name whose trust score you want to check" },
  ],
  employer: [
    { label: "Company profile", icon: "building", hint: "Say your company name, what it does, where it is and how many people work there" },
    { label: "Generate job description", icon: "briefcase", hint: "Say the role, area, experience needed, key skills and salary" },
    { label: "Find candidates", icon: "search", hint: "Describe who you need, e.g. a CA with 2 years at an SME in Mumbai" },
    { label: "Generate offer letter", icon: "mail", hint: "Say the candidate's name, the job, salary and joining date" },
    { label: "Offer status", icon: "chart", prompt: "Show my offers" },
    { label: "Check candidate score", icon: "shield", hint: "Say the candidate's name, their company, or their Aadhaar number" },
  ],
  recruiter: [
    { label: "Firm profile", icon: "building", hint: "Say your firm's name and what kind of roles you place" },
    { label: "Find candidates", icon: "search", hint: "Describe who your client needs" },
    { label: "Open jobs", icon: "briefcase", hint: "Say what kind of jobs you're looking to fill" },
    { label: "Pipeline", icon: "chart", prompt: "Show my pipeline" },
    { label: "Check a score", icon: "shield", hint: "Say a candidate's name, company or Aadhaar number, or a company name" },
  ],
};

const SUGGESTIONS: Record<Role, string[]> = {
  candidate: [
    "Make my resume: I'm an accountant with 3 years in Tally and GST, based in Andheri East",
    "Find me an accountant's job in Andheri East that pays Rs 30,000",
    "What can you do?",
  ],
  employer: [
    "Create my company profile: Sharma Industries, 50-person auto parts maker in Bhiwandi",
    "Find me a CA who has 2 years of experience with an SME, based in Mumbai, from manufacturing",
    "What can you do?",
  ],
  recruiter: [
    "Set up my firm: TalentBridge, we place finance staff for Mumbai SMEs",
    "Find me a CA with 2 years experience in Mumbai",
    "What can you do?",
  ],
};

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function Dashboard() {
  const router = useRouter();
  const params = useSearchParams();
  const [me, setMe] = useState<Me | null>(null);
  const [dash, setDash] = useState<Dash | null>(null);
  const [command, setCommand] = useState<{ id: number; prompt?: string; hint?: string } | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return router.replace("/login");
    const [meRes, dashRes] = await Promise.all([apiFetch("/api/me"), apiFetch("/api/dashboard")]);
    if (!meRes.ok) {
      await supabase.auth.signOut();
      return router.replace("/login");
    }
    setMe(await meRes.json());
    if (dashRes.ok) setDash(await dashRes.json());
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  // Sidebar shortcuts arrive as /dashboard?ask=...
  const ask = params.get("ask");
  useEffect(() => {
    if (!ask) return;
    setCommand({ id: Date.now(), prompt: ask });
    router.replace("/dashboard", { scroll: false });
  }, [ask, router]);

  const run = (a: { prompt?: string; hint?: string }) => setCommand({ id: Date.now(), ...a });

  const role = me?.profile.role;
  const e = me?.entity;
  const score = (e?.score as number | undefined) ?? null;
  const user = me ? { name: me.profile.full_name, email: me.email, role: me.profile.role } : null;
  const firstName = me?.profile.full_name?.split(" ")[0] ?? "";

  const alerts = [...(dash?.attention ?? [])].sort((x, y) => TONE_ORDER.indexOf(x.tone) - TONE_ORDER.indexOf(y.tone));

  return (
    <AppShell user={user}
      title={me ? (
        <>
          <span className="sm:hidden">{firstName ? `Hi, ${firstName} 👋` : greeting()}</span>
          <span className="hidden sm:inline">{greeting()}{firstName ? `, ${firstName}` : ""}</span>
        </>
      ) : "Loading…"}
      subtitle={role ? `${ROLE_LABEL[role]} workspace · speak or type, AI agents do the rest` : undefined}
      alerts={alerts} onAlert={run}>
      {!me || !role ? (
        <div className="grid grid-cols-1 gap-4 p-4 sm:p-6 lg:grid-cols-5">
          <div className="skeleton h-24 rounded-card lg:col-span-5" />
          <div className="skeleton h-[60vh] rounded-card lg:col-span-3" />
          <div className="space-y-4 lg:col-span-2">
            {[0, 1, 2].map((i) => <div key={i} className="skeleton h-32 rounded-card" />)}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 p-4 sm:p-6 lg:grid-cols-5">
          <Attention alerts={alerts} loaded={dash !== null} onRun={run} />

          <section className="enter enter-1 h-[68dvh] min-h-[440px] min-w-0 lg:sticky lg:top-[5.5rem] lg:col-span-3 lg:h-[calc(100vh-7rem)] lg:min-h-[520px]">
            <ChatPanel suggestions={SUGGESTIONS[role]} onResult={() => load()} allowUpload={role === "candidate"} command={command} />
          </section>

          <aside className="min-w-0 space-y-4 lg:col-span-2">
            {/* Profile + trust score */}
            <div className="card enter enter-2 relative overflow-hidden p-5">
              <div aria-hidden="true" className="aurora pointer-events-none absolute inset-0 opacity-60"
                style={{ backgroundImage: "radial-gradient(60% 80% at 100% 0%, var(--primary-soft), transparent 70%), radial-gradient(50% 60% at 0% 100%, var(--ai-soft), transparent 70%)" }} />
              <div className="relative flex items-center justify-between gap-4">
                <button className="min-w-0 text-left" title="View full profile"
                  onClick={() => run({ prompt: role === "candidate" ? "Show my resume" : role === "employer" ? "Show my company profile" : "Show my firm profile" })}>
                  <div className="eyebrow">{role === "candidate" ? "Your profile" : role === "employer" ? "Company" : "Firm"}</div>
                  <div className="mt-1 truncate text-xl font-bold tracking-tight hover:text-primary">{String(e?.name ?? e?.full_name ?? "Not set up yet")}</div>
                  <div className="truncate text-sm text-muted">
                    {[e?.current_title, e?.industry, e?.location].filter(Boolean).map(String).join(" · ") || "Tell the assistant about yourself to get started"}
                  </div>
                </button>
                {role !== "recruiter" && <ScoreGauge score={score} onClick={() => run({ prompt: "What is my score?" })} />}
              </div>
              {!e?.description && !e?.current_title && (
                <button onClick={() => run({ hint: ACTIONS[role][0].hint })} className="btn-primary press relative mt-4 w-full">
                  <Icon name="mic" /> {role === "candidate" ? "Create my resume by voice" : "Set up my profile by voice"}
                </button>
              )}
            </div>

            {/* Stats */}
            {dash && dash.stats.length > 0 && (
              <div className="grid grid-cols-2 gap-3">
                {dash.stats.map((st, i) => (
                  <button key={st.label} onClick={() => st.prompt && run({ prompt: st.prompt })}
                    className={`card lift press enter enter-${Math.min(i + 2, 5)} group p-4 text-left`}>
                    <div className={`text-3xl font-black tabular-nums tracking-tight ${STAT_HUES[i % STAT_HUES.length]}`}>
                      <CountUp value={st.value} />
                    </div>
                    <div className="mt-0.5 flex items-center justify-between text-xs font-medium text-muted">
                      {st.label} <Icon name="arrow" className="h-3.5 w-3.5 opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* Quick actions */}
            <div className="card enter enter-3 p-4">
              <div className="mb-3 flex items-baseline justify-between">
                <div className="text-sm font-bold">Quick actions</div>
                <div className="flex items-center gap-1 text-[11px] text-muted"><Icon name="mic" className="h-3 w-3" /> = speak it</div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {ACTIONS[role].map((a, i) => (
                  <button key={a.label} onClick={() => run(a)}
                    className="press flex items-center gap-2.5 rounded-control border border-line px-2.5 py-2.5 text-left text-xs font-semibold transition hover:border-primary/50 hover:bg-surface-2">
                    <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${ACTION_HUES[i % ACTION_HUES.length]}`}>
                      <Icon name={a.icon} className="h-4 w-4" />
                    </span>
                    <span className="line-clamp-2 min-w-0 flex-1 leading-tight">{a.label}</span>
                    {a.hint && <Icon name="mic" className="h-3 w-3 shrink-0 text-muted" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Lists with status */}
            {dash?.lists.map((l, li) => (
              <div key={l.title} className={`card enter enter-${Math.min(li + 3, 5)} p-4`}>
                <div className="mb-2 flex items-center justify-between">
                  <div className="text-sm font-bold">{l.title}</div>
                  {l.items.length > 0 && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-muted">{l.items.length}</span>}
                </div>
                {l.items.length === 0 ? (
                  <div className="rounded-control border border-dashed border-line px-3 py-4 text-center text-xs text-muted">Nothing here yet.</div>
                ) : (
                  <ul className="-mx-1 divide-y divide-line">
                    {l.items.slice(0, 6).map((it, i) => (
                      <li key={i}>
                        <button onClick={() => it.prompt && run({ prompt: it.prompt })}
                          className="flex w-full items-center justify-between gap-3 rounded-control px-1 py-2.5 text-left transition hover:bg-surface-2">
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-medium">{it.title}</span>
                            {it.note && <span className="block truncate text-xs text-muted">{it.note}</span>}
                          </span>
                          {it.status && (
                            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusClass(it.status)}`}>
                              {statusLabel(it.status)}
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}

            {/* WhatsApp */}
            {me.whatsapp && (
              <div className="card p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-bold">
                    <span className="tone-good grid h-7 w-7 place-items-center rounded-full"><Icon name="message" className="h-3.5 w-3.5" /></span>
                    WhatsApp
                  </div>
                  {me.whatsapp.linked
                    ? <span className="tone-good rounded-full px-2 py-0.5 text-[11px] font-semibold">Connected {me.whatsapp.phone}</span>
                    : <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-muted">Not connected</span>}
                </div>
                {me.whatsapp.linked ? (
                  <p className="mt-2 text-xs leading-relaxed text-muted">
                    Text or send voice notes to <b className="text-fg">{me.whatsapp.number}</b>{role === "candidate" ? ", or send your resume PDF or a photo of it" : ""}. The same agents reply on WhatsApp.
                  </p>
                ) : (
                  <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs text-muted">
                    <li>Save <b className="text-fg">{me.whatsapp.number}</b> and open it in WhatsApp</li>
                    {me.whatsapp.join && <li>Send <code className="rounded bg-surface-2 px-1 text-fg">{me.whatsapp.join}</code> (one-time)</li>}
                    <li>Send <code className="rounded bg-surface-2 px-1 text-fg">LINK {me.whatsapp.code}</code></li>
                  </ol>
                )}
                <a href={`https://wa.me/${me.whatsapp.number.replace("+", "")}?text=${encodeURIComponent(me.whatsapp.linked ? "What can you do?" : me.whatsapp.join ?? `LINK ${me.whatsapp.code}`)}`}
                  target="_blank" rel="noreferrer" className="btn-outline press mt-3 w-full !py-2 text-xs">
                  Open WhatsApp <Icon name="arrow" className="h-3.5 w-3.5" />
                </a>
              </div>
            )}

            {/* Agent activity */}
            {dash && dash.agentActivity.length > 0 && (
              <div className="card p-4">
                <div className="mb-3 flex items-center gap-2 text-sm font-bold">
                  <span className="tone-ai grid h-7 w-7 place-items-center rounded-full"><Icon name="bot" className="h-3.5 w-3.5" /></span>
                  Recent AI agent work
                </div>
                <ol className="relative space-y-3 border-l-2 border-ai/25 pl-4">
                  {dash.agentActivity.map((a, i) => (
                    <li key={i} className="relative text-xs">
                      <span className="absolute -left-[22px] top-1 h-2.5 w-2.5 rounded-full bg-ai ring-4 ring-surface" />
                      <div className="flex items-center gap-2">
                        <span className="font-semibold capitalize">{a.agent.replace(/_/g, " ")}</span>
                        <span className="text-muted">{new Date(a.at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>
                      </div>
                      <div className="truncate text-muted">{a.summary}</div>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </aside>
        </div>
      )}
    </AppShell>
  );
}

// "Needs your attention": the first thing on the dashboard. Urgent first, then
// what waits on you, what's new, and good news. Each card has its own colour,
// icon and one button that does the thing.
function Attention({ alerts, loaded, onRun }: { alerts: Alert[]; loaded: boolean; onRun: (a: { prompt?: string; hint?: string }) => void }) {
  if (!loaded) return <div className="skeleton h-20 rounded-card lg:col-span-5" />;
  if (alerts.length === 0) {
    return (
      <div className="enter flex items-center gap-3 rounded-card border border-good/25 bg-good-soft px-4 py-3 lg:col-span-5">
        <span className="pop grid h-8 w-8 shrink-0 place-items-center rounded-full bg-good text-white dark:text-black"><Icon name="check" className="h-4 w-4" strokeWidth={3} /></span>
        <div>
          <div className="text-sm font-bold text-good">You&apos;re all caught up</div>
          <div className="text-xs text-muted">Nothing needs your attention right now. Ask the assistant for anything else.</div>
        </div>
      </div>
    );
  }
  const counts = TONE_ORDER.map((t) => [t, alerts.filter((a) => a.tone === t).length] as const).filter(([, n]) => n > 0);
  return (
    <section aria-labelledby="attention" className="enter min-w-0 lg:col-span-5">
      <div className="mb-2.5 flex flex-wrap items-center gap-2">
        <h2 id="attention" className="text-base font-extrabold tracking-tight">Needs your attention</h2>
        {counts.map(([t, n]) => (
          <span key={t} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${TONE_UI[t].chip}`}>
            <Icon name={TONE_UI[t].icon} className="h-3 w-3" strokeWidth={2.5} /> {n} {TONE_UI[t].label.toLowerCase()}
          </span>
        ))}
      </div>
      <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 xl:grid-cols-3">
        {alerts.map((a, i) => {
          const ui = TONE_UI[a.tone];
          return (
            <li key={i} className={`enter enter-${Math.min(i + 1, 5)} w-[84%] shrink-0 snap-start sm:w-auto`}>
              <div className={`card lift relative flex h-full overflow-hidden ${a.tone === "urgent" ? "breathe border-urgent/40" : ""}`}>
                <span aria-hidden="true" className={`w-1.5 shrink-0 ${ui.bar}`} />
                <div className="flex min-w-0 flex-1 flex-col p-3.5">
                  <div className="flex items-start gap-2.5">
                    <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${ui.chip}`}>
                      <Icon name={ui.icon} className="h-4 w-4" strokeWidth={2.3} />
                    </span>
                    <div className="min-w-0">
                      <div className={`text-[10px] font-extrabold uppercase tracking-wider ${ui.text}`}>{ui.label}</div>
                      <div className="text-sm font-bold leading-snug">{a.title}</div>
                    </div>
                  </div>
                  {a.note && <p className="mt-1.5 text-xs leading-relaxed text-muted">{a.note}</p>}
                  <button onClick={() => onRun({ prompt: a.prompt, hint: a.hint })}
                    className={`press mt-3 inline-flex w-fit items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${ui.button}`}>
                    {a.hint && <Icon name="mic" className="h-3.5 w-3.5" />} {a.cta}
                    {!a.hint && <Icon name="arrow" className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// The trust score as a ring that fills up, coloured by how healthy it is.
function ScoreGauge({ score, onClick }: { score: number | null; onClick: () => void }) {
  const band = scoreBand(score);
  const color = band === "good" ? "var(--good)" : band === "warn" ? "var(--warn)" : band === "urgent" ? "var(--urgent)" : "var(--line)";
  const r = 26;
  const c = 2 * Math.PI * r;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const t = requestAnimationFrame(() => setShown(score ?? 0));
    return () => cancelAnimationFrame(t);
  }, [score]);
  return (
    <button onClick={onClick} title="See score details" className="press relative grid h-[72px] w-[72px] shrink-0 place-items-center">
      <svg viewBox="0 0 64 64" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="32" cy="32" r={r} fill="none" stroke="var(--line)" strokeWidth="6" />
        <circle cx="32" cy="32" r={r} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(100, shown)) / 100)} className="gauge" />
      </svg>
      <span className="relative text-center leading-none">
        <span className="block text-xl font-black tabular-nums" style={{ color }}>{score ?? "—"}</span>
        <span className="block text-[9px] font-bold uppercase tracking-wider text-muted">Trust</span>
      </span>
    </button>
  );
}

// Numbers count up when they first appear (straight to the value with reduced motion).
function CountUp({ value }: { value: number }) {
  const [n, setN] = useState(value);
  const from = useRef(0);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const step = (t: number) => {
      const p = reduce ? 1 : Math.min(1, (t - start) / 700);
      setN(Math.round(a + (value - a) * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
      else from.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{n}</>;
}

export default function DashboardPage() {
  return (
    <Suspense fallback={null}>
      <Dashboard />
    </Suspense>
  );
}
