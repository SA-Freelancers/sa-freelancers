
import { randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PUBLISHER_NAME = "Freelance Hub SA";
const PUBLISHER_EMAIL = "community@freelancehubsa.co.za";

function createAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Supabase server configuration is incomplete.");
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function createRandomPassword() {
  return `${randomBytes(32).toString("hex")}Aa1!`;
}

export async function POST(request: NextRequest) {
  let createdUserId: string | null = null;

  try {
    // 1. Verify the administrator's access token.
    const authorization = request.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const accessToken = authorization.slice(7).trim();

    if (!accessToken) {
      return NextResponse.json(
        { error: "Invalid access token." },
        { status: 401 }
      );
    }

    const admin = createAdminClient();

    const { data: userData, error: userError } =
      await admin.auth.getUser(accessToken);

    if (userError || !userData.user) {
      return NextResponse.json(
        { error: "Your login session could not be verified." },
        { status: 401 }
      );
    }

    // 2. Confirm that the caller is an active administrator.
    const { data: callerProfile, error: callerError } = await admin
      .from("profiles")
      .select("is_admin, suspended")
      .eq("id", userData.user.id)
      .single();

    if (callerError || !callerProfile?.is_admin || callerProfile.suspended) {
      return NextResponse.json(
        { error: "This action is restricted to active administrators." },
        { status: 403 }
      );
    }

    // 3. Prevent a duplicate publisher profile.
    const { data: existingProfile, error: existingProfileError } =
      await admin
        .from("profiles")
        .select("id")
        .eq("email", PUBLISHER_EMAIL)
        .maybeSingle();

    if (existingProfileError) {
      throw new Error(
        `Could not check for an existing publisher profile: ${existingProfileError.message}`
      );
    }

    if (existingProfile) {
      return NextResponse.json(
        {
          error: "A publisher profile with this email already exists.",
        },
        { status: 409 }
      );
    }

    // 4. Create a dedicated Supabase Auth account.
    const password = createRandomPassword();

    const { data: authData, error: authError } =
      await admin.auth.admin.createUser({
        email: PUBLISHER_EMAIL,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: PUBLISHER_NAME,
          role: "client",
          account_type: "official_community_publisher",
        },
        app_metadata: {
          account_type: "official_community_publisher",
        },
      });

    if (authError || !authData.user) {
      return NextResponse.json(
        {
          error:
            authError?.message ??
            "Supabase did not return the created publisher account.",
        },
        { status: 409 }
      );
    }

    createdUserId = authData.user.id;

    // 5. Create the linked public profile.
    const { error: profileError } = await admin
      .from("profiles")
      .insert({
        id: createdUserId,
        full_name: PUBLISHER_NAME,
        email: PUBLISHER_EMAIL,
        role: "client",
        is_admin: false,
        is_demo: false,
        email_verified: true,
        suspended: false,
        headline: "Official Freelance Hub SA Community",
        bio: "The official community account of Freelance Hub SA, sharing platform updates, industry insights and community announcements.",
        tagline: "Connecting South African businesses and freelancers.",
        country: "South Africa",
      });

    if (profileError) {
      // Remove the Auth account if its profile could not be created.
      const { error: cleanupError } =
        await admin.auth.admin.deleteUser(createdUserId);

      if (cleanupError) {
        console.error(
          "Publisher account cleanup failed:",
          cleanupError.message
        );
      } else {
        createdUserId = null;
      }

      throw new Error(
        `Publisher profile creation failed: ${profileError.message}`
      );
    }

    // 6. Return confirmation without exposing the generated password.
    return NextResponse.json(
      {
        success: true,
        publisher: {
          id: createdUserId,
          name: PUBLISHER_NAME,
          email: PUBLISHER_EMAIL,
          role: "client",
          is_admin: false,
          is_demo: false,
        },
        message: "Official Community publisher account created successfully.",
      },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Publisher account creation failed.";

    console.error("Community publisher creation error:", message);

    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}
