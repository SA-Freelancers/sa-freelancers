
import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  createClient,
} from "@supabase/supabase-js";

export const runtime = "nodejs";

type SenderType =
  | "support"
  | "billing"
  | "security"
  | "community"
  | "info";

const senderMap: Record<
  SenderType,
  {
    email: string;
    name: string;
  }
> = {
  support: {
    email: "support@freelancehubsa.co.za",
    name: "Freelance Hub SA Support",
  },

  billing: {
    email: "billing@freelancehubsa.co.za",
    name: "Freelance Hub SA Billing",
  },

  security: {
    email: "security@freelancehubsa.co.za",
    name: "Freelance Hub SA Security",
  },

  community: {
    email: "community@freelancehubsa.co.za",
    name: "Freelance Hub SA Community",
  },

  info: {
    email: "info@freelancehubsa.co.za",
    name: "Freelance Hub SA Information",
  },
};

export async function POST(
  request: NextRequest
) {
  try {
    // ==================================================
    // ENVIRONMENT
    // ==================================================

    const supabaseUrl =
      process.env.NEXT_PUBLIC_SUPABASE_URL;

    const serviceRoleKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY;

    const resendApiKey =
      process.env.RESEND_API_KEY;

    if (
      !supabaseUrl ||
      !serviceRoleKey ||
      !resendApiKey
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Server configuration is incomplete.",
        },
        { status: 500 }
      );
    }

    // ==================================================
    // AUTHORIZATION
    // ==================================================

    const authorization =
      request.headers.get("authorization");

    if (
      !authorization ||
      !authorization.startsWith("Bearer ")
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Authentication required.",
        },
        { status: 401 }
      );
    }

    const accessToken =
      authorization.substring(7);

    const admin = createClient(
      supabaseUrl,
      serviceRoleKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    // ==================================================
    // VERIFY USER
    // ==================================================

    const {
      data: userData,
      error: userError,
    } = await admin.auth.getUser(
      accessToken
    );

    if (
      userError ||
      !userData.user
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Unable to verify your login session.",
        },
        { status: 401 }
      );
    }

    // ==================================================
    // VERIFY ADMIN
    // ==================================================

    const {
      data: adminProfile,
      error: adminProfileError,
    } = await admin
      .from("profiles")
      .select(`
        id,
        full_name,
        is_admin,
        suspended
      `)
      .eq(
        "id",
        userData.user.id
      )
      .maybeSingle();

    if (
      adminProfileError ||
      !adminProfile ||
      adminProfile.is_admin !== true ||
      adminProfile.suspended === true
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Administrator access required.",
        },
        { status: 403 }
      );
    }

    // ==================================================
    // REQUEST BODY
    // ==================================================

    let body: {
      recipientUserId?: string;
      recipientEmail?: string;
      recipientName?: string;
      senderType?: SenderType;
      subject?: string;
      message?: string;
    };

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid request body.",
        },
        { status: 400 }
      );
    }

    const recipientUserId =
      String(body.recipientUserId || "").trim();

    const recipientEmail =
      String(body.recipientEmail || "")
        .trim()
        .toLowerCase();

    const recipientName =
      String(body.recipientName || "").trim();

    const senderType =
      body.senderType;

    const subject =
      String(body.subject || "").trim();

    const message =
      String(body.message || "").trim();

    // ==================================================
    // VALIDATION
    // ==================================================

    if (!recipientEmail) {
      return NextResponse.json(
        {
          success: false,
          error: "Recipient email is required.",
        },
        { status: 400 }
      );
    }

    const emailRegex =
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(recipientEmail)) {
      return NextResponse.json(
        {
          success: false,
          error: "Recipient email is invalid.",
        },
        { status: 400 }
      );
    }

    if (
      !senderType ||
      !Object.prototype.hasOwnProperty.call(
        senderMap,
        senderType
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid sender address.",
        },
        { status: 400 }
      );
    }

    if (!subject) {
      return NextResponse.json(
        {
          success: false,
          error: "Subject is required.",
        },
        { status: 400 }
      );
    }

    if (!message) {
      return NextResponse.json(
        {
          success: false,
          error: "Message is required.",
        },
        { status: 400 }
      );
    }

    if (subject.length > 200) {
      return NextResponse.json(
        {
          success: false,
          error: "Subject is too long.",
        },
        { status: 400 }
      );
    }

    if (message.length > 20000) {
      return NextResponse.json(
        {
          success: false,
          error: "Message is too long.",
        },
        { status: 400 }
      );
    }

    const sender =
      senderMap[senderType];

    // ==================================================
    // ESCAPE EMAIL CONTENT
    // ==================================================

    const escapedMessage =
      message
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;")
        .replaceAll("\n", "<br />");

    const escapedName =
      recipientName
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");

    const greeting =
      escapedName
        ? `Hi ${escapedName},`
        : "Hello,";

    // ==================================================
    // PROFESSIONAL EMAIL HTML
    // ==================================================

    const html = `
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
        font-family: Arial, Helvetica, sans-serif;
        max-width: 680px;
        margin: 0 auto;
        padding: 24px;
        color: #334155;
        line-height: 1.6;
        background-color: #ffffff;
      ">

        <p>${greeting}</p>

        <div style="
          font-size: 14px;
          color: #334155;
          line-height: 1.7;
        ">
          ${escapedMessage}
        </div>

        <p style="
          margin-top: 30px;
          margin-bottom: 18px;
          font-size: 14px;
        ">
          Regards,<br />
          <strong>${sender.name}</strong><br />
          Freelance Hub SA
        </p>

        <!-- FREELANCE HUB SA SIGNATURE -->

        <table
          cellpadding="0"
          cellspacing="0"
          border="0"
          width="100%"
          style="
            border-collapse: collapse;
            max-width: 520px;
            font-family: Arial, Helvetica, sans-serif;
          "
        >

          <!-- WEBSITE LOGO -->

          <tr>
            <td style="
              padding: 14px 0;
              border-top: 3px solid #1685C8;
            ">
              <a
                href="https://www.freelancehubsa.co.za"
                target="_blank"
                style="text-decoration: none;"
              >

                <img
                  class="email-logo-light"
                  src="https://www.freelancehubsa.co.za/freelancehubsa-email-logo-light.png"
                  alt="Freelance Hub SA"
                  width="300"
                  style="
                    display: block;
                    width: 300px;
                    max-width: 100%;
                    height: auto;
                    border: 0;
                    outline: none;
                    text-decoration: none;
                  "
                />

                <img
                  class="email-logo-dark"
                  src="https://www.freelancehubsa.co.za/freelancehubsa-email-logo-dark.png"
                  alt="Freelance Hub SA"
                  width="300"
                  style="
                    display: none;
                    width: 300px;
                    max-width: 100%;
                    height: auto;
                    border: 0;
                    outline: none;
                    text-decoration: none;
                  "
                />
              </a>
            </td>
          </tr>

          <!-- TEAM NAME -->

          <tr>
            <td style="
              font-size: 14px;
              font-weight: bold;
              color: #163451;
            ">
              Freelance Hub SA Team
            </td>
          </tr>

          <!-- DEPARTMENTS -->

          <tr>
            <td style="
              font-size: 12px;
              color: #64748B;
              padding-top: 5px;
            ">
              Client Support | Freelancer Assistance | Business Enquiries
            </td>
          </tr>

          <!-- CONTACT DETAILS -->

          <tr>
            <td style="
              font-size: 12px;
              line-height: 21px;
              padding-top: 12px;
            ">
              <strong style="color: #1685C8;">
                Email:
              </strong>

              <a
                href="mailto:${sender.email}"
                style="
                  color: #334155;
                  text-decoration: none;
                "
              >
                ${sender.email}
              </a>

              <br />

              <strong style="color: #1685C8;">
                Website:
              </strong>

              <a
                href="https://www.freelancehubsa.co.za"
                target="_blank"
                style="
                  color: #1685C8;
                  text-decoration: none;
                  font-weight: bold;
                "
              >
                www.freelancehubsa.co.za
              </a>
            </td>
          </tr>

          <!-- BRAND MESSAGE -->

          <tr>
            <td style="
              font-size: 11px;
              color: #64748B;
              padding-top: 12px;
              line-height: 17px;
            ">
              Connecting businesses with skilled freelancers across South Africa.
            </td>
          </tr>

        </table>

        <!-- SECURITY FOOTER -->

        <hr style="
          margin: 24px 0 12px;
          border: 0;
          border-top: 1px solid #e5e7eb;
        " />

        <p style="
          font-size: 12px;
          color: #6b7280;
          line-height: 1.6;
        ">
          This email was sent by Freelance Hub SA.
          For your security, never send payments outside
          the Freelance Hub SA platform.
        </p>

      </div>
    `;

    // ==================================================
    // SEND VIA RESEND
    // ==================================================

    const resendResponse =
      await fetch(
        "https://api.resend.com/emails",
        {
          method: "POST",

          headers: {
            Authorization:
              `Bearer ${resendApiKey}`,

            "Content-Type":
              "application/json",
          },

          body: JSON.stringify({
            from:
              `${sender.name} <${sender.email}>`,

            to: [
              recipientEmail,
            ],

            subject,

            html,

            reply_to:
              sender.email,
          }),
        }
      );

    const resendResult =
      await resendResponse.json();

    // ==================================================
    // FAILED DELIVERY
    // ==================================================

    if (!resendResponse.ok) {
      console.error(
        "Resend admin email error:",
        resendResult
      );

      await admin
        .from("admin_email_logs")
        .insert({
          recipient_user_id:
            recipientUserId || null,

          recipient_email:
            recipientEmail,

          recipient_name:
            recipientName || null,

          sender_email:
            sender.email,

          subject,

          message,

          sent_by:
            userData.user.id,

          provider_message_id:
            null,

          status:
            "failed",

          error_message:
            resendResult?.message ||
            "Email provider rejected the request.",
        });

      return NextResponse.json(
        {
          success: false,
          error:
            resendResult?.message ||
            "Unable to send email.",
        },
        { status: 500 }
      );
    }

    // ==================================================
    // SUCCESS LOG
    // ==================================================

    const providerMessageId =
      resendResult?.id || null;

    const {
      error: logError,
    } = await admin
      .from("admin_email_logs")
      .insert({
        recipient_user_id:
          recipientUserId || null,

        recipient_email:
          recipientEmail,

        recipient_name:
          recipientName || null,

        sender_email:
          sender.email,

        subject,

        message,

        sent_by:
          userData.user.id,

        provider_message_id:
          providerMessageId,

        status:
          "sent",

        error_message:
          null,
      });

    if (logError) {
      console.error(
        "Admin email logging error:",
        logError
      );
    }

    // ==================================================
    // SUCCESS
    // ==================================================

    return NextResponse.json(
      {
        success: true,

        message:
          "Email sent successfully.",

        emailId:
          providerMessageId,
      },
      { status: 200 }
    );

  } catch (error) {
    console.error(
      "Unexpected admin send email error:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        error: "Unable to send email.",
      },
      { status: 500 }
    );
  }
}
