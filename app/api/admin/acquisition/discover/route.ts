import { NextRequest, NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { discoverSouthAfricanProspects } from "@/app/lib/acquisition/discovery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function getAdminClient(request: NextRequest): Promise<
  | { admin: SupabaseClient; userId: string }
  | { response: NextResponse }
> {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return { response: NextResponse.json({ error: "Authentication required." }, { status: 401 }) };
  }

  const accessToken = authorization.slice(7).trim();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    return { response: NextResponse.json({ error: "Supabase server configuration is incomplete." }, { status: 500 }) };
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: userData, error: userError } = await admin.auth.getUser(accessToken);
  if (userError || !userData.user) {
    return { response: NextResponse.json({ error: "Your login session could not be verified." }, { status: 401 }) };
  }

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("is_admin, suspended")
    .eq("id", userData.user.id)
    .single();

  if (profileError || !profile?.is_admin || profile.suspended) {
    return { response: NextResponse.json({ error: "This action is restricted to active administrators." }, { status: 403 }) };
  }

  return { admin, userId: userData.user.id };
}

// Dashboard read: use the service-role client only after verifying the caller
// is an active administrator. This avoids browser-side RLS hiding saved leads.
export async function GET(request: NextRequest) {
  try {
    const auth = await getAdminClient(request);
    if ("response" in auth) return auth.response;

    const { data: leads, error } = await auth.admin
      .from("prospect_leads")
      .select("id, company_name, contact_name, contact_email, contact_phone, website_url, source_url, source_platform, service_needed, location, country, lead_summary, notes, status, discovered_at, created_at, created_by")
      .order("discovered_at", { ascending: false })
      .limit(500);

    if (error) {
      console.error("Acquisition lead loading error:", error);
      return NextResponse.json({ error: `Unable to load acquisition records: ${error.message}` }, { status: 500 });
    }

    const { data: runs, error: runsError } = await auth.admin
      .from("prospect_search_runs")
      .select("id, provider, search_scope, status, started_at, completed_at, searches_completed, results_reviewed, leads_found, leads_saved, error_message")
      .order("started_at", { ascending: false })
      .limit(10);

    if (runsError) {
      console.error("Acquisition search history loading error:", runsError);
      return NextResponse.json({ error: `Unable to load discovery history: ${runsError.message}` }, { status: 500 });
    }

    return NextResponse.json({ success: true, leads: leads ?? [], runs: runs ?? [] }, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to load acquisition records.";
    console.error("Acquisition lead loading error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getAdminClient(request);
    if ("response" in auth) return auth.response;

    if (!process.env.EXA_API_KEY) {
      return NextResponse.json({
        error: "Lead discovery is not connected yet. Add EXA_API_KEY to your server environment, then try again.",
      }, { status: 503 });
    }

    const result = await discoverSouthAfricanProspects(auth.admin);
    console.log("ACQUISITION DISCOVERY RESULT:", result);
    return NextResponse.json({ success: true, result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Lead discovery failed.";
    console.error("Client acquisition discovery error:", message);
    const usageLimitReached = /Exa returned (402|429)\b|usage limit|out of credits|spending budget/i.test(message);
    return NextResponse.json(
      { error: message, code: usageLimitReached ? "EXA_USAGE_LIMIT" : "DISCOVERY_FAILED" },
      { status: usageLimitReached ? 503 : 500 }
    );
  }
}
