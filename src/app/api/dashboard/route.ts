// Role-specific dashboard data: stats, lists with status, and recent AI agent activity.
import { getAuthContext } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { confirmDueEvents } from "@/lib/agents/scores";
import { rel } from "@/lib/agents/resolve";

type Row = Record<string, unknown>;
type Named = { title?: string; name?: string; full_name?: string; score?: number };

const countOf = (rows: Row[] | null | undefined, key: string, val: string) => (rows ?? []).filter((r) => r[key] === val).length;

// "Needs your attention": the few things a user must not miss, each with a tone so
// the screen can colour it. urgent = act now (it can cost score), warn = waiting on
// you, info = new for you, good = good news.
type Alert = { tone: "urgent" | "warn" | "info" | "good"; title: string; note?: string; cta: string; prompt?: string; hint?: string };

const EVENT_LABEL: Record<string, string> = {
  no_join: "you accepted an offer but didn't join",
  offer_revoked: "your company withdrew an offer after giving it",
  left_without_notice: "you left a job without notice",
  fired_without_notice: "your company let someone go without notice",
};
const day = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const rupees = (n: unknown) => (typeof n === "number" ? `₹${n.toLocaleString("en-IN")}` : "");

async function pendingReports(entityType: "candidate" | "company", entityId: string): Promise<Alert[]> {
  const { data } = await supabaseAdmin
    .from("score_events").select("event_type, dispute_deadline")
    .eq("entity_type", entityType).eq("entity_id", entityId).eq("status", "pending");
  return (data ?? []).map((e) => ({
    tone: "urgent" as const,
    title: "A report could lower your trust score",
    note: `It says ${EVENT_LABEL[e.event_type] ?? e.event_type.replace(/_/g, " ")}. Your score drops by 5 on ${day(e.dispute_deadline)} unless you dispute it.`,
    cta: "Dispute it",
    prompt: "I want to dispute the report against me",
  }));
}

export async function GET(req: Request) {
  const ctx = await getAuthContext(req);
  if (!ctx) return Response.json({ error: "Not logged in" }, { status: 401 });
  await confirmDueEvents();

  const { data: activity } = await supabaseAdmin
    .from("agent_logs").select("agent, created_at, output").eq("user_id", ctx.userId).neq("agent", "intake")
    .order("created_at", { ascending: false }).limit(8);
  const agentActivity = (activity ?? []).map((a) => ({
    agent: a.agent, at: a.created_at, summary: String((a.output as { reply?: string } | null)?.reply ?? "").split("\n")[0].slice(0, 120),
  }));

  const role = ctx.profile.role;

  if (role === "candidate") {
    const { data: cand } = await supabaseAdmin.from("candidates").select("id, score").eq("user_id", ctx.userId).maybeSingle();
    if (!cand) return Response.json({ role, stats: [], lists: [], agentActivity, attention: [] });
    const [{ data: apps }, { data: offers }, { count: resumes }, { data: versions }] = await Promise.all([
      supabaseAdmin.from("applications").select("status, created_at, jobs(title, companies(name))").eq("candidate_id", cand.id).order("created_at", { ascending: false }),
      supabaseAdmin.from("offers").select("status, salary, joining_date, jobs(title), companies(name, score)").eq("candidate_id", cand.id).order("created_at", { ascending: false }),
      supabaseAdmin.from("resumes").select("id", { count: "exact", head: true }).eq("candidate_id", cand.id),
      supabaseAdmin.from("resumes").select("source, created_at").eq("candidate_id", cand.id).order("created_at", { ascending: false }).limit(5),
    ]);
    const today = new Date().toISOString().slice(0, 10);
    const soon = new Date(Date.now() + 4 * 864e5).toISOString().slice(0, 10);
    const attention: Alert[] = [
      ...(await pendingReports("candidate", cand.id)),
      ...(offers ?? []).filter((o) => o.status === "sent").map((o) => {
        const job = rel<Named>(o.jobs); const co = rel<Named>(o.companies);
        return {
          tone: "warn" as const,
          title: `Offer from ${co?.name}: ${job?.title}`,
          note: `${rupees(o.salary)}${o.salary ? " a month" : ""}${o.joining_date ? ` · joining ${day(o.joining_date)}` : ""}. Accept or decline: declining now costs nothing.`,
          cta: "Review offer",
          prompt: "Show my offers",
        };
      }),
      ...(offers ?? []).filter((o) => o.status === "accepted" && o.joining_date && o.joining_date >= today && o.joining_date <= soon).map((o) => {
        const job = rel<Named>(o.jobs); const co = rel<Named>(o.companies);
        return { tone: "good" as const, title: `You join ${co?.name} on ${day(o.joining_date as string)}`, note: `${job?.title}. All the best!`, cta: "See offer", prompt: "Show my offers" };
      }),
      ...(apps ?? []).filter((a) => a.status === "shortlisted").slice(0, 2).map((a) => {
        const job = rel<Named & { companies: Named }>(a.jobs);
        return { tone: "good" as const, title: `Shortlisted: ${job?.title}`, note: `${rel<Named>(job?.companies)?.name} liked your profile.`, cta: "See applications", prompt: "Show my applications" };
      }),
      ...((resumes ?? 0) === 0
        ? [{ tone: "info" as const, title: "Create your resume by voice", note: "Tell the assistant about your work. It writes the resume for you.", cta: "Start", hint: "Tell me about your work experience, skills and the job you want" }]
        : []),
      ...(typeof cand.score === "number" && cand.score < 90
        ? [{ tone: "warn" as const, title: `Your trust score is ${cand.score}`, note: "Employers see it. Keep your word on offers to keep it high.", cta: "See why", prompt: "What is my score?" }]
        : []),
    ];
    return Response.json({
      role,
      attention,
      stats: [
        { label: "Resume versions", value: resumes ?? 0, prompt: "Show all my resume versions" },
        { label: "Applications", value: apps?.length ?? 0, prompt: "Show my applications" },
        { label: "Offers waiting", value: countOf(offers, "status", "sent"), prompt: "Show my offers" },
        { label: "Accepted", value: countOf(offers, "status", "accepted") + countOf(offers, "status", "joined"), prompt: "Show my offers" },
      ],
      lists: [
        {
          title: "My offers",
          items: (offers ?? []).map((o) => {
            const job = rel<Named>(o.jobs); const co = rel<Named>(o.companies);
            return { title: `${job?.title} — ${co?.name}`, status: o.status, prompt: o.status === "sent" ? `Accept the ${job?.title} offer from ${co?.name}` : "Show my offers" };
          }),
        },
        {
          title: "My resume versions",
          items: (versions ?? []).map((v, i) => ({
            title: `Version ${(resumes ?? 0) - i}${i === 0 ? " (current)" : ""}`,
            note: new Date(v.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
            status: v.source,
            prompt: "Show all my resume versions",
          })),
        },
        {
          title: "My applications",
          items: (apps ?? []).map((a) => {
            const job = rel<Named & { companies: Named }>(a.jobs);
            return { title: `${job?.title} — ${rel<Named>(job?.companies)?.name}`, status: a.status, prompt: "Show my applications" };
          }),
        },
      ],
      agentActivity,
    });
  }

  if (role === "employer") {
    const { data: co } = await supabaseAdmin.from("companies").select("id, score").eq("owner_id", ctx.userId).maybeSingle();
    if (!co) {
      return Response.json({
        role, stats: [], lists: [], agentActivity,
        attention: [{ tone: "warn", title: "Set up your company profile", note: "Candidates see it before they apply. Just describe your company.", cta: "Start", hint: "Describe your company: name, what you make or do, size and location" }],
      });
    }
    const [{ data: jobs }, { data: offers }] = await Promise.all([
      supabaseAdmin.from("jobs").select("id, title, status, applications(count)").eq("company_id", co.id).order("created_at", { ascending: false }),
      supabaseAdmin.from("offers").select("status, joining_date, jobs(title), candidates(full_name, score)").eq("company_id", co.id).order("created_at", { ascending: false }),
    ]);
    const applicants = (jobs ?? []).reduce((n, j) => n + ((j.applications as { count: number }[])?.[0]?.count ?? 0), 0);
    const since = new Date(Date.now() - 2 * 864e5).toISOString();
    const jobIds = (jobs ?? []).map((j) => j.id);
    const { data: fresh } = jobIds.length
      ? await supabaseAdmin.from("applications").select("created_at, jobs(title), candidates(full_name)").in("job_id", jobIds).gte("created_at", since).order("created_at", { ascending: false }).limit(3)
      : { data: [] as Row[] };
    const today = new Date().toISOString().slice(0, 10);
    const waiting = countOf(offers, "status", "sent");
    const attention: Alert[] = [
      ...(offers ?? []).filter((o) => o.status === "accepted" && o.joining_date && o.joining_date <= today).map((o) => {
        const c = rel<Named>(o.candidates); const job = rel<Named>(o.jobs);
        return {
          tone: "urgent" as const,
          title: `Did ${c?.full_name} join?`,
          note: `${job?.title} · joining date ${day(o.joining_date as string)} has passed. Confirm so scores stay fair.`,
          cta: "Confirm",
          prompt: `Did ${c?.full_name} join for the ${job?.title} role? Show my offers`,
        };
      }),
      ...(await pendingReports("company", co.id)),
      ...(fresh ?? []).map((a) => {
        const c = rel<Named>(a.candidates); const job = rel<Named>(a.jobs);
        return { tone: "info" as const, title: `New applicant: ${c?.full_name}`, note: `For ${job?.title}.`, cta: "See applicants", prompt: `Show applicants for the ${job?.title} job` };
      }),
      ...(waiting ? [{ tone: "info" as const, title: `${waiting} ${waiting === 1 ? "offer is" : "offers are"} waiting for a reply`, note: "Candidates usually answer within a day or two.", cta: "See offers", prompt: "Show my offers" }] : []),
      ...(countOf(jobs, "status", "open") === 0
        ? [{ tone: "info" as const, title: "Post your first job", note: "Say the role, experience, salary and area. The AI writes the job description.", cta: "Post a job", hint: "Describe the job: role, experience, skills, salary and area" }]
        : []),
    ];
    return Response.json({
      role,
      attention,
      stats: [
        { label: "Open jobs", value: countOf(jobs, "status", "open"), prompt: "Show my jobs" },
        { label: "Applicants", value: applicants, prompt: "Show applicants for all my jobs" },
        { label: "Offers sent", value: offers?.length ?? 0, prompt: "Show my offers" },
        { label: "Joined", value: countOf(offers, "status", "joined"), prompt: "Show my offers" },
      ],
      lists: [
        {
          title: "My jobs",
          items: (jobs ?? []).map((j) => ({
            title: j.title, status: j.status,
            note: `${(j.applications as { count: number }[])?.[0]?.count ?? 0} applicants`,
            prompt: `Show applicants for the ${j.title} job`,
          })),
        },
        {
          title: "Offers & status",
          items: (offers ?? []).map((o) => {
            const c = rel<Named>(o.candidates); const job = rel<Named>(o.jobs);
            return { title: `${c?.full_name} — ${job?.title}`, status: o.status, note: `score ${c?.score}`, prompt: "Show my offers" };
          }),
        },
      ],
      agentActivity,
    });
  }

  // Recruitment firm: platform-wide view + risk watchlist.
  const [{ data: offers }, { data: jobs }, { count: cands }, { data: watch }, { data: lowCos }] = await Promise.all([
    supabaseAdmin.from("offers").select("status"),
    supabaseAdmin.from("jobs").select("title, location, companies(name)").eq("status", "open").order("created_at", { ascending: false }).limit(8),
    supabaseAdmin.from("candidates").select("id", { count: "exact", head: true }),
    supabaseAdmin.from("candidates").select("full_name, current_title, score").lt("score", 100).order("score").limit(6),
    supabaseAdmin.from("companies").select("name, score").lt("score", 100).order("score").limit(6),
  ]);
  const noShows = countOf(offers, "status", "no_show");
  const attention: Alert[] = [
    ...(watch ?? []).filter((c) => c.score < 90).slice(0, 2).map((c) => ({
      tone: "warn" as const,
      title: `Low trust score: ${c.full_name} (${c.score})`,
      note: `${c.current_title ?? "Candidate"}. Check their history before you place them.`,
      cta: "See history",
      prompt: `Check the score of candidate ${c.full_name}`,
    })),
    ...(lowCos ?? []).filter((c) => c.score < 90).slice(0, 2).map((c) => ({
      tone: "warn" as const,
      title: `Low trust score: ${c.name} (${c.score})`,
      note: "Employer. Check before you send candidates there.",
      cta: "See history",
      prompt: `What is the score of ${c.name}?`,
    })),
    ...(noShows ? [{ tone: "info" as const, title: `${noShows} no-shows on the platform`, note: "Candidates who accepted but didn't join.", cta: "See pipeline", prompt: "Show my pipeline" }] : []),
  ];
  return Response.json({
    role,
    attention,
    stats: [
      { label: "Candidates", value: cands ?? 0, prompt: "Find me candidates" },
      { label: "Open jobs", value: jobs?.length ?? 0, prompt: "Show me open jobs" },
      { label: "Offers accepted", value: countOf(offers, "status", "accepted") + countOf(offers, "status", "joined"), prompt: "Show my pipeline" },
      { label: "No-shows", value: countOf(offers, "status", "no_show"), prompt: "Show my pipeline" },
    ],
    lists: [
      {
        title: "Open jobs to fill",
        items: (jobs ?? []).map((j) => ({
          title: `${j.title} — ${rel<Named>(j.companies)?.name}`, note: j.location ?? "", status: "open",
          prompt: `Find candidates for the ${j.title} job in ${j.location ?? ""}`,
        })),
      },
      {
        title: "Watchlist (score below 100)",
        items: [
          ...(watch ?? []).map((c) => ({ title: c.full_name, note: c.current_title ?? "Candidate", status: `score ${c.score}`, prompt: `Check the score of candidate ${c.full_name}` })),
          ...(lowCos ?? []).map((c) => ({ title: c.name, note: "Employer", status: `score ${c.score}`, prompt: `What is the score of ${c.name}?` })),
        ],
      },
    ],
    agentActivity,
  });
}
