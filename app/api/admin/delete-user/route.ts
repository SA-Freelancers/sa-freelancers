import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  createClient,
} from "@supabase/supabase-js";

export const runtime = "nodejs";


/* =========================================================
   SERVICE ROLE CLIENT
   ========================================================= */

function createAdminClient() {
  return createClient(
    process.env
      .NEXT_PUBLIC_SUPABASE_URL!,

    process.env
      .SUPABASE_SERVICE_ROLE_KEY!,

    {
      auth: {
        autoRefreshToken:
          false,

        persistSession:
          false,
      },
    }
  );
}


/* =========================================================
   POST - DELETE USER
   ========================================================= */

export async function POST(
  req: NextRequest
) {
  try {
    const supabaseUrl =
      process.env
        .NEXT_PUBLIC_SUPABASE_URL;

    const anonKey =
      process.env
        .NEXT_PUBLIC_SUPABASE_ANON_KEY;

    const serviceRoleKey =
      process.env
        .SUPABASE_SERVICE_ROLE_KEY;


    /* =====================================================
       CHECK SERVER CONFIGURATION
       ===================================================== */

    if (
      !supabaseUrl ||
      !anonKey ||
      !serviceRoleKey
    ) {
      console.error(
        "Delete user API configuration is incomplete."
      );

      return NextResponse.json(
        {
          success: false,

          error:
            "Server configuration is incomplete.",
        },
        {
          status: 500,
        }
      );
    }


    /* =====================================================
       GET ADMIN ACCESS TOKEN
       ===================================================== */

    const authorization =
      req.headers.get(
        "authorization"
      );


    if (
      !authorization ||
      !authorization.startsWith(
        "Bearer "
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Unauthorized.",
        },
        {
          status: 401,
        }
      );
    }


    const accessToken =
      authorization
        .replace(
          "Bearer ",
          ""
        )
        .trim();


    if (
      !accessToken
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Unauthorized.",
        },
        {
          status: 401,
        }
      );
    }


    /* =====================================================
       VERIFY LOGGED-IN USER
       ===================================================== */

    const authClient =
      createClient(
        supabaseUrl,
        anonKey,
        {
          auth: {
            autoRefreshToken:
              false,

            persistSession:
              false,
          },

          global: {
            headers: {
              Authorization:
                `Bearer ${accessToken}`,
            },
          },
        }
      );


    const {
      data: authData,
      error: authError,
    } =
      await authClient.auth.getUser(
        accessToken
      );


    if (
      authError ||
      !authData.user
    ) {
      return NextResponse.json(
        {
          success: false,

          error:
            "Invalid or expired session.",
        },
        {
          status: 401,
        }
      );
    }


    const loggedInUser =
      authData.user;


    const admin =
      createAdminClient();


    /* =====================================================
       CHECK CALLER IS AN ADMIN
       ===================================================== */

    const {
      data: adminProfile,
      error:
        adminProfileError,
    } =
      await admin
        .from(
          "profiles"
        )
        .select(`
          id,
          is_admin
        `)
        .eq(
          "id",
          loggedInUser.id
        )
        .maybeSingle();


    if (
      adminProfileError
    ) {
      console.error(
        "Admin profile lookup error:",
        adminProfileError
      );

      return NextResponse.json(
        {
          success: false,

          error:
            "Unable to verify administrator.",
        },
        {
          status: 500,
        }
      );
    }


    if (
      !adminProfile ||
      adminProfile.is_admin !==
        true
    ) {
      return NextResponse.json(
        {
          success: false,

          error:
            "Administrator access required.",
        },
        {
          status: 403,
        }
      );
    }


    /* =====================================================
       GET USER TO DELETE
       ===================================================== */

    let body: {
      id?: unknown;
    };


    try {
      body =
        await req.json();
    } catch {
      return NextResponse.json(
        {
          success: false,

          error:
            "Invalid request body.",
        },
        {
          status: 400,
        }
      );
    }


    const id =
      body?.id;


    if (
      !id ||
      typeof id !==
        "string"
    ) {
      return NextResponse.json(
        {
          success: false,

          error:
            "User ID is required.",
        },
        {
          status: 400,
        }
      );
    }


    /* =====================================================
       PREVENT ADMIN DELETING THEMSELVES
       ===================================================== */

    if (
      id ===
      loggedInUser.id
    ) {
      return NextResponse.json(
        {
          success: false,

          error:
            "You cannot delete your own administrator account.",
        },
        {
          status: 403,
        }
      );
    }


    /* =====================================================
       LOAD TARGET PROFILE
       ===================================================== */

    const {
      data: profile,
      error:
        profileError,
    } =
      await admin
        .from(
          "profiles"
        )
        .select(`
          id,
          role,
          is_admin
        `)
        .eq(
          "id",
          id
        )
        .maybeSingle();


    if (
      profileError
    ) {
      console.error(
        "Delete user profile lookup error:",
        profileError
      );

      return NextResponse.json(
        {
          success: false,

          error:
            "Unable to load user profile.",
        },
        {
          status: 500,
        }
      );
    }


    if (
      !profile
    ) {
      return NextResponse.json(
        {
          success: false,

          error:
            "User profile not found.",
        },
        {
          status: 404,
        }
      );
    }


    /* =====================================================
       PROTECT OTHER ADMIN ACCOUNTS
       ===================================================== */

    if (
      profile.is_admin ===
      true
    ) {
      return NextResponse.json(
        {
          success: false,

          error:
            "Administrator accounts cannot be deleted from this page.",
        },
        {
          status: 403,
        }
      );
    }
    /* =====================================================
   GET USER EMAIL BEFORE DELETION
   ===================================================== */

const {
  data: targetAuthData,
  error: targetAuthError,
} = await admin.auth.admin.getUserById(id);

if (targetAuthError || !targetAuthData.user) {
  console.error(
    "Unable to retrieve target user's Auth details:",
    targetAuthError
  );

  return NextResponse.json(
    {
      success: false,
      error: "Unable to retrieve user account details.",
    },
    {
      status: 500,
    }
  );
}

const deletedUserEmail =
  targetAuthData.user.email;


    /* =====================================================
       DELETE PROFILE
       =====================================================
       
       The old ID/passport verification-document cleanup has
       been removed because freelancer identity documents are
       no longer collected by the platform.
       ===================================================== */

    const {
      error:
        profileDeleteError,
    } =
      await admin
        .from(
          "profiles"
        )
        .delete()
        .eq(
          "id",
          id
        );


    if (
      profileDeleteError
    ) {
      console.error(
        "Profile delete error:",
        profileDeleteError
      );

      return NextResponse.json(
        {
          success: false,

          error:
            "Unable to delete user profile.",
        },
        {
          status: 500,
        }
      );
    }


    /* =====================================================
       DELETE AUTH USER
       ===================================================== */

    const {
      error:
        authDeleteError,
    } =
      await admin.auth.admin.deleteUser(
        id
      );


    if (
      authDeleteError
    ) {
      console.error(
        "Auth user delete error:",
        authDeleteError
      );

      return NextResponse.json(
        {
          success: false,

          error:
            "Profile was removed, but the login account could not be deleted.",
        },
        {
          status: 500,
        }
      );
    }


/* =====================================================
   SEND ACCOUNT DELETION GOODBYE EMAIL
   ===================================================== */

if (deletedUserEmail) {
  const resendApiKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.RESEND_FROM_EMAIL;

  if (!resendApiKey || !fromEmail) {
    console.error(
      "Goodbye email not sent: Resend configuration is missing."
    );
  } else {
    try {
      const goodbyeEmailResponse = await fetch(
        "https://api.resend.com/emails",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [deletedUserEmail],
            subject: "We're sorry to see you go - Freelance Hub SA",
            reply_to: "support@freelancehubsa.co.za",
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
                    style="display: block; max-width: 190px; height: auto; margin: 0 auto;"
                  />

                  <img
                    class="email-logo-dark"
                    src="https://www.freelancehubsa.co.za/freelancehubsa-email-logo-dark.png"
                    alt="Freelance Hub SA"
                    width="190"
                    style="display: none; max-width: 190px; height: auto; margin: 0 auto;"
                  />
                </div>

                <h2 style="color: #172554; text-align: center;">
                  We're Sorry to See You Go
                </h2>

                <p>
                  Hello,
                </p>

                <p>
                  Your Freelance Hub SA account has been successfully deleted.
                </p>

                <p>
                  Thank you for being part of our community.
                  We appreciate the opportunity to have connected you
                  with our platform.
                </p>

                <p>
                  Although we're sorry to see you leave, we respect
                  your decision and wish you all the best.
                </p>

                <p>
                  If you decide to return in the future, you're always
                  welcome to join Freelance Hub SA again.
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
          }),
        }
      );

      if (!goodbyeEmailResponse.ok) {
        const resendError = await goodbyeEmailResponse.text();

        console.error(
          "Goodbye email delivery failed:",
          resendError
        );
      }
    } catch (emailError) {
      console.error(
        "Unexpected goodbye email error:",
        emailError
      );
    }
  }
}

    /* =====================================================
       SUCCESS
       ===================================================== */

    return NextResponse.json({
      success: true,

      message:
        "User deleted successfully.",
    });
  } catch (
    error
  ) {
    console.error(
      "Delete user error:",
      error
    );

    return NextResponse.json(
      {
        success: false,

        error:
          "An unexpected error occurred while deleting the user.",
      },
      {
        status: 500,
      }
    );
  }
}