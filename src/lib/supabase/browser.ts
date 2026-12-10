// Browser Supabase client. Used ONLY for login/session. All data access goes
// through our server API routes (tables are protected by RLS).
import { createClient } from "@supabase/supabase-js";

// In the browser, go through our own domain (/sb, see next.config.ts), because some
// Indian ISPs block *.supabase.co. The session storage key stays the same as before.
const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const projectRef = new URL(projectUrl).hostname.split(".")[0];
const url = typeof window !== "undefined" ? `${window.location.origin}/sb` : projectUrl;

export const supabase = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
  auth: { storageKey: `sb-${projectRef}-auth-token` },
});
