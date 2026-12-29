import { NextResponse } from "next/server";
import { Resend } from "resend";

export const runtime = "nodejs";

export async function GET() {
  try {
    const apiKey = process.env.RESEND_API_KEY;
    const fromEmail = process.env.RESEND_FROM_EMAIL;

    if (!apiKey || !fromEmail) {
      return NextResponse.json(
        {
          success: false,
          error: "Missing RESEND_API_KEY or RESEND_FROM_EMAIL.",
        },
        { status: 500 }
      );
    }

    const resend = new Resend(apiKey);

    const { data, error } = await resend.emails.send({
      from: fromEmail,
      to: ["thabangkhosi1996@gmail.com"],
      subject: "Freelance Hub SA Email Test",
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
          <h1 style="color: #172554;">
            Freelance Hub SA
          </h1>

          <h2 style="color: #15803d;">
            Email system is working &#10003;
          </h2>

          <p>
            This is a test email from the
            Freelance Hub SA email notification system.
          </p>

          <p>
            If you received this email,
            Resend is configured correctly.
          </p>

          <hr style="
            border: none;
            border-top: 1px solid #e5e7eb;
            margin: 30px 0 20px;
          " />

          <div style="text-align: center;">
            <img
              class="email-logo-light"
              src="https://www.freelancehubsa.co.za/freelancehubsa-email-logo-light.png"
              alt="Freelance Hub SA"
              width="180"
              style="
                display: block;
                max-width: 180px;
                height: auto;
                margin: 0 auto 15px;
              "
            />

            <img
              class="email-logo-dark"
              src="https://www.freelancehubsa.co.za/freelancehubsa-email-logo-dark.png"
              alt="Freelance Hub SA"
              width="180"
              style="
                display: none;
                max-width: 180px;
                height: auto;
                margin: 0 auto 15px;
              "
            />

            <p style="margin: 5px 0; font-weight: bold;">
              Freelance Hub SA Support Team
            </p>

            <p style="margin: 5px 0; font-size: 13px; color: #64748b;">
              Client Support | Freelancer Assistance | Business Enquiries
            </p>

            <p style="margin: 10px 0; font-size: 13px;">
              <a
                href="mailto:support@freelancehubsa.co.za"
                style="color: #2563eb; text-decoration: none;"
              >
                support@freelancehubsa.co.za
              </a>
            </p>

            <p style="margin: 5px 0; font-size: 13px;">
              <a
                href="https://www.freelancehubsa.co.za"
                style="color: #2563eb; text-decoration: none;"
              >
                www.freelancehubsa.co.za
              </a>
            </p>

            <p style="
              margin: 15px 0;
              font-size: 12px;
              color: #64748b;
            ">
              Connecting businesses with skilled freelancers across South Africa.
            </p>

            <p style="
              margin-top: 20px;
              font-size: 11px;
              color: #94a3b8;
            ">
              This email was sent by Freelance Hub SA.
              For your security, never send payments outside
              the Freelance Hub SA platform.
            </p>
          </div>
        </div>
      `,
    });

    if (error) {
      console.error("Test email error:", error);

      return NextResponse.json(
        {
          success: false,
          error: error.message,
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        emailId: data?.id,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Unexpected test email error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unexpected test email error.",
      },
      { status: 500 }
    );
  }
}
