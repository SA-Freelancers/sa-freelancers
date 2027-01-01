
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error("Supabase server configuration is incomplete.");
  }

  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

async function verifyAdmin(request: NextRequest) {
  const authorization = request.headers.get("authorization");

  if (!authorization?.startsWith("Bearer ")) {
    return { error: "Authentication required.", status: 401 as const };
  }

  const token = authorization.slice(7).trim();

  if (!token) {
    return { error: "Invalid access token.", status: 401 as const };
  }

  const admin = createAdminClient();
  const { data, error } = await admin.auth.getUser(token);

  if (error || !data.user) {
    return {
      error: "Your login session could not be verified.",
      status: 401 as const,
    };
  }

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("is_admin, suspended")
    .eq("id", data.user.id)
    .single();

  if (profileError || !profile?.is_admin || profile.suspended) {
    return {
      error: "This action is restricted to active administrators.",
      status: 403 as const,
    };
  }

  return { admin };
}

export async function GET(request: NextRequest) {
  try {
    const verification = await verifyAdmin(request);

    if ("error" in verification) {
      return NextResponse.json(
        { error: verification.error },
        { status: verification.status }
      );
    }

    const admin = verification.admin;

    const [
      settingsResult,
      pendingResult,
      pendingCountResult,
      scheduledResult,
      scheduledCountResult,
      publishedCountResult,
      failedCountResult,
      historyResult,
      publisherResult,
    ] = await Promise.all([
      admin
        .from("community_publishing_settings")
        .select("*")
        .eq("id", true)
        .maybeSingle(),

      admin
        .from("community_publication_queue")
        .select(
          "id, source_type, publishing_mode, title, content, status, scheduled_at, created_at"
        )
        .eq("status", "pending_approval")
        .order("created_at", { ascending: false })
        .limit(20),

      admin
        .from("community_publication_queue")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending_approval"),

      admin
        .from("community_publication_queue")
        .select(
          "id, source_type, title, status, scheduled_at, created_at"
        )
        .eq("status", "scheduled")
        .order("scheduled_at", { ascending: true })
        .limit(10),

      admin
        .from("community_publication_queue")
        .select("id", { count: "exact", head: true })
        .eq("status", "scheduled"),

      admin
        .from("community_publication_queue")
        .select("id", { count: "exact", head: true })
        .eq("status", "published"),

      admin
        .from("community_publication_queue")
        .select("id", { count: "exact", head: true })
        .eq("status", "failed"),

      admin
        .from("community_publication_logs")
        .select(
          "id, queue_id, event_type, details, error_message, created_at"
        )
        .order("created_at", { ascending: false })
        .limit(15),

      admin
        .from("profiles")
        .select(
          "id, full_name, email, role, is_admin, is_demo, suspended, headline"
        )
        .eq("id", "64e6528a-b83e-431d-9277-253ec357d0e2")
        .maybeSingle(),
    ]);

    const results = [
      settingsResult,
      pendingResult,
      pendingCountResult,
      scheduledResult,
      scheduledCountResult,
      publishedCountResult,
      failedCountResult,
      historyResult,
      publisherResult,
    ];

    const failedQuery = results.find((result) => result.error);

    if (failedQuery?.error) {
      console.error(
        "Community publishing dashboard query failed:",
        failedQuery.error.message
      );

      return NextResponse.json(
        { error: "Unable to load Community Publishing data." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      settings: settingsResult.data,
      publisher: publisherResult.data,
      counts: {
        pendingApproval: pendingCountResult.count ?? 0,
        scheduled: scheduledCountResult.count ?? 0,
        published: publishedCountResult.count ?? 0,
        failed: failedCountResult.count ?? 0,
      },
      pending: pendingResult.data ?? [],
      upcoming: scheduledResult.data ?? [],
      history: historyResult.data ?? [],
    });
  } catch (error) {
    console.error("Community publishing dashboard error:", error);

    return NextResponse.json(
      { error: "Unable to load Community Publishing data." },
      { status: 500 }
    );
  }
}