// Returns the logged-in user's profile and their candidate / company / firm record.
import { getAuthContext } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { confirmDueEvents } from "@/lib/agents/scores";
import { linkCode, waDisplayNumber, waJoinPhrase, whatsappConfigured } from "@/lib/whatsapp";

export async function GET(req: Request) {
  const ctx = await getAuthContext(req);
  if (!ctx) return Response.json({ error: "Not logged in" }, { status: 401 });

  await confirmDueEvents();
  const { role } = ctx.profile;
  const table = role === "candidate" ? "candidates" : role === "employer" ? "companies" : "recruitment_firms";
  const column = role === "candidate" ? "user_id" : "owner_id";

  const { data: entity } = await supabaseAdmin.from(table).select("*").eq(column, ctx.userId).maybeSingle();

  const whatsapp = whatsappConfigured()
    ? {
        linked: Boolean(ctx.profile.phone),
        phone: ctx.profile.phone ? ctx.profile.phone.slice(0, -4).replace(/\d/g, "•") + ctx.profile.phone.slice(-4) : null,
        code: linkCode(ctx.userId),
        number: waDisplayNumber(),
        join: waJoinPhrase(),
      }
    : null;

  return Response.json({ profile: ctx.profile, email: ctx.email, entity, whatsapp });
}

// Deletes the signed-in user's account (Google Play requires this in the app).
// Personal details are removed; hiring records other people rely on (offers, joinings,
// a company's trust score) stay, without the person's name or contact details.
export async function DELETE(req: Request) {
  const ctx = await getAuthContext(req);
  if (!ctx) return Response.json({ error: "Not logged in" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { confirm?: string };
  if (body.confirm !== "DELETE") return Response.json({ error: "Type DELETE to confirm." }, { status: 400 });

  const uid = ctx.userId;
  const steps: PromiseLike<{ error: { message: string } | null }>[] = [];

  if (ctx.profile.role === "candidate") {
    const { data: cand } = await supabaseAdmin.from("candidates").select("id").eq("user_id", uid).maybeSingle();
    if (cand) {
      // Resumes: unlink from applications, then delete the rows and the uploaded files.
      await supabaseAdmin.from("applications").update({ resume_id: null }).eq("candidate_id", cand.id);
      const { data: files } = await supabaseAdmin.storage.from("resumes").list(uid);
      if (files?.length) await supabaseAdmin.storage.from("resumes").remove(files.map((f) => `${uid}/${f.name}`));
      steps.push(supabaseAdmin.from("resumes").delete().eq("candidate_id", cand.id));
      steps.push(
        supabaseAdmin.from("candidates").update({
          full_name: "Deleted user", phone: null, email: null, aadhaar_hash: null, aadhaar_last4: null,
          location: null, current_title: null, skills: [], industries: [], expected_salary: null, user_id: null,
        }).eq("id", cand.id),
      );
    }
  } else {
    // The company or firm record stays (others' offers and scores point to it), with no owner.
    const table = ctx.profile.role === "employer" ? "companies" : "recruitment_firms";
    steps.push(supabaseAdmin.from(table).update({ owner_id: null }).eq("owner_id", uid));
  }
  steps.push(supabaseAdmin.from("jobs").update({ posted_by: null }).eq("posted_by", uid));
  steps.push(supabaseAdmin.from("score_events").update({ reported_by: null }).eq("reported_by", uid));
  steps.push(supabaseAdmin.from("agent_logs").delete().eq("user_id", uid));

  for (const r of await Promise.all(steps)) {
    if (r.error) {
      console.error("delete account", r.error);
      return Response.json({ error: "Couldn't delete your account. Please try again." }, { status: 500 });
    }
  }
  const { error } = await supabaseAdmin.auth.admin.deleteUser(uid);
  if (error) {
    console.error("delete account", error);
    return Response.json({ error: "Couldn't delete your account. Please try again." }, { status: 500 });
  }
  return new Response(null, { status: 204 });
}
