import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { Resend } from "resend";

export const runtime = "nodejs";

const INACTIVITY_DAYS = 90;
const INACTIVITY_MS = INACTIVITY_DAYS * 24 * 60 * 60 * 1000;

export async function POST(request: NextRequest) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const resendApiKey = process.env.RESEND_API_KEY;
    const fromEmail = process.env.RESEND_FROM_EMAIL;

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return NextResponse.json(
        { success: false, error: "Server configuration is incomplete." },
        { status: 500 }
      );
    }

    const authorization = request.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json(
        { success: false, error: "Authentication required." },
        { status: 401 }
      );
    }

    const accessToken = authorization.slice(7).trim();

    if (!accessToken) {
      return NextResponse.json(
        { success: false, error: "Authentication required." },
        { status: 401 }
      );
    }

    const authClient = createClient(supabaseUrl, anonKey);

    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser(accessToken);

    if (authError || !user || !user.email) {
      return NextResponse.json(
        { success: false, error: "Unable to verify your login session." },
        { status: 401 }
      );
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("last_seen, welcome_back_email_sent_at, suspended")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError || !profile) {
      console.error("Welcome-back profile lookup failed:", profileError);

      return NextResponse.json(
        { success: false, error: "Unable to load user profile." },
        { status: 500 }
      );
    }

    if (profile.suspended === true) {
      return NextResponse.json(
        { success: false, error: "Suspended accounts cannot receive this email." },
        { status: 403 }
      );
    }

    if (!profile.last_seen) {
      return NextResponse.json({
        success: true,
        sent: false,
        reason: "No previous activity date.",
      });
    }

    const lastSeenTime = new Date(profile.last_seen).getTime();

    if (!Number.isFinite(lastSeenTime)) {
      return NextResponse.json({
        success: true,
        sent: false,
        reason: "Invalid previous activity date.",
      });
    }

    const now = new Date();
    const nowTime = now.getTime();

    if (nowTime - lastSeenTime < INACTIVITY_MS) {
      return NextResponse.json({
        success: true,
        sent: false,
        reason: "User has not been inactive for 90 days.",
      });
    }

    const previousEmailTime = profile.welcome_back_email_sent_at
      ? new Date(profile.welcome_back_email_sent_at).getTime()
      : null;

    if (
      previousEmailTime !== null &&
      Number.isFinite(previousEmailTime) &&
      previousEmailTime >= lastSeenTime
    ) {
      return NextResponse.json({
        success: true,
        sent: false,
        reason: "Welcome-back email already attempted for this inactivity period.",
      });
    }

    if (!resendApiKey || !fromEmail) {
      console.error("Welcome-back email configuration is incomplete.");

      return NextResponse.json({
        success: true,
        sent: false,
        reason: "Email service is not configured.",
      });
    }

    // Atomically claim this inactivity period to prevent duplicate emails.
    let claimQuery = admin
      .from("profiles")
      .update({
        welcome_back_email_sent_at: now.toISOString(),
      })
      .eq("id", user.id)
      .eq("last_seen", profile.last_seen);

    if (profile.welcome_back_email_sent_at) {
      claimQuery = claimQuery.eq(
        "welcome_back_email_sent_at",
        profile.welcome_back_email_sent_at
      );
    } else {
      claimQuery = claimQuery.is("welcome_back_email_sent_at", null);
    }

    const { data: claimedProfile, error: claimError } = await claimQuery
      .select("id")
      .maybeSingle();

    if (claimError) {
      console.error("Welcome-back notification claim failed:", claimError);

      return NextResponse.json({
        success: true,
        sent: false,
        reason: "Unable to claim notification.",
      });
    }

    if (!claimedProfile) {
      return NextResponse.json({
        success: true,
        sent: false,
        reason: "Notification already claimed by another request.",
      });
    }

    const displayName =
      user.user_metadata?.full_name ||
      user.user_metadata?.name ||
      "there";

    const resend = new Resend(resendApiKey);

    const { data, error: emailError } = await resend.emails.send({
      from: fromEmail,
      to: [user.email],
      subject: "Welcome Back to Freelance Hub SA!",
      replyTo: "support@freelancehubsa.co.za",
      html: `
        <style>
          .email-logo-dark {
            display: none !important;
          }

          @media (prefers-color-scheme: dark) {
            .email-logo-light {
              display: none !important;
            }

            .email-logo-dark {
              display: block !important;
            }
          }
        </style>

        <div style="
          font-family: Arial, sans-serif;
          max-width: 600px;
          margin: 0 auto;
          padding: 30px;
          color: #263238;
          line-height: 1.6;
        ">

          <div style="text-align: center; margin-bottom: 25px;">

            <img
              class="email-logo-light"
              src="https://www.freelancehubsa.co.za/freelancehubsa-email-logo-light.png"
              alt="Freelance Hub SA"
              width="190"
              style="
                display: block;
                max-width: 190px;
                height: auto;
                margin: 0 auto;
              "
            />

            <img
              class="email-logo-dark"
              src="https://www.freelancehubsa.co.za/freelancehubsa-email-logo-dark.png"
              alt="Freelance Hub SA"
              width="190"
              style="
                display: none;
                max-width: 190px;
                height: auto;
                margin: 0 auto;
              "
            />
          </div>

          <h2 style="color: #172554; text-align: center;">
            Welcome Back!
          </h2>

          <p>Hello ${escapeHtml(String(displayName))},</p>

          <p>
            It's great to see you again! We noticed that you haven't
            visited Freelance Hub SA for a while, and we're delighted
            to welcome you back.
          </p>

          <p>
            Whether you're looking for new freelance opportunities,
            skilled professionals, or your next business project,
            Freelance Hub SA is here to help you reconnect.
          </p>

          <div style="text-align: center; margin: 30px 0;">
            <a
              href="https://www.freelancehubsa.co.za"
              style="
                display: inline-block;
                background-color: #1685C8;
                color: #ffffff;
                padding: 14px 28px;
                text-decoration: none;
                border-radius: 6px;
                font-weight: bold;
              "
            >
              Visit Freelance Hub SA
            </a>
          </div>

          <p>
            Thank you for being part of our growing community.
            We look forward to seeing what you achieve next!
          </p>

          <hr style="
            border: none;
            border-top: 1px solid #e5e7eb;
            margin: 30px 0 20px;
          " />

          <div style="text-align: center;">

            <p style="font-weight: bold; margin-bottom: 5px;">
              Freelance Hub SA Support Team
            </p>

            <p style="font-size: 13px; color: #64748b;">
              Client Support | Freelancer Assistance | Business Enquiries
            </p>

            <p style="font-size: 13px;">
              <a
                href="mailto:support@freelancehubsa.co.za"
                style="color: #1685C8; text-decoration: none;"
              >
                support@freelancehubsa.co.za
              </a>
            </p>

            <p style="font-size: 13px;">
              <a
                href="https://www.freelancehubsa.co.za"
                style="color: #1685C8; text-decoration: none;"
              >
                www.freelancehubsa.co.za
              </a>
            </p>

            <p style="font-size: 12px; color: #64748b;">
              Connecting businesses with skilled freelancers across South Africa.
            </p>

            <p style="
              font-size: 11px;
              color: #94a3b8;
              line-height: 1.6;
              margin-top: 20px;
            ">
              This email was sent by Freelance Hub SA.
              For your security, never send payments outside
              the Freelance Hub SA platform.
            </p>

          </div>
        </div>
      `,
    });

    if (emailError) {
  console.error("Welcome-back email delivery failed:", emailError);

  // Release the notification claim so a later login can retry.
  const { error: releaseError } = await admin
    .from("profiles")
    .update({
      welcome_back_email_sent_at: profile.welcome_back_email_sent_at,
    })
    .eq("id", user.id)
    .eq("last_seen", profile.last_seen)
    .eq("welcome_back_email_sent_at", now.toISOString());

  if (releaseError) {
    console.error(
      "Failed to release welcome-back notification claim:",
      releaseError
    );
  }

  return NextResponse.json({
    success: true,
    sent: false,
    reason: "Email delivery failed.",
  });
}

    return NextResponse.json({
      success: true,
      sent: true,
      emailId: data?.id,
    });
  } catch (error) {
    console.error("Welcome-back API error:", error);

    // Email notification errors must never prevent login.
    return NextResponse.json({
      success: true,
      sent: false,
      reason: "Unexpected notification error.",
    });
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character];
  });
}
