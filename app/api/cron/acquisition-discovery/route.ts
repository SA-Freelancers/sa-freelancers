import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { discoverSouthAfricanProspects } from "@/app/lib/acquisition/discovery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");
  if (!cronSecret || authorization !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey || !process.env.TAVILY_API_KEY) {
    return NextResponse.json({ error: "Server configuration is incomplete." }, { status: 500 });
  }

  try {
    const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const result = await discoverSouthAfricanProspects(admin);
    return NextResponse.json({ success: true, result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Scheduled lead discovery failed.";
    console.error("Scheduled acquisition discovery error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
