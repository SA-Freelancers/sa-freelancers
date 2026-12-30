
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type MailboxKey =
  | "support"
  | "billing"
  | "security"
  | "community"
  | "info";

type ParsedAddress = {
  name?: string;
  address?: string;
};

const mailboxEnv: Record<
  MailboxKey,
  { email: string; password: string }
> = {
  support: {
    email:
      process.env.SUPPORT_EMAIL ||
      "support@freelancehubsa.co.za",
    password: process.env.SUPPORT_EMAIL_PASSWORD || "",
  },
  billing: {
    email:
      process.env.BILLING_EMAIL ||
      "billing@freelancehubsa.co.za",
    password: process.env.BILLING_EMAIL_PASSWORD || "",
  },
  security: {
    email:
      process.env.SECURITY_EMAIL ||
      "security@freelancehubsa.co.za",
    password: process.env.SECURITY_EMAIL_PASSWORD || "",
  },
  community: {
    email:
      process.env.COMMUNITY_EMAIL ||
      "community@freelancehubsa.co.za",
    password: process.env.COMMUNITY_EMAIL_PASSWORD || "",
  },
  info: {
    email:
      process.env.INFO_EMAIL ||
      "info@freelancehubsa.co.za",
    password: process.env.INFO_EMAIL_PASSWORD || "",
  },
};

function isMailboxKey(value: string): value is MailboxKey {
  return [
    "support",
    "billing",
    "security",
    "community",
    "info",
  ].includes(value);
}

function safeDate(
  value: Date | string | undefined
): string | null {
  if (!value) return null;

  const date =
    value instanceof Date ? value : new Date(value);

  return Number.isNaN(date.getTime())
    ? null
    : date.toISOString();
}

export async function GET(request: NextRequest) {
  let client: ImapFlow | null = null;
  let mailboxLock: { release: () => void } | null = null;

  try {
    const supabaseUrl =
      process.env.NEXT_PUBLIC_SUPABASE_URL;

    const serviceRoleKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY;

    const host = process.env.SUPPORT_IMAP_HOST;

    const port = Number(
      process.env.SUPPORT_IMAP_PORT || 993
    );

    if (
      !supabaseUrl ||
      !serviceRoleKey ||
      !host ||
      !Number.isInteger(port) ||
      port < 1 ||
      port > 65535
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Inbox server configuration is incomplete.",
        },
        { status: 500 }
      );
    }

    const requestedMailbox =
      request.nextUrl.searchParams.get("mailbox") ||
      "support";

    if (!isMailboxKey(requestedMailbox)) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid mailbox selection.",
        },
        { status: 400 }
      );
    }

    const { email, password } =
      mailboxEnv[requestedMailbox];

    if (!email || !password) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Selected mailbox configuration is incomplete.",
        },
        { status: 500 }
      );
    }

    const authorization =
      request.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json(
        {
          success: false,
          error: "Authentication required.",
        },
        { status: 401 }
      );
    }

    const accessToken = authorization
      .slice("Bearer ".length)
      .trim();

    if (!accessToken) {
      return NextResponse.json(
        {
          success: false,
          error: "Authentication required.",
        },
        { status: 401 }
      );
    }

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

    const {
      data: userData,
      error: userError,
    } = await admin.auth.getUser(accessToken);

    if (userError || !userData.user) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Unable to verify your login session.",
        },
        { status: 401 }
      );
    }

    const {
      data: profile,
      error: profileError,
    } = await admin
      .from("profiles")
      .select("id, is_admin, suspended")
      .eq("id", userData.user.id)
      .maybeSingle();

    if (
      profileError ||
      !profile ||
      profile.is_admin !== true ||
      profile.suspended === true
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Administrator access required.",
        },
        { status: 403 }
      );
    }

    const requestedLimit = Number(
      request.nextUrl.searchParams.get("limit") || 30
    );

    const limit = Number.isFinite(requestedLimit)
      ? Math.min(
          50,
          Math.max(1, Math.floor(requestedLimit))
        )
      : 30;

    client = new ImapFlow({
      host,
      port,
      secure: true,
      auth: {
        user: email,
        pass: password,
        loginMethod: "AUTH=LOGIN",
      },
      logger: false,
      socketTimeout: 20000,
      greetingTimeout: 15000,
      connectionTimeout: 15000,
    });

    await client.connect();

    mailboxLock = await client.getMailboxLock("INBOX");

    const mailboxStatus = await client.status(
      "INBOX",
      { messages: true }
    );

    if (!mailboxStatus) {
      throw new Error(
        "Unable to read INBOX mailbox status."
      );
    }

    const totalMessages =
      mailboxStatus.messages || 0;

    if (totalMessages === 0) {
      return NextResponse.json(
        {
          success: true,
          mailbox: email,
          mailboxKey: requestedMailbox,
          totalMessages: 0,
          returned: 0,
          emails: [],
        },
        {
          headers: {
            "Cache-Control": "no-store",
          },
        }
      );
    }

    const firstSequence = Math.max(
      1,
      totalMessages - limit + 1
    );

    const emails: Array<{
      uid: number | null;
      subject: string;
      fromName: string;
      fromEmail: string;
      replyToEmail: string;
      to: string[];
      date: string | null;
      text: string;
      preview: string;
      isRead: boolean;
      attachments: Array<{
        index: number;
        filename: string;
        contentType: string;
        size: number;
      }>;
    }> = [];

    for await (const message of client.fetch(
      `${firstSequence}:*`,
      {
        uid: true,
        envelope: true,
        internalDate: true,
        flags: true,
        source: true,
      }
    )) {
      if (!message.source) continue;

      const parsed = await simpleParser(
        message.source
      );

      const fromObjects = parsed.from
        ? Array.isArray(parsed.from)
          ? parsed.from
          : [parsed.from]
        : [];

      const toObjects = parsed.to
        ? Array.isArray(parsed.to)
          ? parsed.to
          : [parsed.to]
        : [];

      const parsedFrom = fromObjects
        .flatMap((item) => item.value || [])[0] as
        | ParsedAddress
        | undefined;

      const fromName =
        parsedFrom?.name?.trim() ||
        message.envelope?.from?.[0]?.name?.trim() ||
        "";

      const fromEmail =
        parsedFrom?.address?.trim() ||
        message.envelope?.from?.[0]?.address?.trim() ||
        "";

      // Extract the Reply-To address.
      // This is the address that should receive replies.
      const replyToEmail =
        parsed.replyTo?.value
          ?.map((item) => item.address?.trim())
          .find(
            (address): address is string =>
              Boolean(address)
          ) || "";

      const bodyText = (parsed.text || "")
        .replace(/\r\n/g, "\n")
        .trim()
        .slice(0, 20000);

      const recipients = toObjects
        .flatMap((item) => item.value || [])
        .map(
          (recipient: ParsedAddress) =>
            recipient.address
        )
        .filter(
          (address): address is string =>
            Boolean(address)
        );

      const flags =
        message.flags || new Set<string>();

      emails.push({
        uid:
          typeof message.uid === "number"
            ? message.uid
            : null,

        subject:
          parsed.subject?.trim() ||
          message.envelope?.subject?.trim() ||
          "(No subject)",

        fromName,
        fromEmail,
        replyToEmail,
        to: recipients,

        date: safeDate(
          parsed.date || message.internalDate
        ),

        text: bodyText,

        preview: bodyText
          .replace(/\s+/g, " ")
          .slice(0, 220),

        isRead: flags.has("\\Seen"),

        attachments: parsed.attachments
          .slice(0, 50)
          .map((attachment, index) => ({
            index,
            filename:
              attachment.filename ||
              `attachment-${index + 1}`,
            contentType:
              attachment.contentType ||
              "application/octet-stream",
            size:
              attachment.size ||
              attachment.content.length,
          })),
      });
    }

    emails.sort(
      (a, b) =>
        (b.date
          ? new Date(b.date).getTime()
          : 0) -
        (a.date
          ? new Date(a.date).getTime()
          : 0)
    );

    return NextResponse.json(
      {
        success: true,
        mailbox: email,
        mailboxKey: requestedMailbox,
        totalMessages,
        returned: emails.length,
        emails,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error(
      "Admin email inbox error:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        error:
          "Unable to retrieve emails from the selected mailbox. Check its settings and server connection.",
      },
      { status: 500 }
    );
  } finally {
    try {
      mailboxLock?.release();
    } catch {
      // Ignore mailbox lock release errors.
    }

    if (client) {
      try {
        if (client.usable) {
          await client.logout();
        } else {
          client.close();
        }
      } catch {
        client.close();
      }
    }
  }
}
