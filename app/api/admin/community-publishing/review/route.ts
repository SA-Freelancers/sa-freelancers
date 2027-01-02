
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

  return { admin, userId: data.user.id };
}

export async function POST(request: NextRequest) {
  try {
    const verification = await verifyAdmin(request);

    if ("error" in verification) {
      return NextResponse.json(
        { error: verification.error },
        { status: verification.status }
      );
    }

    const body: unknown = await request.json();

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    const input = body as {
      queueId?: unknown;
      action?: unknown;
      reason?: unknown;
      scheduledAt?: unknown;
    };

    const queueId =
      typeof input.queueId === "string" ? input.queueId.trim() : "";

    const action = input.action;

    const reason =
      typeof input.reason === "string" ? input.reason.trim() : "";

    const scheduledAt =
      typeof input.scheduledAt === "string"
        ? input.scheduledAt.trim()
        : "";

    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    if (!uuidPattern.test(queueId)) {
      return NextResponse.json(
        { error: "A valid queue item ID is required." },
        { status: 400 }
      );
    }

    if (action !== "approve" && action !== "reject") {
      return NextResponse.json(
        { error: "Action must be approve or reject." },
        { status: 400 }
      );
    }

    if (reason.length > 1000) {
      return NextResponse.json(
        { error: "The rejection reason cannot exceed 1000 characters." },
        { status: 400 }
      );
    }

    if (action === "reject" && !reason) {
      return NextResponse.json(
        { error: "A reason is required when rejecting a post." },
        { status: 400 }
      );
    }

    let scheduledTimestamp: string | null = null;

    if (action === "approve") {
      if (!scheduledAt) {
        return NextResponse.json(
          { error: "A publishing date and time are required." },
          { status: 400 }
        );
      }

      const parsedDate = new Date(scheduledAt);

      if (Number.isNaN(parsedDate.getTime())) {
        return NextResponse.json(
          { error: "The publishing date and time are invalid." },
          { status: 400 }
        );
      }

      if (parsedDate.getTime() <= Date.now()) {
        return NextResponse.json(
          { error: "The publishing date and time must be in the future." },
          { status: 400 }
        );
      }

      scheduledTimestamp = parsedDate.toISOString();
    }

    const { data, error } = await verification.admin.rpc(
      "review_community_publication",
      {
        p_queue_id: queueId,
        p_admin_id: verification.userId,
        p_action: action,
        p_reason: action === "reject" ? reason : null,
        p_scheduled_at: scheduledTimestamp,
      }
    );

    if (error) {
      console.error("Community publication review RPC failed:", error);

      return NextResponse.json(
        { error: "Unable to process the publication review." },
        { status: 500 }
      );
    }

    if (!data?.success) {
      return NextResponse.json(
        {
          error:
            data?.message ??
            "The item was not found or has already been reviewed.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      auditLogged: true,
      message:
        action === "approve"
          ? "Publication approved and scheduled successfully."
          : "Publication rejected successfully.",
      item: data.item,
    });
  } catch (error) {
    console.error("Community publication review error:", error);

    return NextResponse.json(
      { error: "Unable to process the publication review." },
      { status: 500 }
    );
  }
}
